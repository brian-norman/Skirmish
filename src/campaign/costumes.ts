// The names and looks that a mission gives to buildings.
import type { State } from '../sim/types.ts';
import { weOwnBuildingAt } from './holdings.ts';
import { DAY } from './time.ts';
import type { Costume, Mark, Spot, Wearer } from './types.ts';

/**
 * Makes a mission's `look`: whatever stands exactly on one of the spots wears the costume listed with them. What a mission calls by a name
 * of its own also looks like it: costumes are pieces in render.ts.
 */
export const costumesAt =
  (...list: [costume: Costume, spots: Spot[]][]) =>
  (s: State, b: Wearer) =>
    b.k && list.find(([, spots]) => spots.some(([x, y]) => b.x === x && b.y === y))?.[0];

/**
 * Writes a name over these spots for the first day, each until the place is yours. `roof` is how high above the spot, and `mine` says when
 * a place counts as yours.
 */
export const nameTags = (
  s: State,
  spots: Spot[],
  tag: string,
  roof = 32,
  mine = (p: Spot) => weOwnBuildingAt(s, p),
): Mark[] => (s.t < DAY ? spots.filter((p) => !mine(p)).map(([x, y]) => ({ at: [x, y], tag, roof })) : []);
