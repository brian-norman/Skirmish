// Crates and wagons that a mission brings in, and the band that runs off with one.
import * as Sim from '../../sim.ts';
import { RULES } from '../../sim.ts';
import type { Drop, DropKind, PlayerId, Point, State, Troop, TroopId } from '../../sim/types.ts';
import { lengthOf } from '../geometry.ts';
import { FOE } from '../seats.ts';
import type { Spot } from '../types.ts';

/** Only troops this near to a part of the hoard can run off with it. */
const WITHIN_GRASP = 330;
/** How far a carried crate can move in a step, after the middle of its band. */
const CARRIED_PER_STEP = 2;
/** The band has reached a place on its round when its middle is this near. */
const REACHED = 70;
/** How many seconds pass between two orders to go on, which is also how long the band rests at each place. */
const BREATHER = 3;

/**
 * Lets a crate or a wagon fall at a chosen spot. `own` makes it part of somebody's hoard, already on the ground.
 */
export function dropCrate(s: State, kind: DropKind, [x, y]: Spot, own?: PlayerId): Drop {
  const isHoarded = own !== undefined && own >= 0;
  const landsAt = isHoarded ? s.t : s.t + RULES.supply.fall;
  const drop: Drop = { id: s.next++, k: kind, x, y, at: landsAt, capBy: Sim.NOBODY, cap: 0 };
  if (isHoarded) drop.own = own;
  else s.ev.push({ k: 'drop', x, y, kind });
  s.drops.push(drop);
  return drop;
}

/** Any of these spots that is at least `apart` from every crate and wagon, and not `last`, where one fell before. One random draw. */
export function randomSpot(s: State, spots: Point[], apart: number, last?: Point): Point {
  const free = spots.filter(
    ([x, y]) =>
      !s.drops.some((drop) => lengthOf(drop.x - x, drop.y - y) < apart) &&
      (x !== last?.[0] || y !== last?.[1]),
  );
  return free[Math.floor(Sim.rnd(s) * free.length)];
}

/**
 * A band of `size` runs off with part of the hoard, round and round the places in `lap` until somebody catches them. False once nobody of
 * the band is left.
 */
export function carryOff(s: State, drop: Drop, lap: Point[], size: number) {
  const troops = s.troops.filter((troop) => troop.o === FOE);
  if (!drop.band) {
    drop.band = nearestTroops(troops, drop, size);
    drop.leg = nearestPlace(lap, drop);
  }
  const ids = drop.band;
  const band = troops.filter((troop) => ids.includes(troop.id));
  if (!band.length) {
    drop.band = [];
    return false;
  }
  const x = band.reduce((sum, troop) => sum + troop.x, 0) / band.length;
  const y = band.reduce((sum, troop) => sum + troop.y, 0) / band.length;
  const share = Math.min(1, CARRIED_PER_STEP / (lengthOf(x - drop.x, y - drop.y) || 1));
  drop.x += (x - drop.x) * share;
  drop.y += (y - drop.y) * share;
  let leg = drop.leg ?? 0; // it has one for as long as it has a band
  if (lengthOf(x - lap[leg][0], y - lap[leg][1]) < REACHED) {
    leg = (leg + 1) % lap.length;
    drop.leg = leg;
    drop.set = s.t; // and a short breather
  }
  if (s.t > (drop.set || 0) + BREATHER) {
    drop.set = s.t;
    Sim.order(s, FOE, ids, ...lap[leg]);
  }
  return true;
}

/** The `size` of these troops who are nearest to a crate, if they are near enough at all. */
function nearestTroops(troops: Troop[], drop: Drop, size: number): TroopId[] {
  const distance = (troop: Troop) => lengthOf(troop.x - drop.x, troop.y - drop.y);
  return troops
    .filter((troop) => distance(troop) < WITHIN_GRASP)
    .sort((a, b) => distance(a) - distance(b) || a.id - b.id)
    .slice(0, size)
    .map((troop) => troop.id);
}

/** Which of these places is nearest to a crate, the first of them if several are. */
function nearestPlace(places: Point[], drop: Drop): number {
  const distance = ([x, y]: Point) => lengthOf(x - drop.x, y - drop.y);
  return places.reduce((best, place, i) => (distance(place) < distance(places[best]) ? i : best), 0);
}
