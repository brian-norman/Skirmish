// The shapes of water and woods on a map drawn by hand.
import { cos, sin } from '../../sim.ts';
import type { Circle, Outline, Point } from '../../sim/types.ts';
import { lengthOf, FULL_CIRCLE } from '../geometry.ts';

/** How long the straight pieces of a rounded shore are, about. */
const SHORE_PIECE = 26;

/** How many corners a pond has. */
const POND_CORNERS = 24;
/** How many of them there are to each of its three bulges, */
const CORNERS_PER_BULGE = 8;
/** and how far those stick out: a share of its radius. */
const BULGE = 0.05;
/** The height of a pond as a share of its width. */
const POND_HEIGHT = 0.86;

/** A shore through these points, rounded off. */
export function smoothShore(points: Outline): Outline {
  const shore: Outline = [];
  for (let i = 0; i < points.length - 1; i++) {
    const before = points[Math.max(0, i - 1)];
    const from = points[i];
    const to = points[i + 1];
    const after = points[Math.min(points.length - 1, i + 2)];
    const pieces = Math.max(1, Math.round(lengthOf(to[0] - from[0], to[1] - from[1]) / SHORE_PIECE));
    for (let piece = 0; piece < pieces; piece++) {
      const share = piece / pieces;
      shore.push([
        between(before[0], from[0], to[0], after[0], share),
        between(before[1], from[1], to[1], after[1], share),
      ]);
    }
  }
  return [...shore, points[points.length - 1]];
}

/**
 * One coordinate of a point `share` of the way between two others, on a smooth curve (a Catmull-Rom spline). Where the curve was `before` and goes
 * `after` decides how it bends.
 */
const between = (before: number, from: number, to: number, after: number, share: number): number =>
  Math.round(
    0.5 *
      (2 * from +
        (to - before) * share +
        (2 * before - 5 * from + 4 * to - after) * share * share +
        (3 * from - before - 3 * to + after) * share * share * share),
  );

/** The outline of a pond about (x, y): wider than it is high, and not quite even. */
export const pond = (x: number, y: number, radius: number): Outline =>
  Array.from({ length: POND_CORNERS }, (_, i): Point => {
    const angle = (i * FULL_CIRCLE) / POND_CORNERS;
    const bulge = 1 + BULGE * cos((i * FULL_CIRCLE) / CORNERS_PER_BULGE);
    return [Math.round(x + cos(angle) * radius * bulge), Math.round(y - sin(angle) * radius * POND_HEIGHT)];
  });

/** A forest of four circles, `radius` being that of the biggest. */
export const grove = (x: number, y: number, radius: number): Circle[] => [
  roundedCircle(x, y, radius),
  roundedCircle(x + radius * 0.9, y + radius * 0.35, radius * 0.75),
  roundedCircle(x - radius * 0.85, y + radius * 0.45, radius * 0.7),
  roundedCircle(x + radius * 0.1, y - radius * 0.85, radius * 0.65),
];

/** A circle in whole numbers. */
const roundedCircle = (x: number, y: number, radius: number): Circle => [
  Math.round(x),
  Math.round(y),
  Math.round(radius),
];
