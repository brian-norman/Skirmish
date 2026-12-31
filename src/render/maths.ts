// Small sums that several parts of the drawing need.

/** All the way round, in radians. */
export const TAU = Math.PI * 2;

/** How far something has got that shoots a little past its goal and then settles, at share `u` of its time. 1 is there. */
export const overshoot = (u: number) => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2;

/** A number from 0 to 1 that looks drawn at random, but is the same for the same place, every time. */
export const chanceAt = (a: number, b: number) => {
  const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
