// Painting what is on the water: strokes, and the shores where lakes meet.
import type { SeenWar } from '../../seen.ts';
import * as Sim from '../../sim.ts';
import { RULES } from '../../sim.ts';
import type { Point } from '../../sim/types.ts';
import { chanceAt } from '../maths.ts';
import type { Palette, LakeShores } from '../types.ts';

// Short strokes on the water: along the stream, and here and there where it is deep. They keep still.
export function paintRipples(
  g: CanvasRenderingContext2D,
  s: SeenWar,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  const wave = (x: number, y: number, a: number, b: number) => {
    g.moveTo(x - a * 2, y - b * 2);
    g.quadraticCurveTo(x - a + b, y - b - a, x, y);
    g.quadraticCurveTo(x + a - b, y + b + a, x + a * 2, y + b * 2);
  };
  g.beginPath();
  for (let i = 1, v = s.river; i < v.length - 1; i++) {
    const a = i > 1 ? [(v[i - 1][0] + v[i][0]) / 2, (v[i - 1][1] + v[i][1]) / 2] : v[0];
    const c = [(v[i][0] + v[i + 1][0]) / 2, (v[i][1] + v[i + 1][1]) / 2];
    const n = Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 30));
    for (let j = 0; j < n; j++) {
      const u = (j + 0.5) / n;
      const w = 1 - u;
      const dx = w * (v[i][0] - a[0]) + u * (c[0] - v[i][0]);
      const dy = w * (v[i][1] - a[1]) + u * (c[1] - v[i][1]);
      const l = Math.hypot(dx, dy) || 1;
      const off = (chanceAt(i, j) - 0.5) * RULES.river.width * 0.66;
      const len = 3 + 1.8 * chanceAt(j, i);
      const x = w * w * a[0] + 2 * w * u * v[i][0] + u * u * c[0] - (dy / l) * off;
      const y = w * w * a[1] + 2 * w * u * v[i][1] + u * u * c[1] + (dx / l) * off;
      if (x > x0 && x < x1 && y > y0 && y < y1 && chanceAt(j + 5, i) < 0.75 && !Sim.deep(s, x, y)) {
        wave(x, y, (dx / l) * len, (dy / l) * len);
      }
    }
  }
  if (s.coast.length || s.lakes.length) {
    for (let i = Math.floor(x0 / 74); i * 74 < x1; i++) {
      for (let j = Math.floor(y0 / 58); j * 58 < y1; j++) {
        const x = (i + 0.2 + 0.6 * chanceAt(i, j)) * 74;
        const y = (j + 0.2 + 0.6 * chanceAt(j, i + 7)) * 58;
        if (chanceAt(i + 3, j) < 0.6 && Sim.deep(s, x, y) && Sim.shoreDist(s, x, y) > 34) wave(x, y, 5.5, 0);
      }
    }
  }
  g.stroke();
}
// A piece of the ground on a canvas of its own: `k` pixels to a map unit, from the pixel (ox, oy) of the whole picture on. The land is a sheet with the water cut out of it, so its edge
// is exactly the shore of the rules, wherever river, lake and sea meet. Laid over the water it throws a shadow, and shows a bank to the south.
// Where two lakes overlap, the shore of the one lies in the other, and is no shore at all
let lastShores: LakeShores | null = null;
export function paintLakeSeams(g: CanvasRenderingContext2D, s: SeenWar, P: Palette) {
  if (s.lakes.length < 2) return;
  if (lastShores?.of !== s.lakes || lastShores.n !== s.lakes.length) {
    const seam = new Path2D();
    const rim = new Path2D();
    lastShores = { of: s.lakes, n: s.lakes.length, seam, rim };
    for (const l of s.lakes) {
      l.forEach(([x, y], i) => {
        const [u, v] = l[(i + 1) % l.length];
        const n = Math.ceil(Math.hypot(u - x, v - y) / 12);
        const at = (q: number): Point => [x + ((u - x) * q) / n, y + ((v - y) * q) / n];
        for (let j = 0; j < n; j++) {
          const to = s.lakes.some((o) => o !== l && Sim.inside(o, ...at(j + 0.5))) ? seam : rim;
          to.moveTo(...at(j));
          to.lineTo(...at(j + 1));
        }
      });
    }
  }
  g.lineCap = 'round';
  g.strokeStyle = P.water;
  g.lineWidth = 37;
  g.stroke(lastShores.seam);
  g.strokeStyle = P.shoal;
  g.lineWidth = 34;
  g.stroke(lastShores.rim); // the wash of the one had taken some of the other
}
