// Putting shores and rivers on a canvas as soft lines.
import type { Outline, Point } from '../../sim/types.ts';

/** Adds an outline to the path with its corners rounded off, for coasts and lakes. */
export function traceShore(g: CanvasRenderingContext2D, v: Outline) {
  const n = v.length;
  const m = (i: number): Point => [
    (v[i % n][0] + v[(i + 1) % n][0]) / 2,
    (v[i % n][1] + v[(i + 1) % n][1]) / 2,
  ];
  g.moveTo(...m(0));
  for (let i = 1; i <= n; i++) g.quadraticCurveTo(...v[i % n], ...m(i));
  g.closePath();
}

/** The same for a river, from one end to the other, or all the way round if it ends where it begins. */
export const traceRiver = (g: CanvasRenderingContext2D, v: Outline) => {
  if (v[0][0] === v[v.length - 1][0] && v[0][1] === v[v.length - 1][1]) return traceShore(g, v.slice(1));
  g.moveTo(...v[0]);
  for (let i = 1; i < v.length - 1; i++) {
    g.quadraticCurveTo(v[i][0], v[i][1], (v[i][0] + v[i + 1][0]) / 2, (v[i][1] + v[i + 1][1]) / 2);
  }
};
