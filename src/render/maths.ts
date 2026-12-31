// Small sums that several parts of the drawing need.

/** All the way round, in radians. */
export const TAU = Math.PI * 2;
/** The four ways out from a middle, for a cross hair. */
export const FOUR_WAYS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Straight up, where every dial begins, as a canvas counts angles. */
export const TWELVE_O_CLOCK = -TAU / 4;

/** How far something has got that shoots a little past its goal and then settles, at this share of its time. 1 is there. */
export const overshoot = (share: number) => 1 + 2.7 * (share - 1) ** 3 + 1.7 * (share - 1) ** 2;

/** A number from 0 to 1 that looks drawn at random, but is the same for the same place, every time. */
export const chanceAt = (x: number, y: number) => {
  const jumble = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return jumble - Math.floor(jumble);
};
