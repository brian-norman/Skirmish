// Putting up barracks, castles and walls.
import * as Sim from '../sim.ts';
import { ally, atan2, cos, rnd, RULES, sin } from '../sim.ts';
import { lengthOf, nearestCircle, nearestRivalBase, TAU } from './places.ts';
import type { Piece, Player, Point, State, Struct } from '../sim/types.ts';
import type { Brain, Place } from './types.ts';

export function buildFromTray(s: State, p: Player, L: Brain) {
  const mine = s.structs.filter((b) => b.o === p.id);
  if (!mine.length) return;
  if (L.lay) L.lay(s, p, L, mine);
  const kept = (L.saves || []).map((k): [Piece, number] => [k, p.inv[k]]);
  for (const [k] of kept) p.inv[k] = 0;
  buildAsUsual(s, p, L, mine);
  for (const [k, n] of kept) p.inv[k] = n;
}
function buildAsUsual(s: State, p: Player, L: Brain, mine: Struct[]) {
  if (L.fort) buildAroundCastles(s, p, mine);
  for (const k of ['barracks', 'castle'] as const) {
    // Without `posts` there is no limit: no number is as many as undefined
    if (k === 'castle' || !(mine.filter((b) => b.k === k).length >= L.posts!)) {
      for (let i = 0; i < 14 && p.inv[k] > 0; i++) {
        const c = mine[Math.floor(rnd(s) * mine.length)];
        const a = rnd(s) * TAU;
        const r = (c.k === 'base' ? 175 : 85) + rnd(s) * 110;
        const top = k === 'castle' && i < 5 && nearestCircle(s.hills, [c], 330); // a castle belongs on high ground
        if (top) Sim.place(s, p.id, k, top[0] + cos(a) * i * 12, top[1] + sin(a) * i * 12);
        else Sim.place(s, p.id, k, c.x + cos(a) * r, c.y + sin(a) * r);
      }
    }
  }
  // Walls: a short arc facing the closest rival, in front of something worth keeping.
  if (p.inv.wall >= 6) {
    const c = mine[Math.floor(rnd(s) * mine.length)];
    const foe = nearestRivalBase(s, p, c.x, c.y);
    if (!foe) return;
    const L = RULES.wall.length;
    const r = (c.k === 'base' ? RULES.gate.radius + 34 : 92) + rnd(s) * 30;
    const da = L / r;
    const mid = atan2(foe.y - c.y, foe.x - c.x);
    const n = 6;
    const a0 = mid - (da * n) / 2;
    for (let i = 0; i < n; i++) {
      const a = a0 + i * da;
      const b = a + da;
      Sim.placeWall(s, p.id, {
        x1: c.x + cos(a) * r,
        y1: c.y + sin(a) * r,
        x2: c.x + cos(b) * r,
        y2: c.y + sin(b) * r,
      });
    }
  }
}
// Build like someone who knows what an extra die is worth: barracks within reach of a castle, castles where they cover the most, and all of it away from rivals.
function buildAroundCastles(s: State, p: Player, mine: Struct[]) {
  const reach = RULES.castle.aura - 25;
  const theirs = s.structs.filter((b) => b.o >= 0 && !ally(s, b.o, p.id));
  const near = (a: Place, x: number, y: number) => lengthOf(a.x - x, a.y - y) < reach;
  for (const k of ['castle', 'barracks'] as const) {
    while (p.inv[k] > 0) {
      const forts = mine.filter((b) => b.k === 'castle');
      const bare = mine.filter((b) => b.k !== 'castle' && !forts.some((f) => near(f, b.x, b.y)));
      let best: Point | null = null;
      let score = -1;
      for (let i = 0; i < 40; i++) {
        const c = mine[Math.floor(rnd(s) * mine.length)];
        const a = rnd(s) * TAU;
        const r = (c.k === 'base' ? 165 : 60) + rnd(s) * 90;
        const x = c.x + cos(a) * r;
        const y = c.y + sin(a) * r;
        if (Sim.blockedAt(s, p.id, k, x, y)) continue;
        const far = Math.min(600, ...theirs.map((b) => lengthOf(b.x - x, b.y - y))) / 600;
        const q =
          k === 'castle'
            ? bare.filter((b) => near(b, x, y)).length + (Sim.height(s, x, y) > 0 ? 0.7 : 0) + far * 0.5
            : (forts.some((f) => near(f, x, y)) ? 1 : 0) + far;
        if (q > score) {
          score = q;
          best = [x, y];
        }
      }
      const b = best && Sim.place(s, p.id, k, best[0], best[1]);
      if (!b) break;
      mine.push(b);
    }
  }
}
