// Lengths and angles. Online, every player runs this same simulation, so it must give identical results in every browser.
// + - * / and sqrt are exact everywhere; the built-in sin, cos, atan2 and ** are not, so use these.

/** How long the way (x, y) is. */
export const lengthOf = (x: number, y: number) => Math.sqrt(x * x + y * y);

/** A full turn, in radians. */
export const TAU = Math.PI * 2;
/** Radians from one troop of a crowd to the next, seen from the middle: the golden angle, by which the seeds of a sunflower sit evenly. */
export const GOLDEN_ANGLE = 2.39996;

/** A quarter of a turn, in radians. */
const QUARTER_TURN = Math.PI / 2;

/** The sine of an angle within an eighth of a turn of 0. */
const sinNearZero = (angle: number) => {
  const square = angle * angle;
  return (
    angle *
    (1 -
      (square / 6) *
        (1 -
          (square / 20) *
            (1 - (square / 42) * (1 - (square / 72) * (1 - (square / 110) * (1 - square / 156))))))
  );
};

/** The cosine of an angle within an eighth of a turn of 0. */
const cosNearZero = (angle: number) => {
  const square = angle * angle;
  return (
    1 -
    (square / 2) *
      (1 -
        (square / 12) * (1 - (square / 30) * (1 - (square / 56) * (1 - (square / 90) * (1 - square / 132)))))
  );
};

/** The sine of an angle in radians: that of what is left after whole quarters of a turn, which is always near 0. */
export function sin(angle: number): number {
  const quarters = Math.round(angle / QUARTER_TURN);
  const rest = angle - quarters * QUARTER_TURN;
  const quarter = ((quarters % 4) + 4) % 4; // from 0 to 3, also for angles below 0
  if (quarter === 0) return sinNearZero(rest);
  if (quarter === 1) return cosNearZero(rest);
  if (quarter === 2) return -sinNearZero(rest);
  return -cosNearZero(rest);
}

/** The cosine of an angle in radians. */
export const cos = (angle: number): number => sin(angle + QUARTER_TURN);

/**
 * The angle of the way (x, y), when `slant` is the angle between it and the nearest axis, from 0 to an eighth of a turn. In radians, from minus
 * half a turn to half a turn.
 */
function angleFromSlant(slant: number, y: number, x: number) {
  let angle = slant;
  if (Math.abs(y) > Math.abs(x)) angle = QUARTER_TURN - angle;
  if (x < 0) angle = Math.PI - angle;
  return y < 0 ? -angle : angle;
}

/** The angle of the way (x, y), in radians. 0 for no way at all. */
export function atan2(y: number, x: number): number {
  const width = Math.abs(x);
  const height = Math.abs(y);
  if (!width && !height) return 0;
  // Each round turns the tangent of an angle into that of half the angle. After three, the angle is so small that a few terms are enough.
  let tangent = Math.min(width, height) / Math.max(width, height);
  for (let i = 0; i < 3; i++) tangent = tangent / (1 + Math.sqrt(1 + tangent * tangent));
  const square = tangent * tangent;
  const slant =
    8 *
    tangent *
    (1 - square * (1 / 3 - square * (1 / 5 - square * (1 / 7 - square * (1 / 9 - square / 11)))));
  return angleFromSlant(slant, y, x);
}

/**
 * The angle of the way (x, y), to within half a degree and without a root: good enough for the way troops face, which is worked out for
 * everyone on the move.
 */
export function roughAngle(y: number, x: number) {
  const width = Math.abs(x);
  const height = Math.abs(y);
  if (!width && !height) return 0;
  const tangent = Math.min(width, height) / Math.max(width, height);
  return angleFromSlant(tangent * (QUARTER_TURN / 2 + 0.273 * (1 - tangent)), y, x);
}
