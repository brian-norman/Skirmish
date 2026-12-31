// Lengths and angles. Online, every player runs this same simulation, so it must give identical results in every browser.
// + - * / and sqrt are exact everywhere; the built-in sin, cos, atan2 and ** are not, so use these.

/** How long the way (x, y) is. */
export const lengthOf = (x: number, y: number) => Math.sqrt(x * x + y * y);

/** A full turn, in radians. */
export const TAU = Math.PI * 2;

/** A quarter of a turn, in radians. */
const QUARTER_TURN = Math.PI / 2;

/** The sine of an angle within an eighth of a turn of 0. */
const sinNearZero = (r: number) => {
  const q = r * r;
  return (
    r * (1 - (q / 6) * (1 - (q / 20) * (1 - (q / 42) * (1 - (q / 72) * (1 - (q / 110) * (1 - q / 156))))))
  );
};

/** The cosine of an angle within an eighth of a turn of 0. */
const cosNearZero = (r: number) => {
  const q = r * r;
  return 1 - (q / 2) * (1 - (q / 12) * (1 - (q / 30) * (1 - (q / 56) * (1 - (q / 90) * (1 - q / 132)))));
};

/** The sine of an angle in radians. */
export function sin(x: number): number {
  const k = Math.round(x / QUARTER_TURN);
  const r = x - k * QUARTER_TURN;
  const m = ((k % 4) + 4) % 4;
  return m === 0 ? sinNearZero(r) : m === 1 ? cosNearZero(r) : m === 2 ? -sinNearZero(r) : -cosNearZero(r);
}

/** The cosine of an angle in radians. */
export const cos = (x: number): number => sin(x + QUARTER_TURN);

/** The angle of the way (x, y), in radians. */
export function atan2(y: number, x: number): number {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (!ax && !ay) return 0;
  let z = Math.min(ax, ay) / Math.max(ax, ay);
  for (let i = 0; i < 3; i++) z = z / (1 + Math.sqrt(1 + z * z));
  const q = z * z;
  let a = 8 * z * (1 - q * (1 / 3 - q * (1 / 5 - q * (1 / 7 - q * (1 / 9 - q / 11)))));
  if (ay > ax) a = QUARTER_TURN - a;
  if (x < 0) a = Math.PI - a;
  return y < 0 ? -a : a;
}

/**
 * The angle of the way (x, y), to within half a degree and without a root: good enough for the way troops face, which is worked out for
 * everyone on the move.
 */
export function roughAngle(y: number, x: number) {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (!ax && !ay) return 0;
  const z = Math.min(ax, ay) / Math.max(ax, ay);
  let a = z * (QUARTER_TURN / 2 + 0.273 * (1 - z));
  if (ay > ax) a = QUARTER_TURN - a;
  if (x < 0) a = Math.PI - a;
  return y < 0 ? -a : a;
}
