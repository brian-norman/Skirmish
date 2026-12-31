// The pieces that a land built of parts is put together from.
import { rnd } from '../chance.ts';
import { cos, lengthOf, sin } from '../exact-math.ts';
import { segDist } from '../geometry.ts';
import type { Field, Point, State } from '../types.ts';

// A field says how far inside the land a spot is, below 0 in the sea. It is put together from round and long pieces of land (`bar`, a circle when both
// ends are the same) with `join`, which rounds off the corner where two meet, and the sea is cut out of it with `cut`. mould() finds the shore: where the field is 0.
export const landStrip = (x: number, y: number, [ax, ay]: Point, [bx, by]: Point, r: number) =>
  r - segDist(x, y, ax, ay, bx, by);

export const joinFields = (a: number, b: number, k = 60) => {
  const h = Math.max(0, k - Math.abs(a - b));
  return Math.max(a, b) + (h * h) / (4 * k);
};
export const cutField = (a: number, b: number, k = 60) => -joinFields(-a, -b, k);

// Smooth chance, from -1 to 1, with bumps about `cell` across
export function noiseField(s: State, cell: number): Field {
  const n = Math.ceil(s.w / cell) + 2;
  const m = Math.ceil(s.h / cell) + 2;
  const v = Array.from({ length: n * m }, () => rnd(s) * 2 - 1);
  return (x, y) => {
    const i = Math.max(0, Math.min(n - 2, Math.floor(x / cell)));
    const j = Math.max(0, Math.min(m - 2, Math.floor(y / cell)));
    let u = Math.max(0, Math.min(1, x / cell - i));
    let w = Math.max(0, Math.min(1, y / cell - j));
    u *= u * (3 - 2 * u);
    w *= w * (3 - 2 * w);
    return (
      (v[i * m + j] * (1 - u) + v[(i + 1) * m + j] * u) * (1 - w) +
      (v[i * m + j + 1] * (1 - u) + v[(i + 1) * m + j + 1] * u) * w
    );
  };
}
export const pointTowards =
  (s: State) =>
  (a: number, far: number): Point => [s.w / 2 + (cos(a) * far * s.w) / 2, s.h / 2 + (sin(a) * far * s.h) / 2];

export function islandField(s: State, x: number, y: number, square: number) {
  const u = (x - s.w / 2) / (s.w / 2 - 20);
  const v = (y - s.h / 2) / (s.h / 2 - 20);
  const round = lengthOf(u, v);
  const box = Math.sqrt(Math.sqrt(u * u * u * u + v * v * v * v));
  return ((1 - round + (round - box) * square) * s.h) / 2;
}
