// From a field to shores: traces where the land ends.
import { lengthOf } from '../exact-math.ts';
import { inside } from '../geometry.ts';
import { RULES } from '../rules.ts';
import type { Field, Outline, Point, State } from '../types.ts';
import { joinFields } from './fields.ts';

/**
 * Turns a field into the shores of a map. The biggest land there is becomes the coast, and the water inside it lakes. Every base gets room to walk
 * round its gate.
 */
export function mould(s: State, field: Field) {
  const q = 24;
  const n = Math.ceil(s.w / q) + 1;
  const m = Math.ceil(s.h / q) + 1;
  const R = RULES.gate.radius + 72;
  const f = new Float64Array(n * m);
  const bases = s.structs.filter((b) => b.k === 'base');
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      const x = i * q;
      const y = j * q;
      let v = field(x, y);
      for (const b of bases) v = joinFields(v, R - lengthOf(x - b.x, y - b.y), 40);
      f[i * m + j] = Math.min(v, Math.min(x, s.w - x, y, s.h - y) - 14) || 1e-6;
    }
  }
  // Walk round each square: where the land ends the shore comes in, and it goes out again where the land begins. An edge is its first corner, and which way it runs.
  const next = new Map<number, number>();
  const onEdge = (e: number): Point => {
    const c = e >> 1;
    const i = Math.floor(c / m);
    const j = c % m;
    const d = e % 2 ? 1 : m;
    const k = f[c] / (f[c] - f[c + d]);
    return e % 2 ? [i * q, (j + k) * q] : [(i + k) * q, j * q];
  };
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < m - 1; j++) {
      const c = i * m + j;
      const ring = [c, c + m, c + m + 1, c + 1];
      const edge = [c * 2, (c + m) * 2 + 1, (c + 1) * 2, c * 2 + 1];
      const land = ring.map((k) => f[k] > 0);
      for (let k = 0; k < 4; k++) {
        if (land[k] && !land[(k + 1) % 4]) {
          let o = (k + 1) % 4;
          while (land[o] || !land[(o + 1) % 4]) o = (o + 1) % 4;
          next.set(edge[k], edge[o]);
        }
      }
    }
  }
  const loops: Outline[] = [];
  for (const from of next.keys()) {
    const v: Outline = [];
    for (let e = from; next.has(e);) {
      v.push(onEdge(e));
      const to = next.get(e)!;
      next.delete(e);
      e = to;
    }
    if (v.length > 5) loops.push(v);
  }
  const area = (v: Outline) => {
    let a = 0;
    for (let i = 0, j = v.length - 1; i < v.length; j = i++) a += v[j][0] * v[i][1] - v[i][0] * v[j][1];
    return a / 2;
  };
  const smooth = (v: Outline): Outline => {
    for (let k = 0; k < 3; k++) {
      v = v.map((p, i): Point => {
        const a = v[(i + v.length - 1) % v.length];
        const b = v[(i + 1) % v.length];
        return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4];
      });
    }
    const out: Outline = [];
    for (const p of v) {
      if (!out.length || lengthOf(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) >= 34) {
        out.push(p);
      }
    }
    return out.map((p) => p.map(Math.round) as Point); // two numbers stay two
  };
  const all = loops.map((v): [Outline, number] => [v, Math.abs(area(v))]).sort((a, b) => b[1] - a[1]);
  if (!all.length) return;
  s.coast = smooth(all[0][0]);
  s.lakes = all
    .slice(1)
    .filter(
      ([v, a]) =>
        a > 14000 &&
        inside(all[0][0], ...v[0]) &&
        !all.slice(1).some(([o, b]) => b > a && inside(o, ...v[0])),
    )
    .map(([v]) => smooth(v)); // a puddle is not worth the way round it, and an island in a lake is out of reach
}
