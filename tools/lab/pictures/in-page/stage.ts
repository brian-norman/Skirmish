// What is in front of the camera while a scene is drawn.
import type { Point, State, Struct } from '../../../../src/sim/types.ts';
import type { View } from '../../../../src/render/types.ts';
import type { SceneInPage } from '../kinds.ts';

export interface Stage {
  scene: SceneInPage;
  s: State;
  view: View;
  /** Which frame of the scene this is. */
  index: number;
  /** Where rivals are closest to each other when the scene begins. */
  focus: { x: number; y: number };
}

/** The base of the player, or any building once they have none. */
export const home = ({ s }: Stage): Struct => s.structs.find((struct) => struct.o === 0) ?? s.structs[0];

/** The troop of the player that has a rival nearest to it. */
function nearestToRivals(s: State) {
  let best = null;
  let least = Infinity;
  for (const troop of s.troops) {
    if (troop.o !== 0) continue;
    for (const rival of s.troops) {
      const distance = Math.hypot(rival.x - troop.x, rival.y - troop.y);
      if (!Sim.ally(s, 0, rival.o) && distance < least) {
        least = distance;
        best = troop;
      }
    }
  }
  return best;
}

/** Where to look for a fight, or the middle of the map when nobody is left to fight. */
export function focusOf(s: State) {
  const { x, y } = nearestToRivals(s) ?? { x: s.w / 2, y: s.h / 2 };
  return { x, y };
}

/** The two ends of a wall. */
export const endsOf = ({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }): Point[] => [
  [x1, y1],
  [x2, y2],
];
