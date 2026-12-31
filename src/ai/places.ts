// Distances, and what is nearest to a place.
import * as Sim from '../sim.ts';
import type { Circle, Player, State, Struct, Troop } from '../sim/types.ts';
import type { Place } from './types.ts';

/** A full turn, in radians. */
export const TAU = Math.PI * 2;

/** How long the way (x, y) is. `Math.hypot` may differ between browsers, so it is worked out here. */
export const lengthOf = (x: number, y: number) => Math.sqrt(x * x + y * y);

/** How far apart two places are. */
export const distance = (a: Place, b: Place) => lengthOf(a.x - b.x, a.y - b.y);

/** How far from a place a troop will be once it is where it was sent. */
export const distanceFromGoal = (troop: Troop, place: Place) =>
  lengthOf(troop.tx - place.x, troop.ty - place.y);

/** Whether a troop is on its way to within `radius` of a place. */
export const isBoundFor = (troop: Troop, place: Place, radius: number) =>
  troop.moving && distanceFromGoal(troop, place) < radius;

/** Whichever of these is nearest to a place, the first of them if several are, or null when there are none. */
export const nearestTo = <Item extends Place>(list: Item[], place: Place): Item | null => {
  let nearest: Item | null = null;
  let least = 1e9;
  for (const candidate of list) {
    const away = distance(candidate, place);
    if (away < least) {
      least = away;
      nearest = candidate;
    }
  }
  return nearest;
};

/** How far the nearest of these is from a place. */
export const distanceToNearest = (list: Place[], place: Place) => {
  const nearest = nearestTo(list, place);
  return nearest ? distance(nearest, place) : Infinity;
};

/** The bases of a player's rivals. */
export const rivalBases = (s: State, player: Player): Struct[] =>
  s.structs.filter((struct) => struct.k === 'base' && !Sim.ally(s, struct.o, player.id));

/** The rival base nearest to a place, or null when none is left. */
export const nearestRivalBase = (s: State, player: Player, place: Place) =>
  nearestTo(rivalBases(s, player), place);

/**
 * The circle of forest or hill closest to any of these buildings, if one is less than `within` away. The list runs in seat order, so never just
 * take the first.
 */
export function nearestCircle(circles: Circle[], from: Place[], within: number): Circle | null {
  let nearest: Circle | null = null;
  let least = within;
  for (const circle of circles) {
    for (const place of from) {
      const away = lengthOf(place.x - circle[0], place.y - circle[1]);
      if (away < least) {
        least = away;
        nearest = circle;
      }
    }
  }
  return nearest;
}
