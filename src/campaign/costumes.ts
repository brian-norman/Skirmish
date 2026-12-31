// The names and looks that a mission gives to buildings.
import type { State } from '../sim/types.ts';
import { weOwnBuildingAt } from './holdings.ts';
import { DAY } from './time.ts';
import type { Costume, Mark, Spot, Wearer } from './types.ts';

// What a mission calls by a name of its own also looks like it: these are pieces in render.ts, worn by whatever stands on these spots.
// `named` writes the name on the roof for the first day, until the place is yours; `looks` is for a mission's `look`.
export const costumesAt =
  (...list: [costume: Costume, spots: Spot[]][]) =>
  (s: State, b: Wearer) =>
    b.k && list.find(([, spots]) => spots.some(([x, y]) => b.x === x && b.y === y))?.[0];

export const nameTags = (
  s: State,
  spots: Spot[],
  tag: string,
  roof = 32,
  mine = (p: Spot) => weOwnBuildingAt(s, p),
): Mark[] => (s.t < DAY ? spots.filter((p) => !mine(p)).map(([x, y]) => ({ at: [x, y], tag, roof })) : []);
