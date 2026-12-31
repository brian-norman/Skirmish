// The ways in: finding the server, opening a room or entering somebody's, and coming back to one or to a war. Each fails with a `Why` as its message.
//
// Whoever gives up on a room may be entering another one already. So after every wait on the way in, `assertStillIn` or `session.entry` tells whether
// it is still our turn.
import type { Peer, RelayApi, Room } from '../relay-client.ts';
import { cleanName, isWholeNumber, wholeNumberOr } from './checks.ts';
import { after, cancel, seconds, sleep } from './clock.ts';
import type { Timer } from './clock.ts';
import { isCopyOf, loadCopy } from './copy.ts';
import { MODES, SEATS, VERSION } from './limits.ts';
import { arrangeLobby, leadingHost, peopleChanged } from './lobby.ts';
import { lobby } from './lobby-state.ts';
import { parts } from './parts.ts';
import { readWord } from './relay-words.ts';
import { discardCopy, readLetter } from './rescue.ts';
import { callbacks, close, peers, quit, self, session, show } from './session.ts';
import { isPlayable } from './settings.ts';
import type { Lodge, Options, Profile, Ticket, Why } from './types.ts';
import { newWar } from './war.ts';

/** The letters of a room's code: none that is easily taken for another. */
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_LENGTH = 4;
/** How many codes to try, if somebody has the first. */
const CODES_TO_TRY = 6;
/** How long to wait in a new room, in ms, for somebody who has its code already to show. */
const LOOK_AROUND = 900;

/** How often somebody at the door of a room looks for its host, in ms. */
const LOOK_FOR_HOST_EVERY = 150;
/** How often before the page is told that there is none: after 4.5 seconds. */
const LOOKS_BEFORE_WAITING = 30;
/** How often before giving up: two minutes. A host who is just sending the code to somebody has left the page, and phones then drop the connection. */
const MOST_LOOKS = 800;

/** How long to wait before looking for the server again, in seconds. It doubles every time. */
const FIND_AGAIN_AFTER = 4;
const FIND_AGAIN_AFTER_AT_MOST = 60;
/** How often to look whether it has answered, in ms, and how many times. */
const LOOK_FOR_ANSWER_EVERY = 150;
const MOST_LOOKS_FOR_ANSWER = 100;

const search: { timer: Timer | null; failures: number } = { timer: null, failures: 0 };

const failure = (why: Why): Error => new Error(why);

// ---- the server ----------------------------------------------------------------------

/** Looks for the server, and again until there is one. `session.status` says how it went. */
export async function open(): Promise<void> {
  if (session.status === 'ready' || session.status === 'wait') return;
  cancel(search.timer);
  session.status = 'wait';
  callbacks.change();
  try {
    session.relay = await parts.Relay.find();
    session.status = session.relay ? 'ready' : 'none';
    search.failures = 0;
  } catch {
    // No network, perhaps. It may be back soon.
    session.status = 'down';
    const wait = Math.min(FIND_AGAIN_AFTER_AT_MOST, FIND_AGAIN_AFTER * 2 ** search.failures);
    search.failures++;
    search.timer = after(wait * 1000, open);
  }
  callbacks.change();
}

/** Leaves whatever we were in, and finds the server. */
async function reachServer(): Promise<RelayApi> {
  if (session.phase !== 'idle') close();
  session.entry++;
  const { entry } = session;
  open();
  for (let i = 0; session.status === 'wait' && i < MOST_LOOKS_FOR_ANSWER; i++) {
    await sleep(LOOK_FOR_ANSWER_EVERY);
  }
  if (entry !== session.entry) throw failure('left');
  if (session.status !== 'ready' || !session.relay) throw failure('server');
  return session.relay;
}

// ---- into a room ---------------------------------------------------------------------

/** Connects to a room and listens to all that is said there. `key`: the secret that makes us the same person again. */
async function enter(relay: RelayApi, code: string, key?: string): Promise<Room> {
  session.entry++;
  const { entry } = session;
  const isOurTurn = () => entry === session.entry;
  const room = await relay.join(`skirmish-${code.toLowerCase()}`, key).catch((error) => {
    throw isOurTurn() ? error : failure('left');
  });
  if (!isOurTurn()) {
    room.leave();
    throw failure('left');
  }
  session.room = room;
  session.code = code;
  lobby.hostSeenAt = seconds();
  const isHere = () => session.room === room;
  room.onWords((word) => {
    if (isHere()) readWord(room, word);
  });
  room.onPost((from, text) => {
    if (isHere()) readLetter(room, from, text);
  });
  room.onPeers(peopleChanged, (why) => {
    if (isHere()) quit(why === 'moved' ? why : 'gone');
  });
  return room;
}

/** Fails if we have left this room meanwhile. */
function assertStillIn(room: Room): void {
  if (session.room !== room) throw new Error(room.why || 'left');
}

/** Gives up on a room we have just entered. */
function turnBack(why: Why): never {
  close();
  throw failure(why);
}

/** Four letters by chance. */
const randomCode = (): string =>
  Array.from(
    crypto.getRandomValues(new Uint32Array(CODE_LENGTH)),
    (number) => CODE_LETTERS[number % CODE_LETTERS.length],
  ).join('');

/** Opens a room with ourselves as host. Resolves to its code. */
export async function create(me: Profile): Promise<string> {
  lobby.me = me;
  if (!session.relay) throw failure('none');
  for (let i = 0; i < CODES_TO_TRY; i++) {
    const room = await enter(session.relay, randomCode());
    await sleep(LOOK_AROUND);
    assertStillIn(room);
    if (room.war || peers().some(({ presence, sameTab }) => !sameTab && !presence.bye)) {
      // Somebody has this code.
      session.room = null;
      room.leave().catch(() => {});
      continue;
    }
    lobby.isHost = true;
    lobby.hostId = self();
    session.phase = 'lobby';
    arrangeLobby();
    return session.code;
  }
  throw failure('busy');
}

/** Enters somebody's room, and waits for its host if need be. Resolves to its code. */
export async function join(codeAsTyped: string, me: Profile): Promise<string> {
  lobby.me = me;
  if (!session.relay) throw failure('none');
  const code = codeAsTyped.toUpperCase();
  const room = await enter(session.relay, code);
  show({ v: VERSION, name: cleanName(me.name), color: me.color, again: 1 });
  for (let looks = 0; looks < MOST_LOOKS; looks++) {
    await sleep(LOOK_FOR_HOST_EVERY);
    assertStillIn(room);
    if (looks === LOOKS_BEFORE_WAITING) callbacks.wait();
    const host = leadingHost() || peers().find(({ presence }) => presence.lead && !presence.bye);
    if (room.war) turnBack('started');
    if (!host) continue;
    const why = whyNotIn(host);
    if (why) turnBack(why);
    lobby.isHost = false;
    lobby.hostId = host.peer;
    session.phase = 'lobby';
    lobby.hostSeenAt = seconds();
    peopleChanged();
    return code;
  }
  return turnBack('nobody');
}

/** Why we cannot come into the room of this host, or null if we can. Trusted: that `seats` is a list of lists. */
function whyNotIn({ presence }: Peer): Why | null {
  const { set } = presence;
  if (set?.closed) return 'started';
  if (presence.v !== VERSION) return 'version';
  if (!set) return 'started';
  if (set.seats && set.seats.length >= SEATS && !set.seats.some((row) => row[0] === self())) return 'full';
  return null;
}

// ---- back again ----------------------------------------------------------------------

/**
 * Back into our own room, with what `lodge` gave: the same person to those waiting there. It comes out of the browser's storage. Its type is what it
 * claims to be, and what is in it is looked at here. Trusted: the code and the key, and that there is anything at all.
 */
export async function reopen(lodge: Lodge, me: Profile): Promise<void> {
  const relay = await reachServer();
  const room = await enter(relay, lodge.code, lodge.key);
  lobby.me = me;
  lobby.hostId = self();
  if (isTaken(room)) turnBack('taken');
  const { order, sat, prior } = lodge;
  lobby.options = optionsFrom(lodge.opts);
  lobby.ownSide = wholeNumberOr(lodge.side, 0, 1, null);
  lobby.order = Array.isArray(order) ? order : [];
  lobby.sides = new Map(
    Array.isArray(sat) ? sat.filter((entry) => Array.isArray(entry) && isWholeNumber(entry[1], 0, 1)) : [],
  );
  lobby.previousWar = prior && Array.isArray(prior.seats) ? prior : null;
  lobby.isHost = true;
  session.phase = 'lobby';
  // The page may have gone just after it started the war.
  if (room.war) readWord(room, { war: room.war });
  if (session.phase === 'lobby') arrangeLobby();
}

/** Is there a war in this room that we are not in, or another host? */
const isTaken = (room: Room): boolean =>
  room.war
    ? !room.war.go
    : peers().some(
        ({ presence, sameTab }) => !sameTab && presence.lead && !presence.set?.closed && !presence.bye,
      );

/** What the host had set. Whatever makes no sense is as it is in a new room. */
function optionsFrom(kept: Options | null | undefined): Options {
  const { bots, level, mode } = kept || ({} as Partial<Options>);
  return {
    bots: wholeNumberOr(bots, 0, SEATS - 1, 1),
    level: level !== undefined && Object.hasOwn(parts.AI.LEVELS, level) ? level : 'normal',
    mode: mode && MODES.includes(mode) ? mode : 'free',
  };
}

/**
 * Back into a war, with what `ticket` gave. It comes out of the browser's storage and can be anything. Trusted: the code and the key. Resolves once
 * there is a war to show, and `back` has been told of it.
 */
export async function resume(ticket: Ticket | null | undefined): Promise<void> {
  if (!isPlayable(ticket?.go) || !ticket.go.seats[ticket.seat]) throw failure('nobody');
  const { go, seat, shot, code, key } = ticket;
  await enter(await reachServer(), code, key);
  if (self() !== go.seats[seat][0]) turnBack('nobody');
  const war = newWar(go, seat);
  session.war = war;
  try {
    if (isCopyOf(war, shot)) loadCopy(war, shot);
  } catch {
    war.s = null;
  }
  session.phase = 'play';
  if (!war.s) discardCopy(war);
  return new Promise<void>((arrived, failed) => {
    war.returning = { arrived, failed };
  });
}
