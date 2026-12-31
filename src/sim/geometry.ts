// Lines, outlines and circles: how far apart they are, whether they cross, and what is inside. It knows nothing of the war.
import { lengthOf } from './exact-math.ts';
import type { Circle, Outline, Point, Segment } from './types.ts';

/** How far (px, py) is from the line between two ends. */
export function segDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  // Where on the line the nearest point is: 0 at the first end, 1 at the second.
  const share = lengthSquared
    ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lengthSquared))
    : 0;
  return lengthOf(px - x1 - dx * share, py - y1 - dy * share);
}

/** On which side of the line from (ax, ay) to (bx, by) the point (cx, cy) lies: above 0 on one, below 0 on the other, 0 on the line. */
export const sideOfLine = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
  (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);

/** Does the line from (ax, ay) to (bx, by) cross this one? Not when they only touch. */
export const cross = (ax: number, ay: number, bx: number, by: number, line: Segment): boolean =>
  sideOfLine(ax, ay, bx, by, line.x1, line.y1) * sideOfLine(ax, ay, bx, by, line.x2, line.y2) < 0 &&
  sideOfLine(line.x1, line.y1, line.x2, line.y2, ax, ay) *
    sideOfLine(line.x1, line.y1, line.x2, line.y2, bx, by) <
    0;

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
export const shortened = (line: Segment, by: number): Segment => {
  const length = lengthOf(line.x2 - line.x1, line.y2 - line.y1) || 1;
  const dx = ((line.x2 - line.x1) / length) * by;
  const dy = ((line.y2 - line.y1) / length) * by;
  return { x1: line.x1 + dx, y1: line.y1 + dy, x2: line.x2 - dx, y2: line.y2 - dy };
};

/** The point of a line that is nearest to (x, y). */
export function nearestPointOn(line: Segment, x: number, y: number): Point {
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const along = (x - line.x1) * dx + (y - line.y1) * dy;
  const share = Math.max(0, Math.min(1, along / (dx * dx + dy * dy || 1)));
  return [line.x1 + dx * share, line.y1 + dy * share];
}

/** Is (x, y) within this outline? It is if a line from there to the right crosses the outline an odd number of times. */
export const inside = (outline: Outline, x: number, y: number): boolean => {
  let isInside = false;
  for (let i = 0, before = outline.length - 1; i < outline.length; before = i++) {
    const a = outline[i];
    const b = outline[before];
    const passesHeight = a[1] > y !== b[1] > y;
    if (passesHeight && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) isInside = !isInside;
  }
  return isInside;
};

/** Is (x, y) in any of these circles, or within `pad` of one? */
export const inAnyCircle = (circles: Circle[], x: number, y: number, pad = 0) => {
  for (const circle of circles) {
    const dx = x - circle[0];
    const dy = y - circle[1];
    const reach = circle[2] + pad;
    if (dx * dx + dy * dy < reach * reach) return true;
  }
  return false;
};
