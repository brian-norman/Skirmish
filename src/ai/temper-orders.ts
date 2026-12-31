// Orders that only some tempers give: the squads of the raider, the camp of the warlord and the ambushes of the prowler.
import * as Sim from '../sim.ts';
import { ally, RULES } from '../sim.ts';
import { setOut } from './attacks.ts';
import { lengthOf, nearestRivalBase, nearestTo } from './places.ts';
import type { Player, Point, State, Struct, Troop } from '../sim/types.ts';
import type { Brain, Knowledge } from './types.ts';

// The raider sends a squad to every rival outpost hardly anyone is watching, the nearest first, as many at a time as `raids` says
export function raidOutposts(s: State, p: Player, L: Brain, k: Knowledge) {
  if (s.t < L.firstRaid * RULES.daySeconds) return;
  const far = (b: Struct) => {
    const m = nearestTo(k.mine, b.x, b.y)!; // whoever is in the war has a base
    return lengthOf(m.x - b.x, m.y - b.y);
  };
  const soft = k.others
    .filter((b) => b.o >= 0 && b.k !== 'base')
    .map((b) => ({ b, n: k.foes(b.x, b.y, 170), d: far(b) }))
    .filter((q) => q.n <= 6 && q.d < 1000)
    .sort((a, b) => a.d - b.d);
  let out = (p.plans || []).length;
  for (const { b, n } of soft) {
    if (out++ >= L.raids!) return; // asked only of those who have it
    const squad = Math.ceil(n * 1.3) + 4;
    if (k.free.length < squad) return;
    if (!s.troops.some((t) => t.o === p.id && t.moving && lengthOf(t.tx - b.x, t.ty - b.y) < 60)) {
      setOut(s, p, L, b, k.closest(b.x, b.y, squad));
    }
  }
}

// The warlord keeps half its army at the camp, and storms the base next to it with everyone once it has twice what that takes. Against a last rival waiting only helps the other
export function gatherAtCamp(s: State, p: Player, L: Brain, k: Knowledge) {
  if (s.structs.filter((b) => b.k === 'base' && !ally(s, b.o, p.id)).length < 2) return;
  const home = k.mine.find((b) => b.k === 'base') || k.mine[0];
  const goal = nearestRivalBase(s, p, home.x, home.y);
  const at =
    goal &&
    nearestTo(
      k.mine.filter((b) => b.k !== 'base'),
      goal.x,
      goal.y,
    );
  if (!at || lengthOf(at.x - goal.x, at.y - goal.y) > 560) return;
  const n = k.free.length;
  const away = (t: Troop) => lengthOf(t.x - at.x, t.y - at.y) > 130;
  if (n >= k.need(goal) * 2) {
    setOut(s, p, L, goal, k.closest(goal.x, goal.y, n));
    return;
  }
  if (k.free.filter(away).length < 4) return;
  const ids = new Set(k.closest(at.x, at.y, Math.ceil(n * 0.5)));
  Sim.order(
    s,
    p.id,
    s.troops.filter((t) => ids.has(t.id) && away(t)).map((t) => t.id),
    at.x,
    at.y,
  );
}

// The prowler goes from forest to forest: whoever passes one is ambushed, and it sets out from under the trees once there are enough for something near
export function strikeFromForests(s: State, p: Player, L: Brain, k: Knowledge) {
  if (!s.woods.length) return;
  const men = s.troops.filter((t) => t.o === p.id && !t.moving && t.land === Sim.WOOD);
  let best: Point | null = null;
  let near = 1e9;
  for (const [x, y, r] of s.woods) {
    const hid = men.filter((t) => lengthOf(t.x - x, t.y - y) < r + 30);
    if (hid.length < 5) continue;
    const pass = s.troops.find(
      (t) => k.foe(t) && t.moving && lengthOf(t.x - x, t.y - y) < r + 110 && !Sim.hidden(s, t, p.id),
    );
    if (pass && hid.length >= k.foes(pass.x, pass.y, 70)) {
      Sim.order(
        s,
        p.id,
        hid.map((t) => t.id),
        pass.x,
        pass.y,
      );
      return;
    }
    const b = nearestTo(
      k.others.filter((b) => lengthOf(b.x - x, b.y - y) < 430 && hid.length >= k.need(b)),
      x,
      y,
    );
    if (b) {
      setOut(
        s,
        p,
        L,
        b,
        hid.map((t) => t.id),
      );
      return;
    }
  }
  for (const [x, y] of s.woods) {
    for (const b of k.others) {
      const q = lengthOf(b.x - x, b.y - y);
      if (q > 330 || b.o < 0) continue;
      const m = nearestTo(k.mine, x, y)!; // its base at least
      const d = q + lengthOf(m.x - x, m.y - y) * 0.6;
      if (d < near) {
        near = d;
        best = [x, y];
      }
    }
  }
  if (best && k.free.length >= 8) {
    Sim.order(s, p.id, k.closest(best[0], best[1], Math.ceil(k.free.length * 0.7)), best[0], best[1]);
  }
}
