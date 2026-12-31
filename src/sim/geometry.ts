// Lines, outlines and circles: how far apart they are, whether they cross, and what is inside. It knows nothing of the war.
import { lengthOf } from './exact-math.ts';
import type { Circle, Outline, Point, Segment } from './types.ts';

/** How far (px, py) is from the line between two ends. */
export function segDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l = dx * dx + dy * dy;
  const k = l ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l)) : 0;
  return lengthOf(px - x1 - dx * k, py - y1 - dy * k);
}

/** On which side of the line from (ax, ay) to (bx, by) the point (cx, cy) lies: above 0 on one, below 0 on the other, 0 on the line. */
export const sideOfLine = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
  (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);

/** Does the line from (a, b) to (c, d) cross this one? */
export const cross = (a: number, b: number, c: number, d: number, w: Segment): boolean =>
  sideOfLine(a, b, c, d, w.x1, w.y1) * sideOfLine(a, b, c, d, w.x2, w.y2) < 0 &&
  sideOfLine(w.x1, w.y1, w.x2, w.y2, a, b) * sideOfLine(w.x1, w.y1, w.x2, w.y2, c, d) < 0;

/** How far apart two lines are where they are nearest, 0 when they cross. */
export function segmentGap(a: Segment, b: Segment) {
  if (cross(a.x1, a.y1, a.x2, a.y2, b)) return 0;
  return Math.min(
    segDist(a.x1, a.y1, b.x1, b.y1, b.x2, b.y2),
    segDist(a.x2, a.y2, b.x1, b.y1, b.x2, b.y2),
    segDist(b.x1, b.y1, a.x1, a.y1, a.x2, a.y2),
    segDist(b.x2, b.y2, a.x1, a.y1, a.x2, a.y2),
  );
}

/** The same line with `by` taken off at each end. */
export const shortened = (w: Segment, by: number): Segment => {
  const l = lengthOf(w.x2 - w.x1, w.y2 - w.y1) || 1;
  const ux = ((w.x2 - w.x1) / l) * by;
  const uy = ((w.y2 - w.y1) / l) * by;
  return { x1: w.x1 + ux, y1: w.y1 + uy, x2: w.x2 - ux, y2: w.y2 - uy };
};

/** The point of a line that is nearest to (x, y). */
export function nearestPointOn(w: Segment, x: number, y: number): Point {
  const dx = w.x2 - w.x1;
  const dy = w.y2 - w.y1;
  const k = Math.max(0, Math.min(1, ((x - w.x1) * dx + (y - w.y1) * dy) / (dx * dx + dy * dy || 1)));
  return [w.x1 + dx * k, w.y1 + dy * k];
}

/** Is (x, y) within this outline? */
export const inside = (v: Outline, x: number, y: number): boolean => {
  let c = false;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const a = v[i];
    const b = v[j];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};

/** Is (x, y) in any of these circles, or within `pad` of one? */
export const inAnyCircle = (list: Circle[], x: number, y: number, pad = 0) => {
  for (const c of list) {
    const dx = x - c[0];
    const dy = y - c[1];
    const r = c[2] + pad;
    if (dx * dx + dy * dy < r * r) return true;
  }
  return false;
};
