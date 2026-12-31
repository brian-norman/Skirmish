// A room made by hand, with people in it and nobody behind it, for the tests of what happens in one.
import { page } from './browser.ts';
import { vi } from 'vitest';
import type {
  HeardPresence,
  Letter,
  PersonId,
  PresencePatch,
  SeatRow,
  Shot,
  WarOrder,
  WarSettings,
} from '../../../src/protocol.ts';
import type { Peer, RelayApi, Room } from '../../../src/relay-client.ts';
import * as Sim from '../../../src/sim.ts';
import type { State } from '../../../src/sim/types.ts';
import { allowOpening, forgetLobby, lobby } from '../../../src/net/lobby-state.ts';
import { emptyOutbox } from '../../../src/net/outbox.ts';
import { callbacks, session } from '../../../src/net/session.ts';
import type { OnlineWar } from '../../../src/net/types.ts';
import { newWar } from '../../../src/net/war.ts';

export const ME = 'ana';

/** Somebody who sits in the room. Without a word about it they want a seat, and have the same copy of the game. */
export const person = (id: PersonId, presence: HeardPresence = {}): Peer => ({
  peer: id,
  presence: { v: 3, name: id, again: 1, ...presence },
  sameTab: id === ME,
});

/** The room we are in: everyone there, and what we have sent. */
export interface Table {
  room: Room;
  people: Peer[];
  orders: WarOrder[];
  letters: [to: PersonId, letter: Letter][];
  shown: PresencePatch[];
  line: { isConnected: boolean; quiet: number; redials: number; pings: number; hasLeft: boolean };
}

/** Puts us into a room with these people, on the way in unless the test says more. Nothing is left of the test before. */
export function sitDown(...others: Peer[]): Table {
  const table: Omit<Table, 'room'> = {
    people: [person(ME), ...others],
    orders: [],
    letters: [],
    shown: [],
    line: { isConnected: true, quiet: 0, redials: 0, pings: 0, hasLeft: false },
  };
  const { line } = table;
  const room = {
    code: 'ABCD',
    key: 'a secret',
    war: null,
    peers: () => table.people,
    presence: async (patch: PresencePatch) => void table.shown.push(patch),
    leave: async () => {
      line.hasLeft = true;
    },
    order: (order: WarOrder) => {
      if (line.isConnected) table.orders.push(structuredClone(order));
      return line.isConnected;
    },
    post: (to: PersonId, letter: Letter) => table.letters.push([to, letter]) > 0,
    ping: () => line.pings++,
    quiet: () => line.quiet,
    redial: () => line.redials++,
    // `as`: net/ asks no more than this of a room.
  } as unknown as Room;
  const relay: RelayApi = { connected: () => line.isConnected, join: async () => room };

  Object.assign(session, { status: 'ready', phase: 'idle', code: 'ABCD', relay, room, war: null });
  forgetLobby();
  allowOpening();
  emptyOutbox();
  Object.assign(lobby, {
    view: null,
    hostSeenAt: 0,
    me: { name: 'Ana', color: 0 },
    options: { bots: 1, level: 'normal', mode: 'free' },
  });
  for (const name of ['change', 'start', 'wait', 'lost', 'back', 'seat'] as const) {
    callbacks[name] = vi.fn();
  }
  page.hidden = false;
  return Object.assign(table, { room });
}

/** Sits down as the host of a lobby. */
export function hostLobby(...others: Peer[]): Table {
  const table = sitDown(...others);
  session.phase = 'lobby';
  lobby.isHost = true;
  lobby.hostId = ME;
  return table;
}

/** Sits down in somebody else's lobby. */
export function joinLobby(host: Peer, ...others: Peer[]): Table {
  const table = sitDown(host, ...others);
  session.phase = 'lobby';
  lobby.hostId = host.peer;
  return table;
}

export const row = (id: PersonId, color: number, side: 0 | 1 = 0): SeatRow => [id, color, id, side];

/** Ana against Ben and Cleo. */
export const settings = (more: Partial<WarSettings> = {}): WarSettings => ({
  seed: 1,
  seats: [row('ana', 0), row('ben', 1), row('cleo', 2)],
  bots: 0,
  level: 'normal',
  mode: 'free',
  ...more,
});

/** The state that everyone begins such a war with. */
export function firstState({ seats, bots, seed }: WarSettings): State {
  const colors = Array.from({ length: seats.length + bots }, (_, i) => i);
  const s = Sim.create({ players: colors.length, seed, colors, human: false });
  for (const [seat] of seats.entries()) s.players[seat].ai = false;
  return s;
}

/** Sits down in the middle of a war, on the first seat, with every turn played that came. */
export function sitInWar(more: Partial<OnlineWar> = {}, ...others: Peer[]): Table & { war: OnlineWar } {
  const table = sitDown(...(others.length > 0 ? others : [person('ben'), person('cleo')]));
  const war = newWar(settings(), 0);
  Object.assign(war, { s: firstState(war.settings), live: true, recv: 50, at: 50, ...more });
  session.phase = 'play';
  session.war = war;
  return Object.assign(table, { war });
}

/** What `value` is after a journey as JSON, as others get it. */
export const sent = <Value>(value: Value): Value => JSON.parse(JSON.stringify(value));

/** Ben's copy of the same war, further on than ours. */
export function copyOfBen(more: Partial<Shot> = {}): Shot {
  const s = firstState(settings());
  return sent({
    s,
    at: 100,
    sub: 0,
    recv: 102,
    hist: [[101, 1, ['go', 1, 2, '*']]],
    eras: [['first', 0]],
    done: [3, 1, 0],
    gone: [2],
    ...more,
  });
}
