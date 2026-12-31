// The lands built of parts: the continents, the archipelago and the broken coast.
import { rnd } from '../chance.ts';
import { lengthOf, TAU } from '../exact-math.ts';
import type { Land, LandName, Point, State } from '../types.ts';
import { cutField, islandField, joinFields, landStrip, noiseField, pointTowards } from './fields.ts';

/** Each gives the field, and where the grey castles and posts go. posts: one for each gap between two bases, or the usual place. group: which region a seat belongs to. */
export const LANDS: Record<LandName, (s: State, a0: number) => Land> = {
  // Two to four of them, each with a castle at its heart, and a land bridge with a post on it between neighbours. Teams of the same size get one each.
  // They also meet in the middle, or there would be no place as far from everyone for the siege crate.
  continents(s, a0) {
    const n = s.players.length;
    const k = n < 4 ? n : n < 6 ? 2 : n < 7 ? (rnd(s) < 0.5 ? 2 : 3) : n < 8 ? 3 : rnd(s) < 0.5 ? 2 : 4;
    const first = (g: number) => Math.ceil((g * n) / k);
    const group = (i: number) => {
      let g = 0;
      while (g < k - 1 && i >= first(g + 1)) g++;
      return g;
    };
    const at = pointTowards(s);
    const mid: Point = [s.w / 2, s.h / 2];
    const A = noiseField(s, 230);
    const B = noiseField(s, 95);
    const wide = 92 + rnd(s) * 26;
    const open = Math.min(0.42, 1.5 / n);
    const land: [from: Point, to: Point, r: number][] = [[mid, mid, 150]];
    const sounds: Point[] = [];
    const posts: Point[] = [];
    const castles: number[] = []; // open: how fast a sound widens towards the ocean
    for (let g = 0; g < k; g++) {
      const gap = (first(g) + n - 1) % n;
      const a = a0 + ((gap + 0.5) * TAU) / n;
      const end = at(a, 1);
      const p = at(a, 0.53 + rnd(s) * 0.07);
      const dx = end[0] - mid[0];
      const dy = end[1] - mid[1];
      const l = lengthOf(dx, dy);
      const far = lengthOf(p[0] - mid[0], p[1] - mid[1]);
      const half = (wide + far * open + 80) / l;
      const u = -dy * half;
      const v = dx * half;
      sounds.push([dx / l, dy / l]);
      land.push([[p[0] - u, p[1] - v], [p[0] + u, p[1] + v], 86]);
      posts[gap] = p;
      const c = a0 + (((first(g) + first(g + 1) - 1) / 2) * TAU) / n;
      castles.push(c);
      land.push([mid, at(c, 0.3), 80]);
    }
    return {
      group,
      posts,
      castles,
      field(x, y) {
        const z = 46 * A(x, y) + 20 * B(x, y);
        const dx = x - mid[0];
        const dy = y - mid[1];
        let f = islandField(s, x, y, 0.55) - 24 + z;
        for (const [u, v] of sounds) {
          const l = dx * u + dy * v;
          f = cutField(f, (l > 0 ? Math.abs(dx * v - dy * u) - l * open : lengthOf(dx, dy)) - wide + z);
        }
        for (const [p, q, r] of land) f = joinFields(f, landStrip(x, y, p, q, r + z * 0.3), 80);
        return f;
      },
    };
  },
  // An island for everyone, a small one between each two neighbours with a post on it, and one in the middle with the castle, all joined by strips of land.
  isles(s, a0) {
    const n = s.players.length;
    const at = pointTowards(s);
    const mid: Point = [s.w / 2, s.h / 2];
    const A = noiseField(s, 150);
    const B = noiseField(s, 70);
    const B0 = s.structs.map((b): Point => [b.x, b.y]);
    const seats = Array.from({ length: n }, (_, i) => {
      const p = at(a0 + (i * TAU) / n, 0.7);
      return B0.reduce((a, b) =>
        lengthOf(b[0] - p[0], b[1] - p[1]) < lengthOf(a[0] - p[0], a[1] - p[1]) ? b : a,
      );
    });
    const land: [from: Point, to: Point, r: number][] = [[mid, mid, 170 + n * 8]];
    const posts: Point[] = [];
    for (let i = 0; i < n; i++) {
      const b = seats[i];
      const c = seats[(i + 1) % n];
      const p = (posts[i] = at(a0 + ((i + 0.5) * TAU) / n, 0.62 + rnd(s) * 0.12));
      const q: Point = [b[0] + (mid[0] - b[0]) * 0.18, b[1] + (mid[1] - b[1]) * 0.18];
      land.push([b, q, n < 6 ? 262 : 230], [p, p, 122], [b, p, 62], [p, c, 62], [b, mid, 66]);
    }
    return {
      posts,
      field(x, y) {
        let f = -1e9;
        const z = 20 * A(x, y) + 8 * B(x, y);
        for (const [p, q, r] of land) {
          f = joinFields(f, landStrip(x, y, p, q, r > 100 ? r + z : r + z * 0.4), 50);
        }
        return f;
      },
    };
  },
  // Inlets and lakes wherever chance puts them
  ragged(s) {
    const mid: Point = [s.w / 2, s.h / 2];
    const A = noiseField(s, 330);
    const B = noiseField(s, 150);
    const C = noiseField(s, 75);
    const low = 40 + rnd(s) * 40;
    return {
      field(x, y) {
        let f =
          Math.min(170, islandField(s, x, y, 0.55)) * 0.9 - low + 150 * A(x, y) + 75 * B(x, y) + 22 * C(x, y);
        for (const b of s.structs) f = joinFields(f, landStrip(x, y, [b.x, b.y], mid, 92));
        return f;
      },
    };
  },
};
