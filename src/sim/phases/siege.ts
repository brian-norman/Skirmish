// The siege crate of the endgame: when it comes, where it is fair to land it, and who has its power.
import { rnd } from '../chance.ts';
import { emit } from '../events.ts';
import { lengthOf } from '../exact-math.ts';
import { inAnyCircle, segDist } from '../geometry.ts';
import { deep, shoreDist, shoresOf } from '../ground/deep-water.ts';
import { riverDist } from '../ground/river.ts';
import { quickest } from '../ground/ways.ts';
import { teamOf } from '../players.ts';
import { NOBODY, RULES } from '../rules.ts';
import type { PlayerId, Point, State, Struct } from '../types.ts';

/** With no fair place to be found, seconds until the next search. */
const SEARCH_AGAIN = 2;

// How much room the crate needs, in map units.
/** From its ring to the edge of the map. */
const ROOM_TO_EDGE = 20;
/** From its middle to a forest. */
const ROOM_TO_WOODS = 30;
/** From its middle to a shore. */
const ROOM_TO_SHORE = 70;
/** From its middle to a shore, on a map with a lake in the middle, where there is less ground to choose from. */
const ROOM_TO_SHORE_BY_LAKE = 45;
/** From its middle to a building other than a base. */
const ROOM_TO_BUILDINGS = 80;
/** From its ring to the middle of another crate or a wagon. */
const ROOM_TO_DROPS = 80;
/** From its middle to a wall. */
const ROOM_TO_WALLS = 45;

/** How many places to try. With water about, little ground is fair, so look harder. */
const TRIES = 160;
const TRIES_WITH_SHORES = 480;
const TRIES_BY_LAKE = 640;

// What a place costs besides being unfair, in units of dry walking.
/** For one in the river, or this near to its banks. */
const COST_OF_RIVER = 60;
const NEAR_BANK = 30;
/** For each unit it is away from the middle of the map. */
const COST_OF_DISTANCE = 0.1;
/** Whatever costs as much as this cannot be reached by everyone. */
const OUT_OF_REACH = 1e8;

/** With more than two sides, how many of the places that look fairest are walked to. */
const FAIREST_BY_EYE = 20;
/** With two sides, the search for where the middle is stops when this many places or fewer are left. */
const FEW_ENOUGH = 16;
/** What the search keeps beyond the place it has looked at, and what is looked at beyond the places it leaves: the order by eye is not exact. */
const KEPT_IN_SEARCH = 2;
const LOOKED_AT_BEYOND = 4;

/** The bases of one side. */
type Homes = Struct[];
/** How far a place is from a base, by eye or on foot. */
type DistanceFrom = (base: Struct) => number;

/** A place where the crate could land. */
interface Spot {
  x: number;
  y: number;
  /** How unfair it is by eye: `lead` with two sides, `spread` with more. */
  byEye: number;
  /** The same on foot, with two sides, once somebody has asked. */
  onFoot?: number;
}

/** Do walls break fast for this player just now? In the oldest saves `siege` can be missing: comparing with undefined is false, as it should be. */
export const sieging = (s: State, pid: PlayerId): boolean => pid >= 0 && s.players[pid].siege! > s.t;

/** Announces the next siege crate of the endgame when it is due, and sets when the one after it comes. */
export function scheduleSiegeCrate(s: State) {
  if (s.final === null || s.scripted || s.t < s.siegeAt - RULES.final.fall) return;
  // The last one may still be lying there.
  if (!s.drops.some((drop) => drop.k === 'siege')) {
    const spot = fairSpot(s);
    if (!spot) {
      s.siegeAt += SEARCH_AGAIN;
      return;
    }
    announceSiegeCrate(s, spot);
  }
  const day = RULES.daySeconds;
  s.siegeAt = Math.ceil((s.siegeAt + day / 2) / day) * day; // the first dawn that is at least half a day later
}

/** Puts a siege crate on its way down to this place, to land at `s.siegeAt`. */
function announceSiegeCrate(s: State, [x, y]: Point) {
  s.drops.push({ id: s.next++, k: 'siege', x, y, at: s.siegeAt, capBy: NOBODY, cap: 0 });
  emit(s, 'drop', { x, y, kind: 'siege' });
}

/**
 * Open ground that every side reaches in about the same time, as near the middle as can be.
 * A river between them may be the only fair place, and it is shallow. Walls are only in the way if there is a choice.
 */
function fairSpot(s: State): Point | null {
  const sides = homesOfSides(s);
  for (const clearOfWalls of [true, false]) {
    const spots = openSpots(s, sides, clearOfWalls);
    const best = sides.length > 2 ? fairestOfMany(s, sides, spots) : fairestOfTwo(s, sides, spots);
    if (best) return [best.x, best.y];
  }
  return null;
}

/** The bases of each side that is still in the war, in the order of their first players. */
function homesOfSides(s: State): Homes[] {
  const living = s.players.filter((player) => player.alive);
  const teams = [...new Set(living.map((player) => player.team))];
  return teams.map((team) =>
    s.structs.filter((struct) => struct.k === 'base' && struct.o >= 0 && teamOf(s, struct.o) === team),
  );
}

/** With two sides: how much further the first has to go than the second, below 0 when it is less. */
const lead = (sides: Homes[], distanceFrom: DistanceFrom) =>
  Math.min(...sides[0].map(distanceFrom)) - Math.min(...sides[1].map(distanceFrom));

/** With more than two sides: how much further the last has to go than the first. */
function spread(sides: Homes[], distanceFrom: DistanceFrom) {
  const distances = sides.map((homes) => Math.min(...homes.map(distanceFrom)));
  return Math.max(...distances) - Math.min(...distances);
}

/** Is there a lake, or the sea, in the middle of the map? */
const isLakeInMiddle = (s: State) => deep(s, s.w / 2, s.h / 2);

/** Tries places at random, and returns those with room for the crate, sorted by `Spot.byEye`. */
function openSpots(s: State, sides: Homes[], clearOfWalls: boolean): Spot[] {
  const toEdge = RULES.final.r + ROOM_TO_EDGE;
  const toShore = isLakeInMiddle(s) ? ROOM_TO_SHORE_BY_LAKE : ROOM_TO_SHORE;
  const unfairness = sides.length > 2 ? spread : lead;
  const tries = triesFor(s);
  const spots: Spot[] = [];
  for (let i = 0; i < tries; i++) {
    const x = Math.round(toEdge + rnd(s) * (s.w - 2 * toEdge));
    const y = Math.round(toEdge + rnd(s) * (s.h - 2 * toEdge));
    if (!isOpenGround(s, x, y, toShore) || isNearThings(s, x, y)) continue;
    if (clearOfWalls && isNearWalls(s, x, y)) continue;
    spots.push({ x, y, byEye: unfairness(sides, (base) => lengthOf(base.x - x, base.y - y)) });
  }
  return spots.sort((a, b) => a.byEye - b.byEye);
}

/** How many places to try on this map. */
function triesFor(s: State) {
  if (isLakeInMiddle(s)) return TRIES_BY_LAKE;
  return shoresOf(s).length ? TRIES_WITH_SHORES : TRIES;
}

/** Is this outside forests and deep water, and at least `toShore` from any shore? */
const isOpenGround = (s: State, x: number, y: number, toShore: number) =>
  !inAnyCircle(s.woods, x, y, ROOM_TO_WOODS) &&
  !deep(s, x, y) &&
  !(shoresOf(s).length && shoreDist(s, x, y) < toShore);

/** Is this too near a building, a crate or a wagon? */
const isNearThings = (s: State, x: number, y: number) =>
  s.structs.some(
    (struct) =>
      lengthOf(struct.x - x, struct.y - y) <
      (struct.k === 'base' ? RULES.gate.radius + RULES.final.r : ROOM_TO_BUILDINGS),
  ) || s.drops.some((drop) => lengthOf(drop.x - x, drop.y - y) < RULES.final.r + ROOM_TO_DROPS);

/** Is this too near a wall? */
const isNearWalls = (s: State, x: number, y: number) =>
  s.walls.some((wall) => segDist(x, y, wall.x1, wall.y1, wall.x2, wall.y2) < ROOM_TO_WALLS);

/** The quickest way from a base to this place, in units of dry walking. */
const walkTo =
  (s: State, spot: Spot): DistanceFrom =>
  (base) =>
    quickest(s, base.x, base.y, spot.x, spot.y).cost;

/** The best place for more than two sides: of those that look fairest, the one that is so on foot. */
function fairestOfMany(s: State, sides: Homes[], spots: Spot[]) {
  return cheapest(s, spots.slice(0, FAIREST_BY_EYE), (spot) => spread(sides, walkTo(s, spot)));
}

/**
 * The best place for two sides. By eye the places run from one side to the other. Walking them, round lakes and over bridges, shifts where the
 * middle is, so halve the list until it is found.
 */
function fairestOfTwo(s: State, sides: Homes[], spots: Spot[]) {
  const leadOnFoot = (spot: Spot) => {
    spot.onFoot ??= lead(sides, walkTo(s, spot));
    return spot.onFoot;
  };
  let low = 0;
  let high = spots.length;
  while (high - low > FEW_ENOUGH) {
    const middle = (low + high) >> 1;
    if (leadOnFoot(spots[middle]) < 0) low = middle - KEPT_IN_SEARCH;
    else high = middle + KEPT_IN_SEARCH;
  }
  const around = spots.slice(Math.max(0, low - LOOKED_AT_BEYOND), high + LOOKED_AT_BEYOND);
  return cheapest(s, around, (spot) => Math.abs(leadOnFoot(spot)));
}

/** The first of the places that cost least, by how unfair they are and where they lie. Null when nobody can get to any. */
function cheapest(s: State, spots: Spot[], unfairnessOf: (spot: Spot) => number) {
  const lakeInMiddle = isLakeInMiddle(s);
  let best: Spot | null = null;
  let lowest = OUT_OF_REACH;
  for (const spot of spots) {
    const offMiddle = lakeInMiddle ? 0 : COST_OF_DISTANCE * lengthOf(spot.x - s.w / 2, spot.y - s.h / 2);
    const cost = unfairnessOf(spot) + riverCost(s, spot) + offMiddle;
    if (cost < lowest) {
      lowest = cost;
      best = spot;
    }
  }
  return best;
}

/** What a place costs for being wet, or close to it. */
function riverCost(s: State, { x, y }: Spot) {
  if (!s.river.length) return 0;
  return riverDist(s, x, y) < RULES.river.width / 2 + NEAR_BANK ? COST_OF_RIVER : 0;
}
