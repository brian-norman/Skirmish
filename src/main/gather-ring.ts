// Which troops a hand gets hold of. Knows nothing of the page: selection.ts connects it to the finger.
import type { Troop } from '../sim/types.ts';

/** The radius of the ring when it appears round a finger, in pixels. */
export const SMALLEST_RING = 16;
/** It grows by this many pixels a second, and by this share of itself. */
const RING_GROWS = 90;
const RING_GROWS_BY = 1.1;
/** The largest it gets, as a share of the longer side of the screen. */
const LARGEST_RING = 0.7;

/** The radius of the ring after so many seconds more, in pixels. */
export const grownRing = (radius: number, seconds: number, screen: { width: number; height: number }) =>
  Math.min(
    Math.max(screen.width, screen.height) * LARGEST_RING,
    radius + (RING_GROWS + radius * RING_GROWS_BY) * seconds,
  );

/** The troops nearer than this to a place on the map. */
export const troopsNear = (troops: Troop[], x: number, y: number, reach: number) =>
  troops.filter((troop) => Math.hypot(troop.x - x, troop.y - y) < reach);

/** Troops nearer to each other than this, in map units, are of one bunch. */
const BUNCH_GAP = 34;

/** These troops and all that stand with them, from one to the next. */
export function bunchAround(first: Troop[], troops: Troop[]): Troop[] {
  const bunch = new Set(first);
  const toLookRound = [...first];
  for (let troop = toLookRound.pop(); troop; troop = toLookRound.pop()) {
    for (const other of troops) {
      if (!bunch.has(other) && Math.hypot(other.x - troop.x, other.y - troop.y) < BUNCH_GAP) {
        bunch.add(other);
        toLookRound.push(other);
      }
    }
  }
  return [...bunch];
}
