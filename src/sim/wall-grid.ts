// Walls by the squares they reach into, to find quickly which are near.
import { cacheOf, NO_ITEMS } from './cache.ts';
import { RULES } from './rules.ts';
import type { State, Wall, WallGrid } from './types.ts';

/** The side of the squares in which walls are found, in map units. */
export const WALL_SQUARE = 60;

/** How far beyond its thickness a wall still counts as near, in map units. */
const REACH_BEYOND_THICKNESS = 8;

/** Which walls are near each square, and each wall by its id. Made again when the walls have changed. */
export function wallGridOf(s: State): WallGrid {
  const cache = cacheOf(s);
  if (cache.walls && cache.list === s.walls) return cache.walls; // a list swapped for another counts as changed
  cache.list = s.walls;
  const cols = Math.ceil(s.w / WALL_SQUARE);
  const rows = Math.ceil(s.h / WALL_SQUARE);
  const grid: WallGrid = { cols, rows, cells: Array(cols * rows).fill(NO_ITEMS), byId: new Map() };
  cache.walls = grid;
  for (const wall of s.walls) {
    grid.byId.set(wall.id, wall);
    addToSquares(grid, wall);
  }
  return grid;
}

/** Lists a wall in every square that is near it. */
function addToSquares({ cols, rows, cells }: WallGrid, wall: Wall) {
  const reach = RULES.wall.thick + REACH_BEYOND_THICKNESS;
  const firstCol = Math.max(0, Math.floor((Math.min(wall.x1, wall.x2) - reach) / WALL_SQUARE));
  const lastCol = Math.min(cols - 1, Math.floor((Math.max(wall.x1, wall.x2) + reach) / WALL_SQUARE));
  const firstRow = Math.max(0, Math.floor((Math.min(wall.y1, wall.y2) - reach) / WALL_SQUARE));
  const lastRow = Math.min(rows - 1, Math.floor((Math.max(wall.y1, wall.y2) + reach) / WALL_SQUARE));
  for (let i = firstCol; i <= lastCol; i++) {
    for (let j = firstRow; j <= lastRow; j++) {
      const square = i * rows + j;
      if (cells[square] === NO_ITEMS) cells[square] = [wall];
      else cells[square].push(wall);
    }
  }
}

/** The walls that may touch this place, and a few more. All of them for a place off the map. */
export function wallsNear(s: State, x: number, y: number) {
  const grid = wallGridOf(s);
  const i = Math.floor(x / WALL_SQUARE);
  const j = Math.floor(y / WALL_SQUARE);
  if (i < 0 || j < 0 || i >= grid.cols || j >= grid.rows) return s.walls;
  return grid.cells[i * grid.rows + j];
}
