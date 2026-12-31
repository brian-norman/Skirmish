// The names and looks that a mission gives to buildings.
import type { State } from '../sim/types.ts';
import { weOwnBuildingAt } from './holdings.ts';
import { DAY } from './time.ts';
import type { Costume, Mark, Spot, Wearer } from './types.ts';

/** How high the name of a building stands above its middle, if the mission does not say. */
const ROOF = 32;

/**
 * Makes a mission's `look`: whatever stands exactly on one of the spots wears the costume listed with them. What a mission calls by a name
 * of its own also looks like it: costumes are pieces in render/pieces/piece-looks.ts.
 */
export const costumesAt =
  (...wardrobe: [costume: Costume, spots: Spot[]][]) =>
  (_s: State, wearer: Wearer) =>
    wearer.k && wardrobe.find(([, spots]) => spots.some(([x, y]) => wearer.x === x && wearer.y === y))?.[0];

/**
 * Writes a name over these spots for the first day, each until the place is yours. `roof` is how high above the spot, and `isMine` says when
 * a place counts as yours.
 */
export function nameTags(
  s: State,
  spots: Spot[],
  tag: string,
  roof = ROOF,
  isMine = (spot: Spot) => weOwnBuildingAt(s, spot),
): Mark[] {
  if (s.t >= DAY) return [];
  return spots.filter((spot) => !isMine(spot)).map(([x, y]) => ({ at: [x, y], tag, roof }));
}
