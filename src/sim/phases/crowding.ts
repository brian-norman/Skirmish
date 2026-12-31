// Troops keeping out of each other's way.
import { cos, sin } from '../exact-math.ts';
import { CLOSE_SQUARE, TROOP_SQUARE } from '../troop-grid.ts';
import type { Troop, TroopGrid } from '../types.ts';

/** Whoever stands within arm's reach, as places in s.troops. Filled anew for every troop. */
const NEIGHBOURS = new Int32Array(4096);

/** The answer of `jostle`: how hard the neighbours push to the right, and down. */
export const PUSH = new Float64Array(2);

/**
 * Which way the neighbours of the troop at place `me` push, into PUSH. False when there are none. The order of a sum decides its last digit, and
 * every browser and every older version must agree on it: by square, column by column, then as in s.troops.
 * `jumped`: somebody has moved further than the small squares allow for, so look wider.
 */
export function jostle(g: TroopGrid, me: number, t: Troop, jumped: boolean) {
  const { x: X, y: Y, cell, reach } = g;
  const x = X[me];
  const y = Y[me];
  const first = jumped ? g.head : g.close;
  const next = jumped ? g.next : g.link;
  const size = jumped ? TROOP_SQUARE : CLOSE_SQUARE;
  const wide = jumped ? TROOP_SQUARE : reach;
  const rows = jumped ? g.rows : g.closeRows;
  const cols = jumped ? g.cols : g.closeCols;
  let m = 0;
  let sx = 0;
  let sy = 0;
  const i1 = Math.min(cols - 1, Math.floor((x + wide) / size));
  const j0 = Math.max(0, Math.floor((y - wide) / size));
  const j1 = Math.min(rows - 1, Math.floor((y + wide) / size));
  for (let i = Math.max(0, Math.floor((x - wide) / size)); i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      for (let q = first[i * rows + j]; q >= 0; q = next[q]) {
        const dx = x - X[q];
        const dy = y - Y[q];
        if (dx * dx + dy * dy >= 144 || q === me || m >= 4096) continue;
        let k = m++;
        while (k > 0 && (cell[NEIGHBOURS[k - 1]] - cell[q] || NEIGHBOURS[k - 1] - q) > 0) {
          NEIGHBOURS[k] = NEIGHBOURS[k - 1];
          k--;
        }
        NEIGHBOURS[k] = q;
      }
    }
  }
  if (!m) return false;
  for (let k = 0; k < m; k++) {
    const r = NEIGHBOURS[k];
    const dx = x - X[r];
    const dy = y - Y[r];
    const q = dx * dx + dy * dy;
    const d = Math.sqrt(q) || 0.1;
    const f = (12 - d) / 12;
    sx += (q ? dx / d : cos(t.id)) * f;
    sy += (q ? dy / d : sin(t.id)) * f;
  }
  PUSH[0] = sx;
  PUSH[1] = sy;
  return true;
}
