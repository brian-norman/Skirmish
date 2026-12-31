// The pieces that a land built of parts is put together from. A field says how far inside the land a spot is, below 0 in the sea.
// It is put together from round and long pieces of land (`landStrip`) with `joinFields`, and the sea is cut out of it with `cutField`.
// `mould` finds the shore: where the field is 0.
import { rnd } from '../chance.ts';
import { cos, lengthOf, sin } from '../exact-math.ts';
import { segDist } from '../geometry.ts';
import type { Field, Point, State } from '../types.ts';

/** The field of a round or long piece of land: `r` round the line between two points, a circle when both are the same. */
export const landStrip = (x: number, y: number, [ax, ay]: Point, [bx, by]: Point, r: number) =>
  r - segDist(x, y, ax, ay, bx, by);

/** The field of two pieces of land together. It rounds off the corner where they meet. `k`: how widely, in map units. */
export const joinFields = (a: number, b: number, k = 60) => {
  const h = Math.max(0, k - Math.abs(a - b));
  return Math.max(a, b) + (h * h) / (4 * k);
};

/** What is left of land `a` where it is also in `b`, with the corner rounded off in the same way. */
export const cutField = (a: number, b: number, k = 60) => -joinFields(-a, -b, k);

/** Smooth chance, from -1 to 1, with bumps about `cell` across. */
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

/** The place at angle `a` from the middle of the map, `far` of the way to the edge. Asked for a map first, as many are wanted. */
export const pointTowards =
  (s: State) =>
  (a: number, far: number): Point => [s.w / 2 + (cos(a) * far * s.w) / 2, s.h / 2 + (sin(a) * far * s.h) / 2];

/** The field of an island that nearly fills the map: round when `square` is 0, with fuller corners towards 1. */
export function islandField(s: State, x: number, y: number, square: number) {
  const u = (x - s.w / 2) / (s.w / 2 - 20);
  const v = (y - s.h / 2) / (s.h / 2 - 20);
  const round = lengthOf(u, v);
  const box = Math.sqrt(Math.sqrt(u * u * u * u + v * v * v * v));
  return ((1 - round + (round - box) * square) * s.h) / 2;
}
