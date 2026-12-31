// The hill the Mason wants, the map of `hill` and `tower`. Changing it changes both.
import type { Point, State } from '../../sim/types.ts';
import { grove } from './landscape.ts';

export const HILL: Point = [800, 550];

// The hill the Mason wants, in 'hill' and again in 'tower'
export const ridge = (s: State) => {
  s.hills = [
    [...HILL, 168],
    [905, 625, 105],
  ];
  s.woods = [...grove(600, 270, 50), ...grove(990, 860, 50)];
};
