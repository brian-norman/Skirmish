// Distances and angles.
import type { Troop } from '../sim/types.ts';

/** Where something is, a troop or whatever else has a place. */
export type Place = Pick<Troop, 'x' | 'y'>;

/** How long a line is that goes `x` across and `y` down. */
export const lengthOf = (x: number, y: number) => Math.sqrt(x * x + y * y);
/** How far apart two things are. */
export const distance = (a: Place, b: Place) => lengthOf(a.x - b.x, a.y - b.y);
/** Once round, as an angle for `Sim.sin` and `Sim.cos`. */
export const FULL_CIRCLE = Math.PI * 2;
