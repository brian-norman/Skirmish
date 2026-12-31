// Where everything stands on the hills and in the forests: terraces, cracks, grass and trees. Only sums, worked out once for a map.
import { RULES } from '../../sim.ts';
import type { Circle, Point } from '../../sim/types.ts';
import { chanceAt } from '../maths.ts';
import type { Relief, Terrace, Trees } from '../types.ts';

/** The hills that were last worked out. */
let lastRelief: Relief | null = null;

/**
 * What is drawn of these hills. They are overlapping circles drawn as one shape: a stack of terraces seen a little from the south, one for each ring.
 * The edge of a flat top is exactly where the rules put the ring; the rock face below it is only drawn. Where everything stands is worked out once,
 * and each piece of ground draws what lies in it.
 */
export function reliefOf(hills: Circle[]): Relief {
  if (lastRelief?.of === hills && lastRelief.n === hills.length) return lastRelief;
  const K = RULES.hill.rings;
  const deep = (r: number) => Math.max(6, Math.min(13, r * 0.1));
  const steps: Relief['steps'] = K.map((k) => ({
    rings: hills.map(([x, y, r]): Terrace => [x, y, r * k, deep(r)]),
    cracks: [],
  }));
  for (const { rings, cracks } of steps) {
    for (const [x, y, R, h] of rings) {
      for (let u = -R + 5, i = 0; u < R - 3; u += 7 + 8 * chanceAt(x + i, y + R), i++) {
        cracks.push([
          x + u,
          y + Math.sqrt(R * R - u * u),
          (chanceAt(i, x) - 0.5) * 3,
          h * (0.4 + 0.6 * chanceAt(y, i)),
        ]);
      }
    }
  }
  // Grass, clear of every edge and rock face
  const tufts: Point[] = [];
  const free = (u: number, v: number, d: number) =>
    hills.every(([x, y, r]) =>
      K.every((k) => {
        const h = deep(r);
        const q = (Math.max(-1, Math.min(1, (v - y) / h)) * h) / 2;
        return Math.abs(Math.hypot(u - x, v - y) - r * k - Math.max(0, q)) > d;
      }),
    );
  for (const [x, y, r] of hills) {
    for (let i = 0, d: number; (d = 15 * Math.sqrt(i + 0.5)) < r - 8; i++) {
      const a = i * 2.4 + x;
      const u = x + Math.cos(a) * d;
      const v = y + Math.sin(a) * d;
      if (chanceAt(u, v) < 0.62 && free(u, v, 7) && !tufts.some((q) => Math.hypot(q[0] - u, q[1] - v) < 17)) {
        tufts.push([u, v]);
      }
    }
  }
  return (lastRelief = { of: hills, n: hills.length, steps, tufts });
}

/** The trees that were last worked out. */
let lastTrees: Trees | null = null;

/** A fir, as outlines round its foot. */
export const FIR_PARTS: Record<'shade' | 'trunk' | 'lit' | 'dim', Point[]> = {
  shade: [
    [-5, 1],
    [6, 1],
    [14, 6],
    [3, 4],
  ],
  trunk: [
    [-1.5, -3],
    [1.5, -3],
    [1.5, 2.5],
    [-1.5, 2.5],
  ],
  lit: [
    [0, -17],
    [0, -1],
    [-6.5, -1],
    [-2.6, -7.5],
    [-5, -7.5],
  ],
  dim: [
    [0, -17],
    [5, -7.5],
    [2.6, -7.5],
    [6.5, -1],
    [0, -1],
  ],
};

/**
 * The trees of these forests. A forest lies flat, or it would pass for a hill: its height is in the firs, lit and shaded from the same side. Its edge
 * is where the rules put it.
 */
export function treesOf(woods: Circle[]): Trees {
  if (lastTrees?.of === woods && lastTrees.n === woods.length) return lastTrees;
  const all: Trees['all'] = [];
  const inside = (u: number, v: number, d: number) =>
    woods.some(([x, y, r]) => Math.hypot(u - x, v - y) < r - d);
  for (const [x, y, r] of woods) {
    for (let i = 0, d: number; (d = 9.5 * Math.sqrt(i + 0.3)) < r; i++) {
      const a = i * 2.4 + x;
      const u = x + Math.cos(a) * d;
      const v = y + Math.sin(a) * d;
      const k = 0.8 + 0.45 * chanceAt(u, v);
      if (
        inside(u, v, 5) &&
        inside(u, v - 17 * k, 1) &&
        !all.some((q) => Math.hypot(q[0] - u, (q[1] - v) * 0.85) < 14.5)
      ) {
        all.push([u, v, k]);
      }
    }
  }
  return (lastTrees = { of: woods, n: woods.length, all });
}
