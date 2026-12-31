// The river across a country or round its middle, and the bridges over it.
import { rnd } from '../chance.ts';
import { cos, lengthOf, sin, TAU } from '../exact-math.ts';
import { deep, shoreDist, shoresOf } from '../ground/deep-water.ts';
import { riverDist } from '../ground/river.ts';
import { RULES } from '../rules.ts';
import type { Bridge, Point, State, Struct } from '../types.ts';

/** How often a river is drawn before the country goes without. */
const RIVER_TRIES = 60;
/** How far a turn of the river can be from where it would run straight, in map units, from one side to the other. */
const RIVER_WOBBLE = 300;
/** How much dry ground there is at least between a gate and the river. */
const GATE_TO_RIVER = 25;
/** Into how many stretches the river is divided between two of the turns it was drawn from. */
const STRETCHES_PER_TURN = 9;
/** Into how many stretches a moat is divided. */
const MOAT_STRETCHES = 44;

/** How far a bridge stays from the edge of the map and from a shore, in map units. */
const BRIDGE_TO_EDGE = 70;
const BRIDGE_TO_SHORE = 85;
/** How far a bridge stays from a gate, and from the middle of any other building. */
const BRIDGE_TO_GATE = 70;
const BRIDGE_TO_BUILDING = 100;
/** How far apart bridges are, over a river and round a moat. */
const RIVER_BRIDGES_APART = 260;
const MOAT_BRIDGES_APART = 170;

/** One coordinate of a curve that runs from `from` to `to`, `share` of the way along. `before` and `after` are the turns next to these. */
const alongCurve = (before: number, from: number, to: number, after: number, share: number) =>
  Math.round(
    0.5 *
      (2 * from +
        (to - before) * share +
        (2 * before - 5 * from + 4 * to - after) * share * share +
        (3 * from - before - 3 * to + after) * share * share * share),
  );

/** A smooth line through all these turns. */
function curveThrough(turns: Point[]): Point[] {
  const last = turns.length - 1;
  const curve: Point[] = [];
  for (let i = 0; i < last; i++) {
    const before = turns[Math.max(0, i - 1)];
    const from = turns[i];
    const to = turns[i + 1];
    const after = turns[Math.min(last, i + 2)];
    for (let k = 0; k < STRETCHES_PER_TURN; k++) {
      const share = k / STRETCHES_PER_TURN;
      curve.push([
        alongCurve(before[0], from[0], to[0], after[0], share),
        alongCurve(before[1], from[1], to[1], after[1], share),
      ]);
    }
  }
  const [endX, endY] = turns[last];
  curve.push([Math.round(endX), Math.round(endY)]);
  return curve;
}

/**
 * Lets a river run across the map, between bases and past the middle, the first base being at the angle `ringTurn`. None when it keeps coming too
 * near to one. Sets `s.river`. Every try draws six random numbers.
 */
export function makeRiver(s: State, ringTurn: number) {
  const players = s.players.length;
  const midX = s.w / 2;
  const midY = s.h / 2;
  const beyondEdge = (angle: number): Point => [
    midX + cos(angle) * s.w * 0.75,
    midY + sin(angle) * s.h * 0.8,
  ];
  const wobble = () => (rnd(s) - 0.5) * RIVER_WOBBLE;
  const oneThirdIn = ([x, y]: Point): Point => [(x * 2 + midX) / 3 + wobble(), (y * 2 + midY) / 3 + wobble()];
  const start = beyondEdge(ringTurn + Math.PI / players);
  const end = beyondEdge(ringTurn + ((Math.floor(players / 2) + 0.5) * TAU) / players);
  const bases = s.structs.filter((building) => building.k === 'base');
  const leastDistance = RULES.gate.radius + RULES.river.width / 2 + GATE_TO_RIVER;
  for (let tries = 0; tries < RIVER_TRIES; tries++) {
    s.river = curveThrough([
      start,
      oneThirdIn(start),
      [midX + wobble(), midY + wobble()],
      oneThirdIn(end),
      end,
    ]);
    if (bases.every((base) => riverDist(s, base.x, base.y) > leastDistance)) return;
  }
  s.river = [];
}

/** Lets a river run all the way round the middle of the map. Sets `s.river`, whose last place is its first. Two random draws. */
export function makeMoat(s: State) {
  const wobbleOfTwo = rnd(s) * TAU;
  const wobbleOfThree = rnd(s) * TAU;
  const moat: Point[] = [];
  for (let i = 0; i <= MOAT_STRETCHES; i++) {
    const angle = ((i % MOAT_STRETCHES) * TAU) / MOAT_STRETCHES;
    const far = 1 + 0.05 * (cos(2 * angle + wobbleOfTwo) + cos(3 * angle + wobbleOfThree));
    moat.push([
      Math.round(s.w / 2 + cos(angle) * far * s.w * 0.175),
      Math.round(s.h / 2 + sin(angle) * far * s.h * 0.21),
    ]);
  }
  s.river = moat;
}

/** Could a bridge be here, going by the edge of the map and by deep water? */
function isOpenBank(s: State, [x, y]: Point): boolean {
  if (x <= BRIDGE_TO_EDGE || y <= BRIDGE_TO_EDGE) return false;
  if (x >= s.w - BRIDGE_TO_EDGE || y >= s.h - BRIDGE_TO_EDGE) return false;
  return !deep(s, x, y) && (!shoresOf(s).length || shoreDist(s, x, y) > BRIDGE_TO_SHORE);
}

/** How many bridges a river gets. */
function bridgesOverRiver(players: number): number {
  if (players < 4) return 2;
  return players < 6 ? 3 : 4;
}

/** How far along the river bridge `k` of `count` should be, as a share. They keep the same distances, but those of either half move by `shift`. */
function shareAlong(k: number, count: number, shift: number): number {
  const evenly = (k + 0.5) / count;
  const doubled = k * 2 + 1;
  if (doubled < count) return evenly + shift;
  if (doubled > count) return evenly - shift;
  return evenly;
}

/** Is a bridge at (x, y) clear of buildings, and at least `apart` from the other bridges? */
function clearForBridge(s: State, [x, y]: Point, apart: number): boolean {
  const tooNear = (building: Struct) => {
    const gap = building.k === 'base' ? RULES.gate.radius + BRIDGE_TO_GATE : BRIDGE_TO_BUILDING;
    return lengthOf(building.x - x, building.y - y) < gap;
  };
  return (
    !s.structs.some(tooNear) && !s.bridges.some((bridge) => lengthOf(bridge[0] - x, bridge[1] - y) < apart)
  );
}

/** A bridge at place `i` of the river, straight across it. */
function bridgeAt(river: Point[], i: number): Bridge {
  const [x, y] = river[i];
  const dx = river[i + 1][0] - river[i - 1][0];
  const dy = river[i + 1][1] - river[i - 1][1];
  const length = lengthOf(dx, dy) || 1;
  return [x, y, -dy / length, dx / length];
}

/**
 * Puts bridges evenly along the part of the river that is on the map, clear of buildings. `ring`: round a moat, one facing every base instead,
 * the first at this angle. Adds to `s.bridges`, one fewer for each that finds no place. One random draw, also with a ring.
 */
export function makeBridges(s: State, ring: number | null = null) {
  const { river } = s;
  const players = s.players.length;
  const open: number[] = []; // places in `river`, but not its ends
  for (let i = 1; i < river.length - 1; i++) if (isOpenBank(s, river[i])) open.push(i);
  const count = ring === null ? bridgesOverRiver(players) : players;
  const apart = ring === null ? RIVER_BRIDGES_APART : MOAT_BRIDGES_APART;
  const shift = (rnd(s) - 0.5) * 0.12;

  /** How far place `i` of the river is from where bridge `k` should be. */
  const missesBy = (k: number, i: number): number => {
    if (ring === null) return Math.abs(open.indexOf(i) / open.length - shareAlong(k, count, shift));
    const angle = ring + (k * TAU) / players;
    const facingX = s.w / 2 + cos(angle) * s.w;
    const facingY = s.h / 2 + sin(angle) * s.h;
    return lengthOf(river[i][0] - facingX, river[i][1] - facingY);
  };
  for (let k = 0; k < count; k++) {
    const nearestFirst = [...open].sort((a, b) => missesBy(k, a) - missesBy(k, b) || a - b);
    const place = nearestFirst.find((i) => clearForBridge(s, river[i], apart));
    if (place !== undefined) s.bridges.push(bridgeAt(river, place));
  }
}
