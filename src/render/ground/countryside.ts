// The soft colours of the country round forests, ponds and hills.
import type { SeenWar } from '../../seen.ts';
import type { Circle } from '../../sim/types.ts';
import type { Halo, Palette, Countryside } from '../types.ts';

/** The last one that was worked out. */
let lastCountryside: Countryside | null = null;

/** Map units to a pixel of that small picture. */
const COUNTRYSIDE_CELL = 8;

/**
 * The country round about takes after what is in it: greener towards forests and ponds, drier towards hills, so that regions can be told apart from
 * far off. Soft and pale, so that the edges that matter stay the ones you see. Being so soft, it is worked out once, small, and stretched: gradients
 * in every tile are slow, and the browser's own are speckled, which shows when stretched.
 */
export function paintCountryside(g: CanvasRenderingContext2D, s: SeenWar, P: Palette) {
  const of = [P, s.woods, s.hills, s.lakes, s.woods.length, s.hills.length, s.lakes.length];
  if (!lastCountryside || of.some((v, i) => v !== lastCountryside!.of[i])) {
    const c = document.createElement('canvas');
    const w = (c.width = Math.ceil(s.w / COUNTRYSIDE_CELL));
    const h = (c.height = Math.ceil(s.h / COUNTRYSIDE_CELL));
    const q = c.getContext('2d', { alpha: false })!;
    const pic = q.createImageData(w, h);
    const moss = new Float32Array(w * h);
    const heath = new Float32Array(w * h);
    lastCountryside = { of, c };
    const ponds = s.lakes
      .map((l): Circle => {
        const xs = l.map((p) => p[0]);
        const ys = l.map((p) => p[1]);
        const a = Math.min(...xs);
        const b = Math.max(...xs);
        const c = Math.min(...ys);
        const d = Math.max(...ys);
        return [(a + b) / 2, (c + d) / 2, Math.max(b - a, d - c) / 2];
      })
      .filter((c) => c[2] < 130);
    for (const [x, y, r, on] of [
      ...s.woods.map(([x, y, r]): Halo => [x, y, r * 1.4 + 190, moss]),
      ...ponds.map(([x, y, r]): Halo => [x, y, r + 190, moss]),
      ...s.hills.map(([x, y, r]): Halo => [x, y, r + 180, heath]),
    ]) {
      for (
        let i = Math.max(0, Math.floor((x - r) / COUNTRYSIDE_CELL));
        i < Math.min(w, (x + r) / COUNTRYSIDE_CELL);
        i++
      ) {
        for (
          let j = Math.max(0, Math.floor((y - r) / COUNTRYSIDE_CELL));
          j < Math.min(h, (y + r) / COUNTRYSIDE_CELL);
          j++
        ) {
          const u = (i + 0.5) * COUNTRYSIDE_CELL - x;
          const v = (j + 0.5) * COUNTRYSIDE_CELL - y;
          const d = 1 - (u * u + v * v) / (r * r);
          if (d > 0) on[j * w + i] += 0.12 * d * d;
        }
      }
    }
    const rgb = [1, 3, 5].map((i) => parseInt(P.land.slice(i, i + 2), 16));
    const M = P.moss.split(',');
    const H = P.heath.split(',');
    for (let i = 0; i < w * h; i++) {
      const all = 1 + 1.4 * (moss[i] + heath[i]);
      const m = moss[i] / all;
      const n = heath[i] / all;
      for (let k = 0; k < 3; k++) {
        pic.data[i * 4 + k] = Math.round(rgb[k] * (1 - m - n) + +M[k] * m + +H[k] * n);
      }
      pic.data[i * 4 + 3] = 255;
    } // however much there is, never as strong as the thing itself
    q.putImageData(pic, 0, 0);
  }
  g.drawImage(
    lastCountryside!.c,
    0,
    0,
    lastCountryside!.c.width * COUNTRYSIDE_CELL,
    lastCountryside!.c.height * COUNTRYSIDE_CELL,
  );
}
