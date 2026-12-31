// The hill the Mason wants, the map of `hill` and `tower`. Changing it changes both.
import type { Point, State } from '../../sim/types.ts';
import { grove } from './landscape.ts';

/** The top, and the place of the tower. */
export const HILLTOP: Point = [800, 550];
/** Whoever is this near to it stands on the top, and holds it. */
export const TOP_RADIUS = 92;

/** Lays out the hill, a smaller one beside it, and the woods. */
export const layHilltop = (s: State) => {
  s.hills = [
    [...HILLTOP, 168],
    [905, 625, 105],
  ];
  s.woods = [...grove(600, 270, 50), ...grove(990, 860, 50)];
};
