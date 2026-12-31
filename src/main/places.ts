// Places on the map or on the screen, and how they are measured. Knows nothing of the page.
import type { Point } from '../sim/types.ts';

/** How far apart two places are. */
export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Places are sent in tenths, which is finer than anybody can point. */
export const roundToTenth = (value: number) => Math.round(value * 10) / 10;
