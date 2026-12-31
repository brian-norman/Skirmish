// The quickest ways, over bridges and round deep water, and setting a troop or a wagon on one.
import { lengthOf } from '../exact-math.ts';
import { RULES } from '../rules.ts';
import type { Outline, State, Turn, Walker, Way, Waypoint, Ways } from '../types.ts';
import { deep, dryWay, seaChartOf, shoreDist, shoresOf } from './deep-water.ts';
import { riverCrossings } from './river.ts';

/** What a way costs that there is not, as `quickest` gives it: this or more. */
export const NO_WAY = 1e9;
/** A way with one more turn has to be quicker by this much, so that rounding does not choose between ways that are alike. */
const CLEARLY_QUICKER = 1e-6;

// All of these are in map units.
/** From how near the end of a bridge counts as reached. */
const NEAR_BRIDGE_END = 16;
/** From how near a turn along a shore counts as reached. */
const NEAR_SHORE_TURN = 30;
/** How far to look from a corner of a shore to see on which side the water is. */
const LOOK_FOR_WATER = 6;
/** How far a corner has to stick out for anyone to turn there. */
const STICKS_OUT = 0.5;
/** How far apart two turns along a shore are at least. */
const BETWEEN_TURNS = 58;
/** How far from the edge of the map a turn is at least. */
const TURN_TO_EDGE = 12;
/** The first turn of a shore has no other before it: this is so far away that any place is far enough from it. */
const NO_TURN_YET = 1e9;
/** How far apart the three lanes are in which a crowd goes round. */
const BETWEEN_LANES = 13;

/** How near a turn may be to the shore, as a share of the usual margin. */
const LEAST_MARGIN = 0.6;

/** How much longer it takes to wade the river than to cross as much dry land, in units of dry walking. */
const wadingDelay = (s: State) => RULES.river.width * (1 / (s.wade || RULES.troop.wade) - 1);

/** How long the straight way from (x1, y1) to (x2, y2) takes, in units of dry walking. 1e9 when deep water is in the way. */
const straightCost = (s: State, x1: number, y1: number, x2: number, y2: number) =>
  dryWay(s, x1, y1, x2, y2)
    ? lengthOf(x2 - x1, y2 - y1) + riverCrossings(s, x1, y1, x2, y2) * wadingDelay(s)
    : NO_WAY;

/**
 * Everywhere a detour can turn: both ends of each bridge, and points along the shores where the land bends round the water.
 * `far` is the quickest time between any two, `via` the first turn to take. Time is in units of dry walking.
 * Worked out once, and again when the shores, the river, the bridges or the speed of wading change.
 */
function waysOf(s: State): Ways {
  const chart = seaChartOf(s);
  const known = chart.ways;
  const key = s.bridges.length + (s.wade || 0);
  if (known && known.key === key && known.river === s.river && known.bridges === s.bridges) return known;
  const turns = bridgeEnds(s); // these come first, as `timesBetween` counts on
  for (const shore of shoresOf(s)) addShoreTurns(s, shore, turns);
  const far = timesBetween(s, turns);
  const via = turns.map(() => turns.map((_, j) => j));
  joinWays(far, via);
  chart.ways = { key, river: s.river, bridges: s.bridges, P: turns, far, via };
  return chart.ways;
}

/** Both ends of each bridge, one after the other. */
function bridgeEnds(s: State): Turn[] {
  const turns: Turn[] = [];
  const half = RULES.bridge.half;
  for (const [x, y, ux, uy] of s.bridges) {
    turns.push(
      [x + ux * half, y + uy * half, -uy, ux, NEAR_BRIDGE_END],
      [x - ux * half, y - uy * half, -uy, ux, NEAR_BRIDGE_END],
    );
  }
  return turns;
}

/** Adds the turns along one shore: a little way inland from the corners where the water sticks out into the land. */
function addShoreTurns(s: State, shore: Outline, turns: Turn[]) {
  const margin = RULES.water.margin;
  let lastX = NO_TURN_YET;
  let lastY = NO_TURN_YET;
  for (let i = 0; i < shore.length; i++) {
    const before = shore[(i + shore.length - 1) % shore.length];
    const corner = shore[i];
    const after = shore[(i + 1) % shore.length];
    // (inlandX, inlandY) points away from the water, square to the shore, and is one unit long.
    const length = lengthOf(after[0] - before[0], after[1] - before[1]) || 1;
    let inlandX = -(after[1] - before[1]) / length;
    let inlandY = (after[0] - before[0]) / length;
    if (deep(s, corner[0] + inlandX * LOOK_FOR_WATER, corner[1] + inlandY * LOOK_FOR_WATER)) {
      inlandX = -inlandX;
      inlandY = -inlandY;
    }
    const bend =
      inlandX * (before[0] + after[0] - 2 * corner[0]) + inlandY * (before[1] + after[1] - 2 * corner[1]);
    if (bend > -STICKS_OUT) continue; // the water does not stick out here, so nobody turns
    const x = corner[0] + inlandX * margin;
    const y = corner[1] + inlandY * margin;
    if (lengthOf(x - lastX, y - lastY) < BETWEEN_TURNS || !canTurnAt(s, x, y)) continue;
    turns.push([x, y, inlandX, inlandY, NEAR_SHORE_TURN]);
    lastX = x;
    lastY = y;
  }
}

/** Is this on the map, dry, and not too near another piece of shore? */
function canTurnAt(s: State, x: number, y: number) {
  if (x < TURN_TO_EDGE || y < TURN_TO_EDGE || x > s.w - TURN_TO_EDGE || y > s.h - TURN_TO_EDGE) return false;
  return !deep(s, x, y) && !(shoreDist(s, x, y) < RULES.water.margin * LEAST_MARGIN);
}

/** How long it takes from each turn straight to each other. The ends of the bridges must come first, two and two. */
function timesBetween(s: State, turns: Turn[]) {
  const bridgeEndCount = s.bridges.length * 2;
  const time = (i: number, j: number) => {
    if (i === j) return 0;
    const otherEnd = i ^ 1;
    if (i < bridgeEndCount && j === otherEnd) return 2 * RULES.bridge.half; // over the bridge, with dry feet
    return straightCost(s, turns[i][0], turns[i][1], turns[j][0], turns[j][1]);
  };
  return turns.map((_, i) => turns.map((_other, j) => time(i, j)));
}

/** Finds the quickest ways with any number of turns, in place: lets every turn in its order shorten the ways between all others. */
function joinWays(far: number[][], via: number[][]) {
  const count = far.length;
  for (let middle = 0; middle < count; middle++) {
    for (let i = 0; i < count; i++) {
      if (!(far[i][middle] < NO_WAY)) continue;
      for (let j = 0; j < count; j++) {
        if (far[i][middle] + far[middle][j] < far[i][j] - CLEARLY_QUICKER) {
          far[i][j] = far[i][middle] + far[middle][j];
          via[i][j] = via[i][middle];
        }
      }
    }
  }
}

/** The quickest way between two places, by bridges and round lakes. a and b are its first and last turns, or -1 when straight is best. */
export function quickest(s: State, x1: number, y1: number, x2: number, y2: number): Way {
  const quickestWay: Way = { cost: straightCost(s, x1, y1, x2, y2), a: -1, b: -1 };
  const { P: turns, far } = waysOf(s);
  const lastTurns = turnsNear(s, turns, x2, y2, quickestWay.cost);
  if (!lastTurns.length) return quickestWay;
  for (let i = 0; i < turns.length; i++) {
    const x = turns[i][0];
    const y = turns[i][1];
    if (lengthOf(x - x1, y - y1) >= quickestWay.cost) continue;
    const toFirst = straightCost(s, x1, y1, x, y);
    if (toFirst >= quickestWay.cost) continue;
    for (const [last, fromLast] of lastTurns) {
      const cost = toFirst + far[i][last] + fromLast;
      if (cost < quickestWay.cost) {
        quickestWay.cost = cost;
        quickestWay.a = i;
        quickestWay.b = last;
      }
    }
  }
  return quickestWay;
}

/** The turns from which the straight way to (x, y) costs less than `most`, and what it costs. */
function turnsNear(s: State, turns: Turn[], x: number, y: number, most: number) {
  const near: [turn: number, cost: number][] = [];
  for (let i = 0; i < turns.length; i++) {
    const turnX = turns[i][0];
    const turnY = turns[i][1];
    if (lengthOf(turnX - x, turnY - y) >= most) continue; // no way is shorter than that, so do not look for water
    const cost = straightCost(s, turnX, turnY, x, y);
    if (cost < most) near.push([i, cost]);
  }
  return near;
}

/**
 * Sets the turns that a troop or wagon takes to where it is going. It goes round when the straight way is under deep water, or when a bridge is
 * quicker than wading. Otherwise its turns stay as they are.
 */
export function setRoute(s: State, walker: Walker) {
  if (!s.bridges.length && !s.lakes.length && !s.coast.length) return;
  const { x, y, tx, ty } = walker;
  if (riverCrossings(s, x, y, tx, ty) % 2 === 0 && dryWay(s, x, y, tx, ty)) return;
  const way = quickest(s, x, y, tx, ty);
  if (way.a >= 0) walker.wp = turnsBetween(s, walker, way.a, way.b);
}

/** The turns from place `first` to place `last` in `waysOf`, for this walker: three lanes side by side, so that a crowd does not walk in single file. */
function turnsBetween(s: State, walker: Walker, first: number, last: number) {
  const { P: turns, via } = waysOf(s);
  const lane = ((walker.id % 3) - 1) * BETWEEN_LANES;
  const route: Waypoint[] = [];
  if (first < 0) return route;
  for (let i = first; ; i = via[i][last]) {
    const [x, y, sideX, sideY, near] = turns[i];
    const aside = near === NEAR_BRIDGE_END ? lane : lane / 2;
    route.push([x + sideX * aside, y + sideY * aside, near]);
    if (i === last) return route;
  }
}
