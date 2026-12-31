// What players can do. The only way for a person, a computer or the network to change a war.
import { emit } from './events.ts';
import { cos, lengthOf, sin } from './exact-math.ts';
import { ashore } from './ground/deep-water.ts';
import { setRoute } from './ground/ways.ts';
import { concede } from './phases/knock-out.ts';
import { blockedAt, offMap, structAt, wallBlockedAt } from './placement.ts';
import { RULES } from './rules.ts';
import { addStruct, addWall } from './things.ts';
import type {
  Bomb,
  OrderResult,
  Piece,
  PlayerId,
  Segment,
  State,
  Struct,
  Troop,
  TroopId,
  Wall,
} from './types.ts';

/** `Troop.best` at the start of a stretch: further than any way, so that the first look at it finds it nearer. */
const FURTHEST = 1e9;

/** How near the edge of the map troops can be sent, in map units. */
const EDGE = 8;
/** How far from the rim of a building the first troops sent there stand, in map units. */
const ROOM_ROUND_BUILDING = 10;
/** The ground each troop takes up in the disc they fan out in: the square of its radius grows by this much with everyone in it. */
const DISC_GROWTH = 58;
/** From each troop to the next they turn by this much, in radians. It is the golden angle, by which seeds sit evenly in a sunflower. */
const GOLDEN_ANGLE = 2.39996;

/** No number that is sent may be larger than this. It is far more than the side of any map. */
const LARGEST_NUMBER = 1e5;
/** The most pieces of wall in one command. */
const MOST_WALLS = 60;
/** The shortest piece of wall, in map units. */
const SHORTEST_WALL = 8;
/** How much longer than `RULES.wall.length` a piece that is sent may be: times. */
const LENGTH_LEEWAY = 1.1;
/** How much of a list of troops is read, in characters. */
const LONGEST_TROOP_LIST = 4000;

/** Puts a building or an airstrike from somebody's tray on the map. Returns it, or null when they may not. */
export function place(
  s: State,
  pid: PlayerId,
  piece: 'barracks' | 'castle',
  x: number,
  y: number,
): Struct | null;
export function place(s: State, pid: PlayerId, piece: Piece, x: number, y: number): Struct | Bomb | null;
export function place(s: State, pid: PlayerId, piece: Piece, x: number, y: number): Struct | Bomb | null {
  const player = s.players[pid];
  if (!player.alive || !(player.inv[piece] > 0)) return null;
  if (piece === 'wall' || blockedAt(s, pid, piece, x, y)) return null; // walls have `placeWall`
  player.inv[piece]--;
  if (piece === 'strike') return callAirstrike(s, pid, x, y);
  const struct = addStruct(s, piece, pid, x, y);
  emit(s, 'build', { x, y, o: pid });
  return struct;
}

/** Sends an airstrike on its way, and announces it. */
function callAirstrike(s: State, pid: PlayerId, x: number, y: number): Bomb {
  const bomb: Bomb = { id: s.next++, o: pid, x, y, at: s.t + RULES.strike.delay };
  s.bombs.push(bomb);
  emit(s, 'aim', { x, y, o: pid });
  return bomb;
}

/** Puts a piece of wall from somebody's tray on the map. Returns it, or null when they may not. */
export function placeWall(s: State, pid: PlayerId, line: Segment): Wall | null {
  const player = s.players[pid];
  if (!player.alive || player.inv.wall < 1 || wallBlockedAt(s, pid, line)) return null;
  player.inv.wall--;
  return addWall(s, pid, line.x1, line.y1, line.x2, line.y2);
}

/**
 * Send troops somewhere. They fan out in a tidy disc around the spot, or a ring around a building.
 * Ids of somebody else's troops, or of nobody, are passed over.
 */
export function order(s: State, pid: PlayerId, ids: Iterable<TroopId>, x: number, y: number): OrderResult {
  const wanted: Set<TroopId> = ids instanceof Set ? ids : new Set(ids);
  const struct = structAt(s, x, y);
  const middleX = struct ? struct.x : x;
  const middleY = struct ? struct.y : y;
  const innerRadius = struct ? RULES[struct.k].r + ROOM_ROUND_BUILDING : 0;
  // The nearest take the places in the middle.
  const troops = s.troops
    .filter((troop) => troop.o === pid && wanted.has(troop.id))
    .sort((a, b) => lengthOf(a.x - middleX, a.y - middleY) - lengthOf(b.x - middleX, b.y - middleY));
  for (let i = 0; i < troops.length; i++) {
    const radius = Math.sqrt(innerRadius * innerRadius + i * DISC_GROWTH);
    const angle = i * GOLDEN_ANGLE;
    sendTo(s, troops[i], middleX + cos(angle) * radius, middleY + sin(angle) * radius);
  }
  return { x: middleX, y: middleY, n: troops.length };
}

/** Sends one troop off to a place, or to the nearest one on dry land and inside the map. */
function sendTo(s: State, troop: Troop, x: number, y: number) {
  const [goalX, goalY] = ashore(
    s,
    Math.max(EDGE, Math.min(s.w - EDGE, x)),
    Math.max(EDGE, Math.min(s.h - EDGE, y)),
  );
  troop.tx = goalX;
  troop.ty = goalY;
  troop.moving = true;
  troop.wp = null;
  troop.best = FURTHEST;
  troop.stuck = 0;
  troop.wait = 0;
  setRoute(s, troop);
}

/** Takes the first (0) or the second (1) of what somebody is offered this morning. */
export function choose(s: State, pid: PlayerId, which: 0 | 1): undefined {
  const player = s.players[pid];
  if (!player.offer) return;
  const piece = player.offer[which];
  player.inv[piece] += piece === 'wall' ? RULES.wallBundle : 1;
  player.offer = null;
}

/** Is this an ordinary number, small enough to be a place on a map? */
const isCoordinate = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) < LARGEST_NUMBER;

/**
 * One door for every command, from a finger or from the network. Trust nothing that comes in: what passes the checks is a `Command`.
 * Returns something true when it did something, but for the morning's choice.
 */
export function apply(
  s: State,
  pid: PlayerId,
  command: unknown,
): OrderResult | Struct | Bomb | true | null | undefined {
  if (!Array.isArray(command) || !s.players[pid]) return null;
  const [kind, first, second, third]: unknown[] = command;
  switch (kind) {
    case 'go':
      return applyGo(s, pid, first, second, third);
    case 'put':
      return applyPut(s, pid, first, second, third);
    case 'wall':
      return applyWall(s, pid, first);
    case 'pick':
      return first === 0 || first === 1 ? choose(s, pid, first) : null;
    case 'yield':
      return concede(s, pid);
    default:
      return null;
  }
}

/** The command `go`: sends troops of this player to (x, y). `who`: what `pack` made of them, or '*' for everyone. */
function applyGo(s: State, pid: PlayerId, x: unknown, y: unknown, who: unknown) {
  if (!isCoordinate(x) || !isCoordinate(y) || offMap(s, x, y)) return null;
  const ids =
    who === '*' ? s.troops.filter((troop) => troop.o === pid).map((troop) => troop.id) : unpack(who);
  return order(s, pid, ids, x, y);
}

/** The command `put`: puts a building or an airstrike at (x, y). */
function applyPut(s: State, pid: PlayerId, piece: unknown, x: unknown, y: unknown) {
  if (piece !== 'barracks' && piece !== 'castle' && piece !== 'strike') return null;
  if (!isCoordinate(x) || !isCoordinate(y)) return null;
  return place(s, pid, piece, x, y);
}

/** The command `wall`: lays the pieces that make sense and may go there, in the order they were sent. */
function applyWall(s: State, pid: PlayerId, pieces: unknown) {
  if (!Array.isArray(pieces)) return null;
  for (const piece of pieces.slice(0, MOST_WALLS)) {
    const line = asWall(piece);
    if (line) placeWall(s, pid, line);
  }
  return true;
}

/** What was sent as a piece of wall, if it is one of a proper length, or null. */
function asWall(piece: unknown): Segment | null {
  if (!Array.isArray(piece) || piece.length !== 4) return null;
  const [x1, y1, x2, y2]: unknown[] = piece;
  if (!isCoordinate(x1) || !isCoordinate(y1) || !isCoordinate(x2) || !isCoordinate(y2)) return null;
  const length = lengthOf(x2 - x1, y2 - y1);
  if (length <= SHORTEST_WALL || length >= RULES.wall.length * LENGTH_LEEWAY) return null;
  return { x1, y1, x2, y2 };
}

/** Troop ids as base-36 gaps: a few hundred fit in one small message. */
export const pack = (ids: Iterable<TroopId>): string => {
  const sorted = [...ids].sort((a, b) => a - b);
  return sorted.map((id, i) => (id - (i > 0 ? sorted[i - 1] : 0)).toString(36)).join('.');
};

/** The troop ids in a message made by `pack`. Whatever makes no sense in it gives ids that nobody has, or none. */
export const unpack = (text: unknown): TroopId[] => {
  if (typeof text !== 'string') return [];
  let id = 0;
  return text
    .slice(0, LONGEST_TROOP_LIST)
    .split('.')
    .map((gap) => {
      id += parseInt(gap, 36) || 0;
      return id;
    });
};
