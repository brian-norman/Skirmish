// How some tempers build: the warlord, the warden and the engineer.
import * as Sim from '../sim.ts';
import { ally, cos, rnd, RULES, sin } from '../sim.ts';
import { lengthOf, nearestRivalBase, nearestTo, TAU } from './places.ts';
import type { Player, State, Struct } from '../sim/types.ts';
import type { Brain } from './types.ts';

// The warlord's barracks go up as close to the nearest rival base as is safe: not so close to a last rival, who has nobody else to watch
export function buildCamp(s: State, p: Player, L: Brain, mine: Struct[]) {
  const home = mine.find((b) => b.k === 'base') || mine[0];
  const goal = nearestRivalBase(s, p, home.x, home.y);
  if (!goal || !p.inv.barracks) return;
  const d = lengthOf(goal.x - home.x, goal.y - home.y);
  const at = Math.max(
    0.3,
    1 - (L.near! * (s.structs.filter((b) => b.k === 'base' && !ally(s, b.o, p.id)).length > 1 ? 1 : 1.5)) / d,
  );
  const x = home.x + (goal.x - home.x) * at;
  const y = home.y + (goal.y - home.y) * at;
  for (let i = 0; i < 12 && p.inv.barracks > 0; i++) {
    const a = rnd(s) * TAU;
    const r = 18 * i;
    Sim.place(s, p.id, 'barracks', x + cos(a) * r, y + sin(a) * r);
  }
}

// The warden puts a ring of walls round each outpost, those nearest a rival first
export function wallInOutposts(s: State, p: Player, L: Brain, mine: Struct[]) {
  const n = 10;
  const r = 58;
  if (p.inv.wall < 6) return;
  const open = mine.filter(
    (b) =>
      b.k !== 'base' &&
      s.walls.filter(
        (w) => w.o === p.id && Math.abs(lengthOf((w.x1 + w.x2) / 2 - b.x, (w.y1 + w.y2) / 2 - b.y) - r) < 14,
      ).length < 7,
  );
  let b: Struct | null = null;
  let d = 1e9;
  for (const c of open) {
    const f = nearestRivalBase(s, p, c.x, c.y);
    const q = f ? lengthOf(f.x - c.x, f.y - c.y) : 1e8;
    if (q < d) {
      d = q;
      b = c;
    }
  }
  if (!b) return;
  for (let i = 0; i < n; i++) {
    Sim.placeWall(s, p.id, {
      x1: b.x + cos((i * TAU) / n) * r,
      y1: b.y + sin((i * TAU) / n) * r,
      x2: b.x + cos(((i + 1) * TAU) / n) * r,
      y2: b.y + sin(((i + 1) * TAU) / n) * r,
    });
  }
}

// The engineer's castles go up between its foremost building without one and the nearest rival base
export function pushCastlesForward(s: State, p: Player, L: Brain, mine: Struct[]) {
  const forts = mine.filter((b) => b.k === 'castle');
  const bare = mine.filter((b) => !forts.some((c) => lengthOf(b.x - c.x, b.y - c.y) < RULES.castle.aura));
  if (!p.inv.castle) return;
  let b: Struct = null!; // set together with `goal`, which is looked at first
  let goal: Struct | null = null;
  let d = 1e9;
  for (const c of bare.length ? bare : mine) {
    const f = nearestRivalBase(s, p, c.x, c.y);
    const q = f ? lengthOf(f.x - c.x, f.y - c.y) : 1e9;
    if (q < d) {
      d = q;
      b = c;
      goal = f;
    }
  }
  if (!goal) return;
  const step = Math.min(b.k === 'base' ? 190 : 100, Math.max(60, d - 200)) / d;
  const x = b.x + (goal.x - b.x) * step;
  const y = b.y + (goal.y - b.y) * step;
  const top = nearestTo(
    s.hills.map(([x, y]) => ({ x, y })).filter((h) => lengthOf(h.x - b.x, h.y - b.y) < 230),
    x,
    y,
  );
  for (const [u, v, wide] of top
    ? [
        [top.x, top.y, 60],
        [x, y, 130],
      ]
    : [[x, y, 130]]) {
    for (let i = 0; i < 12 && p.inv.castle > 0; i++) {
      const a = rnd(s) * TAU;
      const r = (wide * i) / 12;
      if (Sim.place(s, p.id, 'castle', u + cos(a) * r, v + sin(a) * r)) return;
    }
  }
}
