// Buildings changing hands.
import { cacheOf } from '../cache.ts';
import { emit } from '../events.ts';
import { cos, lengthOf, sin } from '../exact-math.ts';
import { ally, teamOf } from '../players.ts';
import { HOUR, NOBODY, RULES } from '../rules.ts';
import { addTroop } from '../things.ts';
import { fillTroopGrid, TROOP_SQUARE } from '../troop-grid.ts';
import type { State } from '../types.ts';
import { knockOut } from './knock-out.ts';

/**
 * Moves on the takeover of every building with rivals near it, by `dt` seconds. A building that is taken changes hands at once, with a prize when
 * its owner wore the crown, and whoever loses their last base is out.
 */
export function capture(s: State, dt: number) {
  let g = cacheOf(s).troops!; // filled before the troops moved, or after the last fight, and kept up with since
  for (const b of s.structs) {
    const R = RULES[b.k];
    const near = s.players.map(() => 0);
    const us = teamOf(s, b.o);
    const r = R.attackRadius;
    const { x: bx, y: by } = b;
    const far = r + g.reach;
    const i1 = Math.min(g.cols - 1, Math.floor((bx + far) / TROOP_SQUARE));
    const j0 = Math.max(0, Math.floor((by - far) / TROOP_SQUARE));
    const j1 = Math.min(g.rows - 1, Math.floor((by + far) / TROOP_SQUARE));
    const mine = us < 0 ? 0 : 1 << us;
    for (let i = Math.max(0, Math.floor((bx - far) / TROOP_SQUARE)); i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const k = i * g.rows + j;
        if (!(g.sides[k] & ~mine)) continue;
        for (let q = g.head[k]; q >= 0; q = g.next[q]) {
          const dx = g.x[q] - bx;
          const dy = g.y[q] - by;
          if (dx < r && dx > -r && dy < r && dy > -r) {
            const o = s.troops[q].o;
            if (s.players[o].team !== us && lengthOf(dx, dy) < r) near[o]++;
          }
        }
      }
    }
    // The clock only runs while the same colour has someone alive in the radius. A teammate who is there carries on; otherwise start over.
    if (b.capBy >= 0 && !near[b.capBy]) {
      b.capBy = near.findIndex((n, i) => n && ally(s, i, b.capBy));
      if (b.capBy < 0) b.cap = 0;
    }
    if (b.capBy < 0) {
      const m = Math.max(...near);
      if (m > 0) {
        b.capBy = near.indexOf(m);
        b.cap = 0;
      }
    }
    if (b.capBy < 0) continue;
    b.cap += (dt / (R.captureHours * HOUR)) * (s.final !== null ? RULES.final.capture : 1);
    if (b.cap < 1) continue;
    const was = b.o;
    const now = b.capBy;
    b.o = now;
    b.capBy = NOBODY;
    b.cap = 0;
    b.spawn = 0;
    s.players[now].taken++;
    const prize = was >= 0 && was === s.crown ? RULES.crown[b.k] : 0;
    for (let i = 0; i < prize; i++) {
      const a = i * 2.39996;
      const r = R.r + 12 + Math.sqrt(i) * 9;
      addTroop(
        s,
        now,
        Math.max(8, Math.min(s.w - 8, b.x + cos(a) * r)),
        Math.max(8, Math.min(s.h - 8, b.y + sin(a) * r)),
      );
    }
    if (prize) g = fillTroopGrid(s);
    emit(s, 'take', { id: b.id, x: b.x, y: b.y, o: now, was, b: b.k, prize });
    if (b.k === 'base' && was >= 0 && !s.structs.some((q) => q.k === 'base' && q.o === was)) {
      return knockOut(s, was, now, b);
    }
  }
}
