// Distances, and what is nearest to a place.
import { ally } from '../sim.ts';
import type { Circle, Player, State } from '../sim/types.ts';
import type { Place } from './types.ts';

export const lengthOf = (x: number, y: number) => Math.sqrt(x * x + y * y);
export const TAU = Math.PI * 2;

export const nearestTo = <T extends Place>(list: T[], x: number, y: number): T | null => {
  let m: T | null = null;
  let d = 1e9;
  for (const b of list) {
    const q = lengthOf(b.x - x, b.y - y);
    if (q < d) {
      d = q;
      m = b;
    }
  }
  return m;
};
export const nearestRivalBase = (s: State, p: Player, x: number, y: number) =>
  nearestTo(
    s.structs.filter((b) => b.k === 'base' && !ally(s, b.o, p.id)),
    x,
    y,
  );

// The circle of forest or hill closest to any of these buildings. The list runs in seat order, so never just take the first.
export function nearestCircle(list: Circle[], from: Place[], d: number): Circle | null {
  let m: Circle | null = null;
  for (const c of list) {
    for (const b of from) {
      const q = lengthOf(b.x - c[0], b.y - c[1]);
      if (q < d) {
        d = q;
        m = c;
      }
    }
  }
  return m;
}
