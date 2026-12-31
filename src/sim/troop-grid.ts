// Troops by the square they stand in, to find quickly who is near.
import { cacheOf } from './cache.ts';
import { WOOD } from './ground/hills-and-woods.ts';
import { RULES } from './rules.ts';
import type { State, Troop, TroopGrid } from './types.ts';

/** The side of the squares in which troops are found, in map units. */
export const TROOP_SQUARE = 40;

/** The side of the smaller squares in which troops find who is in their way, in map units. */
export const CLOSE_SQUARE = 20;

/** A new grid has room for twice as many troops as there are, and for this many at least, so that it is seldom made again. */
const LEAST_ROOM = 256;

/** In which column or row of squares something is, `count` of them of side `size`. Whoever is off the map counts as in the last one before the edge. */
const squareAlong = (coordinate: number, size: number, count: number) =>
  Math.max(0, Math.min(count - 1, Math.floor(coordinate / size)));

/** An empty grid with room for this many troops. */
function emptyTroopGrid(cols: number, rows: number, room: number): TroopGrid {
  const integers = (length: number) => new Int32Array(length);
  return {
    cols,
    rows,
    n: 0,
    reach: 0,
    head: integers(cols * rows).fill(-1),
    sides: integers(cols * rows),
    next: integers(room),
    cell: integers(room),
    x: new Float64Array(room),
    y: new Float64Array(room),
    closeRows: rows * 2,
    closeCols: cols * 2,
    close: integers(cols * rows * 4).fill(-1),
    link: integers(room),
    spot: integers(room),
    m: 0,
  };
}

/** The grid of this state, still as it was last filled. A new one when there is none that fits the map and everyone on it. */
function roomyTroopGrid(s: State): TroopGrid {
  const cache = cacheOf(s);
  const count = s.troops.length;
  const cols = Math.floor(s.w / TROOP_SQUARE) + 1;
  const rows = Math.floor(s.h / TROOP_SQUARE) + 1;
  const grid = cache.troops;
  if (grid && grid.cols === cols && grid.rows === rows && grid.x.length >= count) return grid;
  cache.troops = emptyTroopGrid(cols, rows, Math.max(LEAST_ROOM, count * 2));
  return cache.troops;
}

/**
 * Sorts all troops into squares anew, and returns the grid.
 * Each square is a chain: head[square] is its first troop, as a place in s.troops, next[place] the one after that. x and y are where
 * they stand now, cell the square they stood in when it was filled, sides which teams a square holds, so most can be passed over.
 * Only squares in use are cleared, so a big empty map costs nothing. close, link: the same in squares half as wide, for `fillCloseSquares`.
 */
export function fillTroopGrid(s: State): TroopGrid {
  const grid = roomyTroopGrid(s);
  const { cols, rows, head, sides, next, cell, x, y } = grid;
  const troops = s.troops;
  const count = troops.length;
  for (let place = 0; place < grid.n; place++) {
    head[cell[place]] = -1;
    sides[cell[place]] = 0;
  }
  grid.n = count;
  grid.reach = 0;
  // From the last to the first, so that each chain has them in the order of the list.
  for (let place = count - 1; place >= 0; place--) {
    const troop = troops[place];
    const square = squareAlong(troop.x, TROOP_SQUARE, cols) * rows + squareAlong(troop.y, TROOP_SQUARE, rows);
    x[place] = troop.x;
    y[place] = troop.y;
    cell[place] = square;
    next[place] = head[square];
    head[square] = place;
    sides[square] |= 1 << s.players[troop.o].team;
  }
  return grid;
}

/** Sorts the troops of a grid just filled into its smaller squares too. */
export function fillCloseSquares(grid: TroopGrid) {
  const { x, y, close, link, spot, closeRows, closeCols, n: count } = grid;
  for (let place = 0; place < grid.m; place++) close[spot[place]] = -1;
  grid.m = count;
  for (let place = 0; place < count; place++) {
    const square =
      squareAlong(x[place], CLOSE_SQUARE, closeCols) * closeRows +
      squareAlong(y[place], CLOSE_SQUARE, closeRows);
    spot[place] = square;
    link[place] = close[square];
    close[square] = place;
  }
}

/**
 * The nearest rival within `range` of a troop that it can see, or null. A rival in a forest is only seen from close by.
 * The grid must have been filled since troops were last added or taken away.
 */
export function nearestRival(s: State, troop: Troop, range: number) {
  const { head, next, sides, cols, rows, x, y } = cacheOf(s).troops!; // `step` fills it first
  const troops = s.troops;
  const players = s.players;
  const rivalSides = ~(1 << players[troop.o].team); // one bit for each team but its own, as in `sides`
  const fromX = troop.x;
  const fromY = troop.y;
  let nearest: Troop | null = null;
  let nearestSquared = range * range;
  const lastCol = Math.min(cols - 1, Math.floor((fromX + range) / TROOP_SQUARE));
  const firstRow = Math.max(0, Math.floor((fromY - range) / TROOP_SQUARE));
  const lastRow = Math.min(rows - 1, Math.floor((fromY + range) / TROOP_SQUARE));
  for (let i = Math.max(0, Math.floor((fromX - range) / TROOP_SQUARE)); i <= lastCol; i++) {
    for (let j = firstRow; j <= lastRow; j++) {
      const square = i * rows + j;
      if (!(sides[square] & rivalSides)) continue;
      for (let place = head[square]; place >= 0; place = next[place]) {
        const dx = x[place] - fromX;
        const dy = y[place] - fromY;
        const distanceSquared = dx * dx + dy * dy;
        if (distanceSquared >= nearestSquared) continue;
        const other = troops[place];
        if (
          (1 << players[other.o].team) & rivalSides &&
          !other.dead &&
          (other.land !== WOOD || distanceSquared < RULES.wood.spot * RULES.wood.spot)
        ) {
          nearestSquared = distanceSquared;
          nearest = other;
        }
      }
    }
  }
  return nearest;
}
