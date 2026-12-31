// The river in flood, the map of `stones` and `bridge`. Changing it changes both.
import type { State } from '../../sim/types.ts';
import { grove } from './landscape.ts';

/**
 * Lays out the river, which can hardly be waded, its two bridges, the hills and the woods. The big bridge is the first in the list, and the
 * old footbridge the second.
 */
export function layFloodedRiver(s: State) {
  s.wade = 0.1;
  s.river = [
    [835, -80],
    [850, 60],
    [862, 200],
    [872, 360],
    [860, 525],
    [846, 690],
    [862, 860],
    [880, 1000],
    [890, 1140],
  ];
  s.bridges = [
    [860, 525, 1, 0],
    [854, 105, 1, 0],
  ];
  s.hills = [
    [1090, 790, 95],
    [420, 520, 80],
  ];
  s.woods = [...grove(1040, 230, 58), ...grove(620, 760, 50)];
}
