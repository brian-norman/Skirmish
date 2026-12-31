// Where we are: which room, in which phase, and in which war. What the lobby needs besides is in lobby-state.ts.
//
// Whoever works on the war is given it, by one of the few who look here whether there is one: a word from the relay (relay-words.ts), a letter
// (rescue.ts), the heartbeat (heartbeat.ts), or a call from the page (net.ts).
import type { PersonId, PresencePatch } from '../protocol.ts';
import type { Peer, RelayApi, Room } from '../relay-client.ts';
import { after } from './clock.ts';
import { forgetLobby } from './lobby-state.ts';
import { emptyOutbox } from './outbox.ts';
import type { Callbacks, OnlineWar, Phase, Status, Why } from './types.ts';

/** How long to keep a connection after saying goodbye on it, in ms. */
const GOODBYE = 400;

interface Session {
  status: Status;
  /** The way into rooms, once the server has answered. Nobody gets into a room without, and it stays. */
  relay: RelayApi | null;
  /** The room we are in, from the way in until `close`. Set in the phases `lobby` and `play`. */
  room: Room | null;
  /** Its four letters, or ''. */
  code: string;
  phase: Phase;
  /** The war we are in. Set in the phase `play`, and only then, but for a moment in `resume`, before the phase is. */
  war: OnlineWar | null;
  /** Counts how often we were on the way into a room or left one, so that whoever waited can tell that it is no longer their turn. */
  entry: number;
}

/** Where we are now. The files of net/ share it, and each field has only a few that write it. */
export const session: Session = {
  status: 'idle',
  relay: null,
  room: null,
  code: '',
  phase: 'idle',
  war: null,
  entry: 0,
};

/** Whom to tell. main/lobby.ts and main/online-war.ts put their own functions in the place of these. */
export const callbacks: Callbacks = {
  change() {},
  start() {},
  wait() {},
  lost() {},
  back() {},
  seat() {},
};

/** Everyone in the room, this page first. */
export const peers = (): Peer[] => session.room?.peers() ?? [];

/** Who we are in this room. */
export const self = (): PersonId | undefined => peers().find((peer) => peer.sameTab)?.peer;

/** Shows the others something new about us. */
export function show(patch: PresencePatch): void {
  session.room?.presence(patch).catch(() => {});
}

/** The war, if we are in one. */
export const warInPlay = (): OnlineWar | null => (session.phase === 'play' ? session.war : null);

/** Out of the room and the war. */
export function close(): void {
  session.entry++;
  emptyOutbox();
  const { room, war } = session;
  session.room = null;
  session.war = null;
  session.phase = 'idle';
  session.code = '';
  forgetLobby();
  if (room) {
    room.presence({ bye: 1 }).catch(() => {});
    after(GOODBYE, () => void room.leave().catch(() => {}));
  }
  war?.returning?.failed(new Error('left'));
}

/** Out of the room, and not because we wanted to. Whoever is still on the way back into a war is told by `resume`, anybody else by `lost`. */
export function quit(why: Why): void {
  const { room, war, phase } = session;
  if (room) room.why = why;
  const returning = war?.returning;
  if (returning) war.returning = null;
  close();
  if (returning) returning.failed(new Error(why));
  else if (phase !== 'idle') callbacks.lost(why, phase);
}
