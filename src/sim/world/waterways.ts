// The river across a country or round its middle, and the bridges over it.
import { rnd } from '../chance.ts';
import { cos, lengthOf, sin, TAU } from '../exact-math.ts';
import { deep, shoreDist, shoresOf } from '../ground/deep-water.ts';
import { riverDist } from '../ground/river.ts';
import { RULES } from '../rules.ts';
import type { Point, State } from '../types.ts';

/** Lets a river run across the map, between bases and past the middle. None when it keeps coming too near to one. */
export function makeRiver(s: State, a0: number) {
  const n = s.players.length;
  const gapA = a0 + Math.PI / n;
  const gapB = a0 + ((Math.floor(n / 2) + 0.5) * TAU) / n;
  const bases = s.structs.filter((b) => b.k === 'base');
  for (let tries = 0; tries < 60; tries++) {
    const end = (a: number): Point => [s.w / 2 + cos(a) * s.w * 0.75, s.h / 2 + sin(a) * s.h * 0.8];
    const j = () => (rnd(s) - 0.5) * 300;
    const A = end(gapA);
    const B = end(gapB);
    const pts: Point[] = [
      A,
      [(A[0] * 2 + s.w / 2) / 3 + j(), (A[1] * 2 + s.h / 2) / 3 + j()],
      [s.w / 2 + j(), s.h / 2 + j()],
      [(B[0] * 2 + s.w / 2) / 3 + j(), (B[1] * 2 + s.h / 2) / 3 + j()],
      B,
    ];
    const out: Point[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
      for (let k = 0; k < 9; k++) {
        const u = k / 9;
        out.push(
          // one number for each of the two
          [0, 1].map((c) =>
            Math.round(
              0.5 *
                (2 * p[1][c] +
                  (p[2][c] - p[0][c]) * u +
                  (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * u * u +
                  (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * u * u * u),
            ),
          ) as Point,
        );
      }
    }
    out.push(B.map(Math.round) as Point); // two numbers stay two
    s.river = out;
    if (bases.every((b) => riverDist(s, b.x, b.y) > RULES.gate.radius + RULES.river.width / 2 + 25)) return;
  }
  s.river = [];
}

/** Lets a river run all the way round the middle of the map. */
export function makeMoat(s: State) {
  const N = 44;
  const p = rnd(s) * TAU;
  const q = rnd(s) * TAU;
  const out: Point[] = [];
  for (let i = 0; i <= N; i++) {
    const a = ((i % N) * TAU) / N;
    const r = 1 + 0.05 * (cos(2 * a + p) + cos(3 * a + q));
    out.push([Math.round(s.w / 2 + cos(a) * r * s.w * 0.175), Math.round(s.h / 2 + sin(a) * r * s.h * 0.21)]);
  }
  s.river = out;
}

/**
 * Puts bridges evenly along the part of the river that is on the map, clear of buildings. `ring`: round a moat, one facing every base instead,
 * the first at this angle.
 */
export function makeBridges(s: State, ring: number | null = null) {
  const v = s.river;
  const on: number[] = [];
  for (let i = 1; i < v.length - 1; i++) {
    if (
      v[i][0] > 70 &&
      v[i][1] > 70 &&
      v[i][0] < s.w - 70 &&
      v[i][1] < s.h - 70 &&
      !deep(s, ...v[i]) &&
      (!shoresOf(s).length || shoreDist(s, ...v[i]) > 85)
    ) {
      on.push(i);
    }
  }
  const n = s.players.length;
  const want = ring !== null ? n : n < 4 ? 2 : n < 6 ? 3 : 4;
  const shift = (rnd(s) - 0.5) * 0.12;
  for (let k = 0; k < want; k++) {
    const mid = (k + 0.5) / want + (k * 2 + 1 < want ? shift : k * 2 + 1 > want ? -shift : 0);
    const c = [s.w / 2 + cos(ring! + (k * TAU) / n) * s.w, s.h / 2 + sin(ring! + (k * TAU) / n) * s.h]; // only looked at with a ring
    const far = (i: number) =>
      ring !== null ? lengthOf(v[i][0] - c[0], v[i][1] - c[1]) : Math.abs(on.indexOf(i) / on.length - mid);
    const order = [...on].sort((a, b) => far(a) - far(b) || a - b);
    for (const i of order) {
      const [x, y] = v[i];
      const dx = v[i + 1][0] - v[i - 1][0];
      const dy = v[i + 1][1] - v[i - 1][1];
      const l = lengthOf(dx, dy) || 1;
      if (
        s.structs.some((b) => lengthOf(b.x - x, b.y - y) < (b.k === 'base' ? RULES.gate.radius + 70 : 100)) ||
        s.bridges.some((b) => lengthOf(b[0] - x, b[1] - y) < (ring !== null ? 170 : 260))
      ) {
        continue;
      }
      s.bridges.push([x, y, -dy / l, dx / l]);
      break;
    }
  }
}
