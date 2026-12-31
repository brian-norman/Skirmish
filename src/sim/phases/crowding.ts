// Troops keeping out of each other's way.
import { cos, sin } from '../exact-math.ts';
import { CLOSE_SQUARE, TROOP_SQUARE } from '../troop-grid.ts';
import type { Troop, TroopGrid } from '../types.ts';

/** Within how many map units of each other troops push. */
const ARM_LENGTH = 12;

/** How many neighbours are counted at most. */
const MOST_NEIGHBOURS = 4096;

/** Whoever stands within arm's reach, as places in s.troops. Filled anew for every troop. */
const NEIGHBOURS = new Int32Array(MOST_NEIGHBOURS);

/** The answer of `jostle`: how hard the neighbours push to the right, and down. */
export const PUSH = new Float64Array(2);

/**
 * Which way the neighbours of the troop at place `me` push, into PUSH. False when there are none.
 * `jumped`: somebody has moved further than the small squares allow for, so look wider.
 */
export function jostle(grid: TroopGrid, me: number, troop: Troop, jumped: boolean) {
  const neighbours = findNeighbours(grid, me, jumped);
  if (!neighbours) return false;
  addUpPushes(grid, me, troop, neighbours);
  return true;
}

/**
 * Lists everyone within arm's reach of the troop at place `me` in NEIGHBOURS, and returns how many there are. The order of a sum decides its last
 * digit, and every browser and every older version must agree on it: by square, column by column, then as in s.troops.
 * `jumped` as in `jostle`.
 */
function findNeighbours(grid: TroopGrid, me: number, jumped: boolean) {
  const { x: placesX, y: placesY, cell } = grid;
  const first = jumped ? grid.head : grid.close;
  const next = jumped ? grid.next : grid.link;
  const rows = jumped ? grid.rows : grid.closeRows;
  const cols = jumped ? grid.cols : grid.closeCols;
  const size = jumped ? TROOP_SQUARE : CLOSE_SQUARE;
  const reach = jumped ? TROOP_SQUARE : grid.reach;
  const x = placesX[me];
  const y = placesY[me];
  const lastCol = Math.min(cols - 1, Math.floor((x + reach) / size));
  const firstRow = Math.max(0, Math.floor((y - reach) / size));
  const lastRow = Math.min(rows - 1, Math.floor((y + reach) / size));
  let found = 0;
  for (let i = Math.max(0, Math.floor((x - reach) / size)); i <= lastCol; i++) {
    for (let j = firstRow; j <= lastRow; j++) {
      for (let other = first[i * rows + j]; other >= 0; other = next[other]) {
        const dx = x - placesX[other];
        const dy = y - placesY[other];
        if (dx * dx + dy * dy >= ARM_LENGTH * ARM_LENGTH || other === me || found >= MOST_NEIGHBOURS) {
          continue;
        }
        // Those who come after it in the order move up, and it goes before them.
        let slot = found++;
        while (slot > 0 && (cell[NEIGHBOURS[slot - 1]] - cell[other] || NEIGHBOURS[slot - 1] - other) > 0) {
          NEIGHBOURS[slot] = NEIGHBOURS[slot - 1];
          slot--;
        }
        NEIGHBOURS[slot] = other;
      }
    }
  }
  return found;
}

/**
 * Adds up how the first `neighbours` of NEIGHBOURS push the troop at place `me`, into PUSH: each straight away from itself, the harder the nearer
 * it is. Two on the very same spot part in a direction that comes from the troop's id.
 */
function addUpPushes(grid: TroopGrid, me: number, troop: Troop, neighbours: number) {
  const { x: placesX, y: placesY } = grid;
  const x = placesX[me];
  const y = placesY[me];
  let pushX = 0;
  let pushY = 0;
  for (let i = 0; i < neighbours; i++) {
    const other = NEIGHBOURS[i];
    const dx = x - placesX[other];
    const dy = y - placesY[other];
    const squared = dx * dx + dy * dy;
    const distance = Math.sqrt(squared) || 0.1;
    const force = (ARM_LENGTH - distance) / ARM_LENGTH;
    pushX += (squared ? dx / distance : cos(troop.id)) * force;
    pushY += (squared ? dy / distance : sin(troop.id)) * force;
  }
  PUSH[0] = pushX;
  PUSH[1] = pushY;
}
