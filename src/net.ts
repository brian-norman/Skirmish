// Online play. Everyone runs the same exact simulation; only commands travel.
// The relay keeps the clock (worker/war.ts): it puts everyone's commands in order, ten turns a second, and nobody steps
// past a turn they have not received. It waits for nobody. A phone that loses its connection stops alone, asks for the turns
// it missed as soon as it is back, and runs through them; after a while without it the computer plays its colour.
// Before the war everything rides on presence (see relay-client.ts), which always delivers the latest value.
// Only a copy of the war that no longer fits, because it is too old or out of step, is replaced by another player's.
//
// This is all that the rest of the game and the tests see of it. Where things are, in net/. None go round in a circle:
//   types.ts, limits.ts, parts.ts    what it is made of, the numbers that are shared, and the game that is played
//   clock.ts, checks.ts    time, and reading what came from outside
//   session.ts          which room and which war we are in, and leaving them
//   lobby-state.ts, lobby.ts, settings.ts    before the war: who is in, who is on which team, and starting it
//   rematch.ts          after the war: the same again
//   war.ts, turns.ts    the war we are in, the turns that come in, and our own commands on their way out
//   playback.ts         playing those turns at an even pace
//   copy.ts, letters.ts, outbox.ts, rescue.ts    getting another player's copy of the war, and giving away ours
//   relay-words.ts      what the relay says about the war
//   heartbeat.ts        what has to happen all the time, whether or not anything is drawn
//   entering.ts         the ways in
import type { PersonId, WarId } from './protocol.ts';
import { every, seconds } from './net/clock.ts';
import { shotOf } from './net/copy.ts';
import { create, join, open, reopen, resume } from './net/entering.ts';
import { BEAT_EVERY, beat } from './net/heartbeat.ts';
import { CHOOSE, SEATS } from './net/limits.ts';
import { pickSide, setProfile, setup, start } from './net/lobby.ts';
import { lobby } from './net/lobby-state.ts';
import { parts } from './net/parts.ts';
import { drive } from './net/playback.ts';
import { namesOfAsking, rematch } from './net/rematch.ts';
import { callbacks, close, peers, self, session, warInPlay } from './net/session.ts';
import { isFair, teamsOf } from './net/settings.ts';
import { sendCommand } from './net/turns.ts';
import type { Lodge, LobbyView, OnlineWar, Phase, Status, Ticket } from './net/types.ts';
import type { Command, State } from './sim/types.ts';

export type {
  Callbacks,
  LobbyView,
  Lodge,
  OnlineWar,
  Options,
  Person,
  Profile,
  Ticket,
  Why,
} from './net/types.ts';

/** Online play, for main.ts: the way into a room, the lobby, and the war. */
export const Net = {
  /** What it plays with. Only tests put something else in the place of a part. */
  parts,
  /** Looks for the server, and again until there is one. `status` says how it went. */
  open,
  /** Back into a war, with what `ticket` gave. This and every other way in fails with a `Why` as its message. */
  resume,
  /** Back into our own room, with what `lodge` gave. */
  reopen,
  /** What to keep so that this browser can come back to this war later, even after closing the page. Null when there is nothing worth it. */
  get ticket(): Ticket | null {
    const war = warInPlay();
    if (!session.room || !war?.s || war.returning) return null;
    const { settings, seat } = war;
    return { code: session.code, key: session.room.key, go: settings, seat, shot: shotOf(war, war.s) };
  },
  /**
   * What a host keeps, so that a page that was reloaded, or closed by the phone, finds the way back to its own room. Null for anybody else.
   */
  get lodge(): Lodge | null {
    if (session.phase !== 'lobby' || !lobby.isHost || !session.room) return null;
    return {
      code: session.code,
      key: session.room.key,
      opts: lobby.options,
      side: lobby.ownSide,
      order: lobby.order,
      sat: [...lobby.sides],
      prior: lobby.previousWar,
    };
  },
  /** Seconds since we lost touch, 0 while we have not. */
  get away(): number {
    const since = session.war?.outOfTouchSince;
    return since ? seconds() - since : 0;
  },
  /** After a war: into the lobby for the same again. Returns false if the room is gone. */
  rematch,
  /** The names of those who want a rematch. */
  get asking(): string[] {
    return namesOfAsking();
  },
  /** This lobby is for a rematch. */
  get again(): boolean {
    return lobby.previousWar !== null;
  },
  /** Opens a room with ourselves as host. Resolves to its code. */
  create,
  /** Enters somebody's room, and waits for its host if need be. Resolves to its code. */
  join,
  /** Out of the room and the war. */
  close,
  /** We go by another name or colour. */
  profile: setProfile,
  /** We want to be on this side. */
  pick: pickSide,
  /** The team of every player, people first and then computers, or null without teams. */
  teams: teamsOf,
  /** Is there somebody to fight? */
  fair: isFair,
  /** The host changes what is played. */
  setup,
  /** The host begins the war. */
  start,
  /** A command of ours. Returns false if it cannot be sent, as when the computer plays for us. */
  send(command: Command): boolean {
    const { war, room } = session;
    return war !== null && room !== null && sendCommand(war, room, command);
  },
  /**
   * Plays what has come in, once for every frame drawn. `elapsed`: seconds since the last one. `afterStep` is called after every step.
   * Returns how far the picture is between the last two steps: a share.
   */
  drive(s: State, elapsed: number, afterStep: () => void): number {
    return session.war ? drive(session.war, s, elapsed, afterStep) : 1;
  },
  /** What to call when something happens. */
  cb: callbacks,
  /** The most players in a war. */
  SEATS,
  /** For how many seconds the world holds still each morning, at most. */
  CHOOSE,
  /** Whether there is a server. */
  get status(): Status {
    return session.status;
  },
  /** Where we are: in no room, in a lobby or in a war. */
  get phase(): Phase {
    return session.phase;
  },
  /** We are the host of the lobby. */
  get host(): boolean {
    return lobby.isHost;
  },
  /** In the lobby, the host is out of reach just now. */
  get hostAway(): boolean {
    if (session.phase !== 'lobby' || lobby.isHost || !session.relay?.connected()) return false;
    return !peers().some((peer) => peer.peer === lobby.hostId);
  },
  /** The code of the room, or ''. */
  get code(): string {
    return session.code;
  },
  /** The lobby to show, or null before there is one. */
  get view(): LobbyView | null {
    return lobby.view;
  },
  /** Who we are in this room. */
  get me(): PersonId | undefined {
    return self();
  },
  /** The name of the war, the same for everyone in it. */
  get warId(): WarId | null {
    return session.war && session.war.id;
  },
  /** The war from the inside, for the tests. */
  get debug(): OnlineWar | null {
    return session.war;
  },
};

every(BEAT_EVERY, beat);
