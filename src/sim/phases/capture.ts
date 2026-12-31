// Buildings changing hands.
import { cacheOf } from '../cache.ts';
import { emit } from '../events.ts';
import { cos, lengthOf, sin } from '../exact-math.ts';
import { ally, teamOf } from '../players.ts';
import { HOUR, NOBODY, RULES } from '../rules.ts';
import { addTroop } from '../things.ts';
import { fillTroopGrid, TROOP_SQUARE } from '../troop-grid.ts';
import type { PlayerId, State, Struct, TroopGrid } from '../types.ts';
import { knockOut } from './knock-out.ts';

/** Radians from one troop of a crowd to the next, seen from the middle: so they spread out as the seeds of a sunflower do. */
const SUNFLOWER_TURN = 2.39996;

/** How near the edge of the map a prize can stand, in map units. */
const EDGE = 8;

/**
 * Moves on the takeover of every building with rivals near it, by `dt` seconds. A building that is taken changes hands at once, with a prize when
 * its owner wore the crown, and whoever loses their last base is out. Emits `take`, and what `knockOut` does.
 */
export function capture(s: State, dt: number) {
  let grid = cacheOf(s).troops!; // filled before the troops moved, or after the last fight, and kept up with since
  for (const struct of s.structs) {
    chooseTaker(s, struct, countRivalsAt(s, struct, grid));
    if (struct.capBy < 0) continue;
    struct.cap += (dt / (RULES[struct.k].captureHours * HOUR)) * (s.final !== null ? RULES.final.capture : 1);
    if (struct.cap < 1) continue;

    const loser = struct.o;
    const taker = struct.capBy;
    const prize = loser >= 0 && loser === s.crown ? RULES.crown[struct.k] : 0;
    handOver(s, struct, taker);
    if (prize) {
      addPrize(s, struct, taker, prize);
      grid = fillTroopGrid(s);
    }
    emit(s, 'take', { id: struct.id, x: struct.x, y: struct.y, o: taker, was: loser, b: struct.k, prize });
    if (struct.k === 'base' && loser >= 0 && !hasBase(s, loser)) {
      knockOut(s, loser, taker, struct);
      return;
    }
  }
}

/** How many troops each player has near enough to a building to take it, leaving out its owner's team. */
function countRivalsAt(s: State, struct: Struct, grid: TroopGrid): number[] {
  const rivals = s.players.map(() => 0);
  const { x, y } = struct;
  const team = teamOf(s, struct.o);
  const ownBit = team < 0 ? 0 : 1 << team;
  const radius = RULES[struct.k].attackRadius;
  const reach = radius + grid.reach;
  const lastCol = Math.min(grid.cols - 1, Math.floor((x + reach) / TROOP_SQUARE));
  const firstRow = Math.max(0, Math.floor((y - reach) / TROOP_SQUARE));
  const lastRow = Math.min(grid.rows - 1, Math.floor((y + reach) / TROOP_SQUARE));
  for (let i = Math.max(0, Math.floor((x - reach) / TROOP_SQUARE)); i <= lastCol; i++) {
    for (let j = firstRow; j <= lastRow; j++) {
      const square = i * grid.rows + j;
      if (!(grid.sides[square] & ~ownBit)) continue;
      for (let place = grid.head[square]; place >= 0; place = grid.next[place]) {
        const dx = grid.x[place] - x;
        const dy = grid.y[place] - y;
        if (dx < radius && dx > -radius && dy < radius && dy > -radius) {
          const owner = s.troops[place].o;
          if (s.players[owner].team !== team && lengthOf(dx, dy) < radius) rivals[owner]++;
        }
      }
    }
  }
  return rivals;
}

/**
 * Settles who is taking a building, `NOBODY` when no rival is there. The clock only runs while the same colour has someone alive in the radius. A
 * teammate who is there carries on; otherwise whoever has most there starts over. `rivals`: how many each player has there.
 */
function chooseTaker(s: State, struct: Struct, rivals: number[]) {
  if (struct.capBy >= 0 && !rivals[struct.capBy]) {
    struct.capBy = rivals.findIndex((count, i) => count && ally(s, i, struct.capBy));
    if (struct.capBy < 0) struct.cap = 0;
  }
  if (struct.capBy >= 0) return;
  const most = Math.max(...rivals);
  if (most > 0) {
    struct.capBy = rivals.indexOf(most);
    struct.cap = 0;
  }
}

/** Gives a building to whoever has taken it. The troop in training there is lost. */
function handOver(s: State, struct: Struct, taker: PlayerId) {
  struct.o = taker;
  struct.capBy = NOBODY;
  struct.cap = 0;
  struct.spawn = 0;
  s.players[taker].taken++;
}

/** The troops that robbing whoever wears the crown brings, in a crowd round the building. */
function addPrize(s: State, struct: Struct, taker: PlayerId, count: number) {
  for (let i = 0; i < count; i++) {
    const angle = i * SUNFLOWER_TURN;
    const distance = RULES[struct.k].r + 12 + Math.sqrt(i) * 9;
    addTroop(
      s,
      taker,
      Math.max(EDGE, Math.min(s.w - EDGE, struct.x + cos(angle) * distance)),
      Math.max(EDGE, Math.min(s.h - EDGE, struct.y + sin(angle) * distance)),
    );
  }
}

/** Has this player a base left? */
const hasBase = (s: State, owner: PlayerId) =>
  s.structs.some((struct) => struct.k === 'base' && struct.o === owner);
