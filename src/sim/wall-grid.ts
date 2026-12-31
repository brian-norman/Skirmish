// Walls by the squares they reach into, to find quickly which are near.
import { cache, NONE } from './cache.ts';
import { RULES } from './rules.ts';
import type { State, WallGrid } from './types.ts';

const WC = 60;

function wallGrid(s: State): WallGrid {
  const c = cache(s);
  if (c.walls && c.list === s.walls) return c.walls; // a list swapped for another counts as changed
  c.list = s.walls;
  const cols = Math.ceil(s.w / WC);
  const rows = Math.ceil(s.h / WC);
  const g = (c.walls = { cols, rows, cells: Array(cols * rows).fill(NONE), byId: new Map() });
  for (const w of s.walls) {
    g.byId.set(w.id, w);
    const p = RULES.wall.thick + 8;
    for (
      let i = Math.max(0, Math.floor((Math.min(w.x1, w.x2) - p) / WC));
      i <= Math.min(cols - 1, Math.floor((Math.max(w.x1, w.x2) + p) / WC));
      i++
    ) {
      for (
        let j = Math.max(0, Math.floor((Math.min(w.y1, w.y2) - p) / WC));
        j <= Math.min(rows - 1, Math.floor((Math.max(w.y1, w.y2) + p) / WC));
        j++
      ) {
        const k = i * rows + j;
        g.cells[k] === NONE ? (g.cells[k] = [w]) : g.cells[k].push(w);
      }
    }
  }
  return g;
}

function wallsNear(s: State, x: number, y: number) {
  const g = wallGrid(s);
  const i = Math.floor(x / WC);
  const j = Math.floor(y / WC);
  return i < 0 || j < 0 || i >= g.cols || j >= g.rows ? s.walls : g.cells[i * g.rows + j];
}

export { WC, wallGrid, wallsNear };
