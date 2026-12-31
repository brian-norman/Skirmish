// Which tiles of the ground are on the screen, and where each goes. Only sums.
import type { Point } from '../../sim/types.ts';
import type { Tiles } from '../types.ts';
import { TILE_SIZE } from './tile-size.ts';

/** What the screen shows of the ground in this frame. All in pixels of the canvas, but for the place in the middle. */
export interface GroundView {
  /** The place on the map in the middle of the screen. */
  x: number;
  y: number;
  /** Pixels to a map unit. */
  scale: number;
  width: number;
  height: number;
  /** Where the top left corner of the map goes, with the shaking of the ground. */
  mapLeft: number;
  mapTop: number;
}

/** The tiles from (left, top) up to, but without, (right, bottom). */
type TileRange = [left: number, top: number, right: number, bottom: number];

/** A part of the screen, in pixels of the canvas. */
export type ScreenBox = [x: number, y: number, width: number, height: number];

/** The most rows of tiles there can be. */
const ROWS = 4096;

/** The number of tile (i, j) in `Tiles`. `columnOf` and `rowOf` get i and j back from it. */
export const tileKey = (i: number, j: number) => i * ROWS + j;
export const columnOf = (key: number) => Math.round(key / ROWS);
export const rowOf = (key: number) => key - columnOf(key) * ROWS;

/** The tiles of a set that are on the screen, or up to `margin` pixels beyond it. */
export function tilesInView(view: GroundView, { k: tileScale }: Pick<Tiles, 'k'>, margin: number): TileRange {
  const stretch = view.scale / tileScale;
  const halfWidth = (view.width / 2 + margin) / stretch;
  const halfHeight = (view.height / 2 + margin) / stretch;
  const middleX = view.x * tileScale;
  const middleY = view.y * tileScale;
  return [
    Math.floor((middleX - halfWidth) / TILE_SIZE),
    Math.floor((middleY - halfHeight) / TILE_SIZE),
    Math.ceil((middleX + halfWidth) / TILE_SIZE),
    Math.ceil((middleY + halfHeight) / TILE_SIZE),
  ];
}

/** Every tile (i, j) of a range, column by column. */
export function tilesOf([left, top, right, bottom]: TileRange): Point[] {
  const tiles: Point[] = [];
  for (let i = left; i < right; i++) for (let j = top; j < bottom; j++) tiles.push([i, j]);
  return tiles;
}

/** Those tiles of a set on the screen, or up to `margin` pixels beyond it, that are still to be painted. */
export function missingTiles(
  view: GroundView,
  set: { k: number; tiles: ReadonlyMap<number, unknown> },
  margin: number,
): Point[] {
  const [left, top, right, bottom] = tilesInView(view, set, margin);
  const missing: Point[] = [];
  for (let i = left; i < right; i++) {
    for (let j = top; j < bottom; j++) if (!set.tiles.has(tileKey(i, j))) missing.push([i, j]);
  }
  return missing;
}

/** Puts the tiles nearest to the middle of the screen first. */
export function sortFromMiddle(tiles: Point[], view: GroundView, { k: tileScale }: Pick<Tiles, 'k'>) {
  const middleI = (view.x * tileScale) / TILE_SIZE - 0.5;
  const middleJ = (view.y * tileScale) / TILE_SIZE - 0.5;
  const awayFromMiddle = ([i, j]: Point) => (i - middleI) * (i - middleI) + (j - middleJ) * (j - middleJ);
  tiles.sort((a, b) => awayFromMiddle(a) - awayFromMiddle(b));
}

/** Where tile (i, j) goes on the screen: whole pixels, or a line would show between two of them. */
export function placeOfTile(
  view: GroundView,
  { k: tileScale }: Pick<Tiles, 'k'>,
  i: number,
  j: number,
): ScreenBox {
  const stretch = view.scale / tileScale;
  const left = stretch === 1 ? Math.round(view.mapLeft) : view.mapLeft;
  const top = stretch === 1 ? Math.round(view.mapTop) : view.mapTop;
  const x = Math.round(left + i * TILE_SIZE * stretch);
  const y = Math.round(top + j * TILE_SIZE * stretch);
  return [
    x,
    y,
    Math.round(left + (i + 1) * TILE_SIZE * stretch) - x,
    Math.round(top + (j + 1) * TILE_SIZE * stretch) - y,
  ];
}
