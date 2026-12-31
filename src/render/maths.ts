// Small sums that several parts of the drawing need.

export const TAU = Math.PI * 2;
export const overshoot = (u: number) => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2; // overshoots a little, then settles
export const chanceAt = (a: number, b: number) => {
  const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return v - Math.floor(v);
}; // the same for the same place, every time
