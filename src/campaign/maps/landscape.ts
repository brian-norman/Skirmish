// The shapes of water and woods on a map drawn by hand.
import { cos, sin } from '../../sim.ts';
import type { Circle, Outline, Point } from '../../sim/types.ts';
import { lengthOf, FULL_CIRCLE } from '../geometry.ts';

/** A shore through these points, rounded off. */
export function smoothShore(P: Outline): Outline {
  const out: Outline = [];
  for (let i = 0; i < P.length - 1; i++) {
    const [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]];
    const n = Math.max(1, Math.round(lengthOf(c[0] - b[0], c[1] - b[1]) / 26));
    for (let k = 0; k < n; k++) {
      const u = k / n;
      out.push(
        [0, 1].map((j) =>
          Math.round(
            0.5 *
              (2 * b[j] +
                (c[j] - a[j]) * u +
                (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u +
                (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u),
          ),
        ) as Point, // one number for each of the two
      );
    }
  }
  return [...out, P[P.length - 1]];
}

/** The outline of a pond about (x, y): wider than it is high, and not quite even. */
export const pond = (x: number, y: number, r: number): Outline =>
  Array.from({ length: 24 }, (_, i) => [
    Math.round(x + cos((i * FULL_CIRCLE) / 24) * r * (1 + 0.05 * cos((i * FULL_CIRCLE) / 8))),
    Math.round(y - sin((i * FULL_CIRCLE) / 24) * r * 0.86),
  ]);

/** A forest of four circles, `r` being the biggest. */
export const grove = (x: number, y: number, r: number): Circle[] =>
  [
    [x, y, r],
    [x + r * 0.9, y + r * 0.35, r * 0.75],
    [x - r * 0.85, y + r * 0.45, r * 0.7],
    [x + r * 0.1, y - r * 0.85, r * 0.65],
  ].map((c) => c.map(Math.round) as Circle); // still three numbers
