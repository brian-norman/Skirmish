// What has to happen all the time: sending letters, noticing that a host or a connection is gone, and telling the relay that we are there.
import type { CheckIn } from '../protocol.ts';
import type { Room } from '../relay-client.ts';
import { seconds } from './clock.ts';
import { lobby } from './lobby-state.ts';
import { earnCredit, sendLetters } from './outbox.ts';
import { seekCopy } from './rescue.ts';
import { peers, quit, session, warInPlay } from './session.ts';
import { sendQueue } from './turns.ts';
import type { OnlineWar } from './types.ts';

/** How often this runs, in ms. */
export const BEAT_EVERY = 40;

// All in seconds.
/** When it has not run for so long, this phone was asleep. */
const ASLEEP = 3;
/** How long a guest waits for a host who is away. */
const WAIT_FOR_HOST = 120;
/** How long to go on checking in after the war has ended. */
const STAY_AFTER_END = 10;
/** How often to check in, and how often while we want our seat back. */
const CHECK_IN_EVERY = 1;
const ASK_FOR_SEAT_EVERY = 0.3;
/** After so long without a word we count as out of touch. */
const QUIET = 1.5;
/** How long a silent line is trusted at most. */
const MOST_PATIENCE = 10;
/** How often to ask for the turns we missed. */
const ASK_FOR_TURNS_EVERY = 2.5;
/** When the line is not silent, but no turn has come for so long, we no longer follow the war. */
const NO_TURNS = 6;
/** After how long to send commands again that have not had their turn. */
const RESEND_AFTER = 2;

/** With so many turns still to play we count as out of touch. */
const FAR_BEHIND = 50;
/** With fewer than this we have caught up, and can have our seat back. */
const CAUGHT_UP = 15;

/** When it last ran. */
let lastBeatAt = 0;

/** Runs on a timer and not with the pictures, so it survives a hidden tab. */
export function beat(): void {
  const { room, relay } = session;
  if (!room || !relay) return;
  const now = seconds();
  const isConnected = relay.connected();
  const elapsed = now - lastBeatAt;
  lastBeatAt = now;
  if (elapsed > ASLEEP) forgiveSilence(now);
  earnCredit(elapsed);
  if (isConnected) sendLetters(room);

  if (session.phase === 'lobby') return waitForHost(now, isConnected);
  const war = warInPlay();
  if (war) follow(war, room, now, isConnected);
}

/** This phone was asleep: that others were quiet meanwhile says nothing about them. */
function forgiveSilence(now: number): void {
  lobby.hostSeenAt = now;
  if (session.war) session.war.lastTurnAt = now;
}

/** As guest: leaves when the host has been gone for long. A host may well leave the page for a moment, to send the code to someone. */
function waitForHost(now: number, isConnected: boolean): void {
  if (lobby.isHost || !isConnected) return;
  if (peers().some((peer) => peer.peer === lobby.hostId)) lobby.hostSeenAt = now;
  else if (now - lobby.hostSeenAt > WAIT_FOR_HOST) quit('host');
}

/** Keeps us in the war: tells the relay that we are there, and finds out in which way we are out of touch and does something about it. */
function follow(war: OnlineWar, room: Room, now: number, isConnected: boolean): void {
  const isOver = war.s !== null && war.s.over !== null;
  war.endedAt = isOver ? war.endedAt || now : 0;
  if (war.endedAt && now - war.endedAt > STAY_AFTER_END) {
    // Say no more, so that the clock stops. Not at once, as only a word from us can show that our copy was wrong about the end.
    war.outOfTouchSince = 0;
    return;
  }
  if (document.hidden) {
    // Say nothing: the computer may as well play until someone looks.
    war.outOfTouchSince = 0;
    war.lastTurnAt = now;
    return;
  }
  war.outOfTouchSince = isInTouch(war, room, isConnected) ? 0 : war.outOfTouchSince || now;
  if (!isConnected) return;
  if (room.quiet() > war.patience) {
    // Turns come ten times a second, so this line is dead, whatever the browser thinks. Or so slow that no answer can be back yet: trust the next
    // one a little longer.
    war.patience = Math.min(MOST_PATIENCE, war.patience * 1.5);
    return room.redial();
  }
  checkIn(war, room, now);
  if (war.back) return seekCopy(war, room, war.back, now);
  if (war.live && now - war.lastTurnAt > NO_TURNS) war.live = false;
  if (!war.live) return askForTurns(war, room, now);
  if (war.q.length > 0 && now - war.queueSentAt > RESEND_AFTER) sendQueue(war, room);
}

/** Do we play for ourselves, and is what we see about what happens now? */
const isInTouch = (war: OnlineWar, room: Room, isConnected: boolean): boolean =>
  isConnected &&
  war.live &&
  !war.gone.has(war.seat) &&
  war.recv - war.at < FAR_BEHIND &&
  room.quiet() < QUIET;

/** Lets the relay know now and then that we are there, with a fingerprint of our copy if there is a new one. Caught up, we ask for our seat back. */
function checkIn(war: OnlineWar, room: Room, now: number): void {
  const wantsSeat = war.live && war.gone.has(war.seat) && war.recv - war.at < CAUGHT_UP;
  if (now - war.signedAt < (wantsSeat ? ASK_FOR_SEAT_EVERY : CHECK_IN_EVERY)) return;
  war.signedAt = now;
  if (!war.live) return room.ping();
  const sign: CheckIn = { a: war.at };
  if (war.endedAt) sign.over = 1;
  if (war.mark) sign.k = war.mark;
  if (wantsSeat) sign.me = 1;
  room.order(sign);
  war.mark = null;
}

/** Asks for everything after our last turn, unless we have just asked. */
function askForTurns(war: OnlineWar, room: Room, now: number): void {
  if (now - war.askedAt <= ASK_FOR_TURNS_EVERY) return;
  war.askedAt = now;
  room.order({
    sync: {
      w: war.id,
      era: war.eras.at(-1)?.[0] || '',
      at: war.recv,
      n: war.settings.seats.length - war.gone.size,
    },
  });
}
