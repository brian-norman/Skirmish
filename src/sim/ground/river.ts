// The river, which is shallow: how far it is, where one has to wade, and how often a walk crosses it.
import { cacheOf } from '../cache.ts';
import { segDist, sideOfLine } from '../geometry.ts';
import { RULES } from '../rules.ts';
import type { RiverGrid, State } from '../types.ts';

/** The side of the squares that remember where the river is, in map units. */
export const RIVER_SQUARE = 16;

/** No place in a square is further than this from the middle of the square, in map units. */
const MIDDLE_TO_CORNER = RIVER_SQUARE * 0.75;

/** How far the river is when there is none. */
const NO_RIVER = 1e9;

// What `RiverGrid.cells` says about a square. 0 is one that nobody has looked at yet.
const DRY = 1;
const WET = 2;
/** The bank runs through it, or close by, so each place in it needs a close look. */
const BOTH = 3;

/** How far it is to the middle of the river, 1e9 without one. */
export function riverDist(s: State, x: number, y: number): number {
  let nearest = NO_RIVER;
  for (let i = 1; i < s.river.length; i++) {
    const from = s.river[i - 1];
    const to = s.river[i];
    nearest = Math.min(nearest, segDist(x, y, from[0], from[1], to[0], to[1]));
  }
  return nearest;
}

/** Is this on a bridge? */
export function onBridge(s: State, x: number, y: number): boolean {
  const { half, wide } = RULES.bridge;
  for (const [bridgeX, bridgeY, ux, uy] of s.bridges) {
    const dx = x - bridgeX;
    const dy = y - bridgeY;
    const along = Math.abs(dx * ux + dy * uy);
    const aside = Math.abs(dy * ux - dx * uy);
    if (along <= half && aside <= wide) return true;
  }
  return false;
}

/** Whether a square is all river, all dry or both is worked out once, outside the state, like `deep`. A new river must be a new list. */
export function riverGridOf(s: State): RiverGrid {
  const cache = cacheOf(s);
  const half = RULES.river.width / 2;
  const grid = cache.wet;
  if (grid && grid.river === s.river && grid.half === half) return grid;
  const cols = Math.ceil(s.w / RIVER_SQUARE);
  const rows = Math.ceil(s.h / RIVER_SQUARE);
  cache.wet = { river: s.river, half, cols, rows, cells: new Uint8Array(cols * rows) };
  return cache.wet;
}

/** What there is in square (i, j) when the river is `half` wide on either side of its middle: `DRY`, `WET` or `BOTH`. */
function lookAtSquare(s: State, i: number, j: number, half: number) {
  const distance = riverDist(s, (i + 0.5) * RIVER_SQUARE, (j + 0.5) * RIVER_SQUARE);
  if (distance < half - MIDDLE_TO_CORNER) return WET;
  return distance > half + MIDDLE_TO_CORNER ? DRY : BOTH;
}

/** Is this between the banks of the river, bridge or not? There must be a river. */
function inRiver(s: State, x: number, y: number) {
  const grid = riverGridOf(s);
  const half = grid.half;
  const i = Math.floor(x / RIVER_SQUARE);
  const j = Math.floor(y / RIVER_SQUARE);
  if (i < 0 || j < 0 || i >= grid.cols || j >= grid.rows) return riverDist(s, x, y) < half;
  const square = i * grid.rows + j;
  let content = grid.cells[square];
  if (!content) {
    content = lookAtSquare(s, i, j, half);
    grid.cells[square] = content;
  }
  return content === BOTH ? riverDist(s, x, y) < half : content === WET;
}

/** Does whoever stands here have to wade? */
export const inWater = (s: State, x: number, y: number): boolean =>
  s.river.length > 0 && inRiver(s, x, y) && !onBridge(s, x, y);

/** How often a straight walk crosses the river. */
export function riverCrossings(s: State, x1: number, y1: number, x2: number, y2: number) {
  let crossings = 0;
  const river = s.river;
  for (let i = 1; i < river.length; i++) {
    const from = river[i - 1];
    const to = river[i];
    if (
      sideOfLine(x1, y1, x2, y2, from[0], from[1]) > 0 !== sideOfLine(x1, y1, x2, y2, to[0], to[1]) > 0 &&
      sideOfLine(from[0], from[1], to[0], to[1], x1, y1) > 0 !==
        sideOfLine(from[0], from[1], to[0], to[1], x2, y2) > 0
    ) {
      crossings++;
    }
  }
  return crossings;
}
