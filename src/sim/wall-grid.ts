// Walls by the squares they reach into, to find quickly which are near.
import { cacheOf, NO_ITEMS } from './cache.ts';
import { RULES } from './rules.ts';
import type { State, WallGrid } from './types.ts';

/** The side of the squares in which walls are found, in map units. */
export const WALL_SQUARE = 60;

/** Which walls are near each square, and each wall by its id. Made again when the walls have changed. */
export function wallGridOf(s: State): WallGrid {
  const c = cacheOf(s);
  if (c.walls && c.list === s.walls) return c.walls; // a list swapped for another counts as changed
  c.list = s.walls;
  const cols = Math.ceil(s.w / WALL_SQUARE);
  const rows = Math.ceil(s.h / WALL_SQUARE);
  const g = (c.walls = { cols, rows, cells: Array(cols * rows).fill(NO_ITEMS), byId: new Map() });
  for (const w of s.walls) {
    g.byId.set(w.id, w);
    const p = RULES.wall.thick + 8;
    for (
      let i = Math.max(0, Math.floor((Math.min(w.x1, w.x2) - p) / WALL_SQUARE));
      i <= Math.min(cols - 1, Math.floor((Math.max(w.x1, w.x2) + p) / WALL_SQUARE));
      i++
    ) {
      for (
        let j = Math.max(0, Math.floor((Math.min(w.y1, w.y2) - p) / WALL_SQUARE));
        j <= Math.min(rows - 1, Math.floor((Math.max(w.y1, w.y2) + p) / WALL_SQUARE));
        j++
      ) {
        const k = i * rows + j;
        g.cells[k] === NO_ITEMS ? (g.cells[k] = [w]) : g.cells[k].push(w);
      }
    }
  }
  return g;
}

/** The walls that may touch this place, and a few more. All of them for a place off the map. */
export function wallsNear(s: State, x: number, y: number) {
  const g = wallGridOf(s);
  const i = Math.floor(x / WALL_SQUARE);
  const j = Math.floor(y / WALL_SQUARE);
  return i < 0 || j < 0 || i >= g.cols || j >= g.rows ? s.walls : g.cells[i * g.rows + j];
}
