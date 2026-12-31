// Distances and angles.

/** How long a line is that goes `x` across and `y` down. */
export const lengthOf = (x: number, y: number) => Math.sqrt(x * x + y * y);
/** Once round, as an angle for `Sim.sin` and `Sim.cos`. */
export const FULL_CIRCLE = Math.PI * 2;
