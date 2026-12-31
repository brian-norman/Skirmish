// The pieces that a land built of parts is put together from. A field says how far inside the land a spot is, below 0 in the sea.
// It is put together from round and long pieces of land (`landStrip`) with `joinFields`, and the sea is cut out of it with `cutField`.
// `mould` finds the shore: where the field is 0.
import { rnd } from '../chance.ts';
import { cos, lengthOf, sin } from '../exact-math.ts';
import { segDist } from '../geometry.ts';
import type { Field, Point, State } from '../types.ts';

/** How widely the corner between two pieces of land is rounded off, in map units, if nobody says otherwise. */
const USUAL_ROUNDING = 60;

/** How much sea an island leaves between itself and the edge of the map, in map units. */
const SEA_ROUND_ISLAND = 20;

/** The field at (x, y) of a round or long piece of land: `radius` round the line between two points, a circle when both are the same. */
export const landStrip = (
  x: number,
  y: number,
  [fromX, fromY]: Point,
  [toX, toY]: Point,
  radius: number,
): number => radius - segDist(x, y, fromX, fromY, toX, toY);

/** The field of two pieces of land together. It rounds off the corner where they meet. `rounding`: how widely, in map units. */
export const joinFields = (a: number, b: number, rounding = USUAL_ROUNDING): number => {
  const closeness = Math.max(0, rounding - Math.abs(a - b));
  return Math.max(a, b) + (closeness * closeness) / (4 * rounding);
};

/** What is left of land `a` where it is also in `b`, with the corner rounded off in the same way. */
export const cutField = (a: number, b: number, rounding = USUAL_ROUNDING): number =>
  -joinFields(-a, -b, rounding);

/** The number nearest to `value` from `least` to `most`. */
const clamp = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value));

/** The share of the way from one corner of a square to the next, but leaving and arriving gently, so that bumps have no edges. */
const easeInOut = (share: number) => share * (share * (3 - 2 * share));

/** Smooth chance, from -1 to 1, with bumps about `cell` across. Draws one number for each corner of its squares now, and none when it is asked. */
export function noiseField(s: State, cell: number): Field {
  const cols = Math.ceil(s.w / cell) + 2;
  const rows = Math.ceil(s.h / cell) + 2;
  const corners = Array.from({ length: cols * rows }, () => rnd(s) * 2 - 1);
  return (x, y) => {
    const i = clamp(Math.floor(x / cell), 0, cols - 2);
    const j = clamp(Math.floor(y / cell), 0, rows - 2);
    const across = easeInOut(clamp(x / cell - i, 0, 1));
    const down = easeInOut(clamp(y / cell - j, 0, 1));
    const top = corners[i * rows + j] * (1 - across) + corners[(i + 1) * rows + j] * across;
    const bottom = corners[i * rows + j + 1] * (1 - across) + corners[(i + 1) * rows + j + 1] * across;
    return top * (1 - down) + bottom * down;
  };
}

/** The place at `angle` from the middle of the map, `far` of the way to the edge. Asked for a map first, as many are wanted. */
export const pointTowards =
  (s: State) =>
  (angle: number, far: number): Point => [
    s.w / 2 + (cos(angle) * far * s.w) / 2,
    s.h / 2 + (sin(angle) * far * s.h) / 2,
  ];

/** The field at (x, y) of an island that nearly fills the map: round when `square` is 0, with fuller corners towards 1. */
export function islandField(s: State, x: number, y: number, square: number): number {
  // How far from the middle, where 1 is at the shore
  const across = (x - s.w / 2) / (s.w / 2 - SEA_ROUND_ISLAND);
  const down = (y - s.h / 2) / (s.h / 2 - SEA_ROUND_ISLAND);
  const round = lengthOf(across, down);
  const box = Math.sqrt(Math.sqrt(across * across * across * across + down * down * down * down));
  return ((1 - round + (round - box) * square) * s.h) / 2;
}
