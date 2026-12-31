// Putting shores and rivers on a canvas as soft lines.
import type { SeenWar } from '../../seen.ts';
import type { Outline, Point } from '../../sim/types.ts';

/** How round the corners of a map without a coast are, in map units. */
const MAP_CORNER_RADIUS = 46;

/** Halfway from one corner of an outline to the next. Corners are counted on past the last one, from the first again. */
const middleOfSide = (outline: Outline, i: number): Point => {
  const [fromX, fromY] = outline[i % outline.length];
  const [toX, toY] = outline[(i + 1) % outline.length];
  return [(fromX + toX) / 2, (fromY + toY) / 2];
};

/** Adds an outline to the path with its corners rounded off, for coasts and lakes. */
export function traceShore(g: CanvasRenderingContext2D, outline: Outline) {
  const count = outline.length;
  g.moveTo(...middleOfSide(outline, 0));
  for (let i = 1; i <= count; i++) {
    g.quadraticCurveTo(...outline[i % count], ...middleOfSide(outline, i));
  }
  g.closePath();
}

/** Adds the edge of the land to the path: the coast or, on a map without one, the edge of the map. */
export function traceEdgeOfLand(g: CanvasRenderingContext2D, s: SeenWar) {
  if (s.coast.length) traceShore(g, s.coast);
  else g.roundRect(0, 0, s.w, s.h, MAP_CORNER_RADIUS);
}

/** The same for a river, from one end to the other, or all the way round if it ends where it begins. */
export const traceRiver = (g: CanvasRenderingContext2D, river: Outline) => {
  const start = river[0];
  const end = river[river.length - 1];
  if (start[0] === end[0] && start[1] === end[1]) {
    traceShore(g, river.slice(1));
    return;
  }
  g.moveTo(...start);
  for (let i = 1; i < river.length - 1; i++) {
    const [x, y] = river[i];
    const [nextX, nextY] = river[i + 1];
    g.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
  }
};
