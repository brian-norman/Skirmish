// Troops by the square they stand in, to find quickly who is near.
import { cacheOf } from './cache.ts';
import { WOOD } from './ground/hills-and-woods.ts';
import { RULES } from './rules.ts';
import type { State, Troop, TroopGrid } from './types.ts';

/** The side of the squares in which troops are found, in map units. */
export const TROOP_SQUARE = 40;

/** The side of the smaller squares in which troops find who is in their way, in map units. */
export const CLOSE_SQUARE = 20;

/**
 * Sorts all troops into squares anew, and returns the grid.
 * Each square is a chain: head[k] is its first troop, as a place in s.troops, next[q] the one after q. x and y are where
 * they stand now, cell the square they stood in when it was filled, sides which teams a square holds, so most can be passed over.
 * Only squares in use are cleared, so a big empty map costs nothing. close, link: the same in squares half as wide, for `fillCloseSquares`.
 */
export function fillTroopGrid(s: State): TroopGrid {
  const c = cacheOf(s);
  const T = s.troops;
  const n = T.length;
  const cols = Math.floor(s.w / TROOP_SQUARE) + 1;
  const rows = Math.floor(s.h / TROOP_SQUARE) + 1;
  let g = c.troops;
  if (!g || g.cols !== cols || g.rows !== rows || g.x.length < n) {
    const room = Math.max(256, n * 2);
    const ints = (k: number) => new Int32Array(k);
    g = c.troops = {
      cols,
      rows,
      n: 0,
      reach: 0,
      head: ints(cols * rows).fill(-1),
      sides: ints(cols * rows),
      next: ints(room),
      cell: ints(room),
      x: new Float64Array(room),
      y: new Float64Array(room),
      closeRows: rows * 2,
      closeCols: cols * 2,
      close: ints(cols * rows * 4).fill(-1),
      link: ints(room),
      spot: ints(room),
      m: 0,
    };
  }
  const { head, sides, next, cell, x, y } = g;
  for (let q = 0; q < g.n; q++) {
    head[cell[q]] = -1;
    sides[cell[q]] = 0;
  }
  g.n = n;
  g.reach = 0;
  for (let q = n - 1; q >= 0; q--) {
    const t = T[q];
    const tx = (x[q] = t.x);
    const ty = (y[q] = t.y);
    const k = (cell[q] =
      Math.max(0, Math.min(cols - 1, Math.floor(tx / TROOP_SQUARE))) * rows +
      Math.max(0, Math.min(rows - 1, Math.floor(ty / TROOP_SQUARE))));
    next[q] = head[k];
    head[k] = q;
    sides[k] |= 1 << s.players[t.o].team;
  }
  return g;
}

/** Sorts the troops of a grid just filled into its smaller squares too. */
export function fillCloseSquares(g: TroopGrid) {
  const { x, y, close, link, spot, closeRows, closeCols, n } = g;
  for (let q = 0; q < g.m; q++) close[spot[q]] = -1;
  g.m = n;
  for (let q = 0; q < n; q++) {
    const k = (spot[q] =
      Math.max(0, Math.min(closeCols - 1, Math.floor(x[q] / CLOSE_SQUARE))) * closeRows +
      Math.max(0, Math.min(closeRows - 1, Math.floor(y[q] / CLOSE_SQUARE))));
    link[q] = close[k];
    close[k] = q;
  }
}

/**
 * The nearest rival within R of a troop that it can see, or null. A rival in a forest is only seen from close by.
 * The grid must have been filled since troops were last added or taken away.
 */
export function nearestRival(s: State, t: Troop, R: number) {
  const { head, next, sides, cols, rows, x, y } = cacheOf(s).troops!; // `step` fills it first
  const T = s.troops;
  const P = s.players;
  const mine = ~(1 << P[t.o].team);
  const tx = t.x;
  const ty = t.y;
  let best: Troop | null = null;
  let bd = R * R;
  const i1 = Math.min(cols - 1, Math.floor((tx + R) / TROOP_SQUARE));
  const j0 = Math.max(0, Math.floor((ty - R) / TROOP_SQUARE));
  const j1 = Math.min(rows - 1, Math.floor((ty + R) / TROOP_SQUARE));
  for (let i = Math.max(0, Math.floor((tx - R) / TROOP_SQUARE)); i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const k = i * rows + j;
      if (!(sides[k] & mine)) continue;
      for (let q = head[k]; q >= 0; q = next[q]) {
        const dx = x[q] - tx;
        const dy = y[q] - ty;
        const d = dx * dx + dy * dy;
        if (d >= bd) continue;
        const e = T[q];
        if (
          (1 << P[e.o].team) & mine &&
          !e.dead &&
          (e.land !== WOOD || d < RULES.wood.spot * RULES.wood.spot)
        ) {
          bd = d;
          best = e;
        }
      }
    }
  }
  return best;
}
