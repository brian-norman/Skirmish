// Finding room for hills, forests and lakes, alike for every seat.
import { rnd } from '../chance.ts';
import { cos, lengthOf, sin, TAU } from '../exact-math.ts';
import { inAnyCircle } from '../geometry.ts';
import { deep, shoreDist, shoresOf } from '../ground/deep-water.ts';
import { riverDist } from '../ground/river.ts';
import { RULES } from '../rules.ts';
import type { Circle, Growth, Point, State, Struct } from '../types.ts';
import { placeForm } from './forms.ts';

/** What can grow. */
type GrowthKind = 'wood' | 'hill' | 'lake';

/** How often a place is looked for before giving up. */
const TRIES = 40;

/** How much a lake leaves free all round, in map units, so that there is a way round it. */
const WAY_ROUND_LAKE = 74;
/** How much is left free round a bridge, for all who come over it. */
const ROOM_AT_BRIDGE = 80;
/** How far any two things that have grown stay apart. */
const BETWEEN_GROWTHS = 22;

/** How far each kind stays from the edge of the map, the bank of the river, a shore, a gate, and others of its kind for other seats, in map units. */
interface Clearance {
  edge: number;
  river: number;
  shore: number;
  gate: number;
  siblings: number;
}
const ON_LAND: Clearance = { edge: 18, river: 8, shore: 12, gate: 34, siblings: BETWEEN_GROWTHS };
const CLEARANCES: Record<GrowthKind, Clearance> = {
  wood: ON_LAND,
  hill: ON_LAND,
  lake: {
    edge: WAY_ROUND_LAKE,
    river: 30,
    shore: WAY_ROUND_LAKE,
    gate: WAY_ROUND_LAKE,
    siblings: WAY_ROUND_LAKE,
  },
};

/** How far from the middle of a building a circle of this kind has to end. */
function gapToBuilding(building: Struct, kind: GrowthKind): number {
  if (building.k === 'base') return RULES.gate.radius + CLEARANCES[kind].gate;
  if (kind === 'lake') return 80;
  if (kind === 'hill') return 0; // a post may stand on a hill
  return RULES[building.k].r + 18;
}

/** Is there room for a circle of forest, hill or lake here? Lakes keep far enough from everything to leave a way round. */
export function hasRoom(s: State, [x, y, radius]: Circle, kind: GrowthKind): boolean {
  const { edge, river, shore } = CLEARANCES[kind];
  if (x <= radius + edge || y <= radius + edge) return false;
  if (x >= s.w - radius - edge || y >= s.h - radius - edge) return false;
  if (s.river.length && riverDist(s, x, y) <= radius + RULES.river.width / 2 + river) return false;
  if (s.bridges.some((bridge) => lengthOf(bridge[0] - x, bridge[1] - y) < radius + ROOM_AT_BRIDGE)) {
    return false;
  }
  if (shoresOf(s).length && (deep(s, x, y) || shoreDist(s, x, y) <= radius + shore)) return false;
  const clearOf = (building: Struct) =>
    lengthOf(building.x - x, building.y - y) > radius + gapToBuilding(building, kind);
  if (!s.structs.every(clearOf)) return false;
  return (
    !inAnyCircle(s.woods, x, y, radius + BETWEEN_GROWTHS) &&
    !inAnyCircle(s.hills, x, y, radius + BETWEEN_GROWTHS)
  );
}

/** The place at `angle` from the middle of the map, `far` of the whole width and height away: 0.5 is at the edge. */
export const placeOnMap = (s: State, angle: number, far: number): Point => [
  s.w / 2 + cos(angle) * s.w * far,
  s.h / 2 + sin(angle) * s.h * far,
];

/**
 * One forest, hill or lake for each player, all in the same place as seen from their base, so no seat is favoured.
 * Water may be in the way of some: take the layout that fits most of them. Returns the circles, and leaves the map as it is.
 * Every try draws two random numbers and whatever `growth` draws.
 */
export function growForEveryone(s: State, ringTurn: number, kind: GrowthKind, growth: Growth): Circle[] {
  const players = s.players.length;
  const { siblings } = CLEARANCES[kind];
  let best: Circle[][] = [];
  for (let tries = 0; tries < TRIES && best.length < players; tries++) {
    const turn = rnd(s); // how far on from each base towards the next
    const far = 0.13 + rnd(s) * 0.3;
    const form = growth(s, tries);
    const fitting: Circle[][] = [];
    for (let seat = 0; seat < players; seat++) {
      const [x, y] = placeOnMap(s, ringTurn + ((seat + turn) * TAU) / players, far);
      const seatTurn = (seat * TAU) / players;
      const circles = placeForm(form, x, y, cos(seatTurn), sin(seatTurn));
      const clearOfSiblings = ([circleX, circleY, radius]: Circle) =>
        !fitting.some((other) => inAnyCircle(other, circleX, circleY, radius + siblings));
      if (circles.every((circle) => hasRoom(s, circle, kind) && clearOfSiblings(circle))) {
        fitting.push(circles);
      }
    }
    if (fitting.length > best.length) best = fitting;
  }
  return best.flat();
}

/**
 * Something for one region: between two bases, halfway enough to belong to neither, or on somebody's own continent. region: where its middle
 * is, in seats round the ring, so 1.5 is between the second and the third. Returns its circles, none when there is no room, and leaves the map
 * as it is. Every try draws two random numbers and whatever `growth` draws.
 */
export function growInRegion(
  s: State,
  ringTurn: number,
  region: number,
  kind: GrowthKind,
  growth: Growth,
): Circle[] {
  const players = s.players.length;
  const isBetweenSeats = region % 1 !== 0;
  const spread = isBetweenSeats ? 0.5 : 0.95; // how many seats wide the region is
  for (let tries = 0; tries < TRIES; tries++) {
    const angle = ringTurn + ((region + (rnd(s) - 0.5) * spread) * TAU) / players;
    const far = 0.17 + rnd(s) * 0.29;
    const form = growth(s, tries);
    const [x, y] = placeOnMap(s, angle, far);
    const circles = placeForm(form, x, y, 1, 0);
    if (circles.every((circle) => hasRoom(s, circle, kind))) return circles;
  }
  return [];
}
