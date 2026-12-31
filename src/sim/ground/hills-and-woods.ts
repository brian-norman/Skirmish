// Forests and hills: where they are, how high and how steep a place is, and whom a forest hides.
import { cacheOf, GROUND_SQUARE } from '../cache.ts';
import { lengthOf } from '../exact-math.ts';
import { inAnyCircle } from '../geometry.ts';
import { ally } from '../players.ts';
import { RULES } from '../rules.ts';
import type { Circle, GroundGrid, PlayerId, State, Troop } from '../types.ts';

/** What a troop stands on when it is in a forest, in `Troop.land`. */
export const WOOD = 1;

/** How many steps up a hill a place is, 0 on the flat. `hills`: the only ones that can matter, if that is known. */
export const height = (s: State, x: number, y: number, hills = s.hills): number => {
  let n = 0;
  const K = RULES.hill.rings;
  for (const c of hills) {
    const dx = x - c[0];
    const dy = y - c[1];
    const d = dx * dx + dy * dy;
    for (let i = K.length - 1; i >= n; i--) if (d < c[2] * K[i] * c[2] * K[i]) n = i + 1;
  }
  return n;
};

/**
 * Which squares a forest (1) or a hill (2) reaches into, so that troops on plain ground need not ask every circle. Made again when there are other
 * forests or hills: new ones must be a new list, or added to it.
 */
export function groundGridOf(s: State): GroundGrid {
  const c = cacheOf(s);
  let g = c.ground;
  if (
    !g ||
    g.woods !== s.woods ||
    g.hills !== s.hills ||
    g.nw !== s.woods.length ||
    g.nh !== s.hills.length
  ) {
    g = c.ground = {
      woods: s.woods,
      hills: s.hills,
      nw: s.woods.length,
      nh: s.hills.length,
      cols: Math.ceil(s.w / GROUND_SQUARE),
      rows: Math.ceil(s.h / GROUND_SQUARE),
      cells: null!, // made just below, as it needs the size
      inWoods: [],
      onHills: [],
    };
    g.cells = new Uint8Array(g.cols * g.rows);
    const most = Math.max(...RULES.hill.rings);
    for (let i = 0; i < g.cols; i++) {
      for (let j = 0; j < g.rows; j++) {
        g.cells[i * g.rows + j] =
          (inAnyCircle(s.woods, (i + 0.5) * GROUND_SQUARE, (j + 0.5) * GROUND_SQUARE, GROUND_SQUARE)
            ? 1
            : 0) +
          (s.hills.some(
            (h) =>
              lengthOf(h[0] - (i + 0.5) * GROUND_SQUARE, h[1] - (j + 0.5) * GROUND_SQUARE) <
              h[2] * most + GROUND_SQUARE,
          )
            ? 2
            : 0);
      }
    }
  }
  return g;
}

/** How steeply a step in the direction (ux, uy) climbs: 1 straight up a hill, -1 straight down, 0 along it, on the flat or on the level top. */
export function steepness(s: State, x: number, y: number, ux: number, uy: number, hills = s.hills) {
  const top = 1 - RULES.hill.rings[RULES.hill.rings.length - 1];
  let best = 0;
  let m: Circle | null = null;
  let md = 0; // where circles overlap, the one that stands highest here
  for (const c of hills) {
    const dx = c[0] - x;
    const dy = c[1] - y;
    const d = lengthOf(dx, dy);
    const h = 1 - d / c[2];
    if (h > best) {
      best = h;
      m = c;
      md = d;
    }
  }
  return m && best < top ? ((m[0] - x) * ux + (m[1] - y) * uy) / md : 0;
}

/** Can this player not see that troop? Only forests hide anyone. */
export function hidden(s: State, t: Troop, pid: PlayerId): boolean {
  if (t.land !== WOOD || ally(s, t.o, pid)) return false;
  const R = RULES.wood.spot; // teammates share what they see
  for (const u of s.troops) {
    if (ally(s, u.o, pid)) {
      const dx = u.x - t.x;
      const dy = u.y - t.y;
      if (dx * dx + dy * dy < R * R) return false;
    }
  }
  return !s.structs.some(
    (b) => ally(s, b.o, pid) && lengthOf(b.x - t.x, b.y - t.y) < RULES[b.k].attackRadius + 40,
  );
}
