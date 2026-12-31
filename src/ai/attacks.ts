// Setting out on an attack, and what becomes of it.
import * as Sim from '../sim.ts';
import { ally, atan2, cos, rnd, RULES, sin } from '../sim.ts';
import { lengthOf } from './places.ts';
import type { AttackPlan, Player, State, Struct, Troop, TroopId } from '../sim/types.ts';
import type { Brain, Knowledge } from './types.ts';

// ---- attacks ----------------------------------------------------------------
// An attack under way is plain data in p.plans: { to: the building, ids: who goes, wing: who goes round the side and has yet to turn in, at: where they turn, by }.
// Troops face whoever they fight, so a blow from the side is worth an extra die.
export function setOut(s: State, p: Player, L: Brain, b: Struct, ids: TroopId[]) {
  Sim.order(s, p.id, ids, b.x, b.y);
  if ((!L.wing && !L.flee) || b.o < 0) return;
  const q: AttackPlan = { to: b.id, ids, wing: [], at: null, by: 0 };
  (p.plans ||= []).push(q);
  if (!L.wing || ids.length < 14) return;
  const own = new Set(ids);
  const men = s.troops.filter((t) => own.has(t.id));
  let cx = 0;
  let cy = 0;
  for (const t of men) {
    cx += t.x / men.length;
    cy += t.y / men.length;
  }
  if (lengthOf(cx - b.x, cy - b.y) < 260) return;
  const a = atan2(cy - b.y, cx - b.x);
  const g = rnd(s) < 0.5 ? 1 : -1;
  for (const d of [g, -g]) {
    const x = b.x + cos(a + d) * 170;
    const y = b.y + sin(a + d) * 170;
    if (
      Sim.offMap(s, x, y) ||
      Sim.deep(s, x, y) ||
      !Sim.dryWay(s, x, y, b.x, b.y) ||
      !Sim.dryWay(s, cx, cy, x, y)
    ) {
      continue;
    }
    q.wing = men
      .sort((t, u) => lengthOf(t.x - x, t.y - y) - lengthOf(u.x - x, u.y - y))
      .slice(0, Math.round(men.length * L.wing))
      .map((t) => t.id);
    q.at = [Math.round(x), Math.round(y)];
    q.by = s.t + 2 + (1.3 * lengthOf(cx - x, cy - y)) / RULES.troop.speed;
    Sim.order(s, p.id, q.wing, x, y);
    return;
  }
}
export function followUpAttacks(s: State, p: Player, L: Brain, mine: Struct[], foes: Knowledge['foes']) {
  const men = new Map<TroopId, Troop>();
  for (const t of s.troops) if (t.o === p.id) men.set(t.id, t);
  // Called only with plans under way
  p.plans = p.plans!.filter((q) => {
    const b = s.structs.find((b) => b.id === q.to);
    q.ids = q.ids.filter((i) => men.has(i));
    const us = q.ids.map((i) => men.get(i)!);
    if (!b || us.length < 3 || ally(s, b.o, p.id)) return false; // won, or as good as wiped out
    q.wing = q.wing.filter((i) => men.has(i));
    if (q.wing.length) {
      const at = q.wing.filter((i) => {
        const t = men.get(i)!;
        return !t.moving || lengthOf(t.x - q.at![0], t.y - q.at![1]) < 70; // a wing has a place to turn in
      });
      if (at.length * 2 >= q.wing.length || s.t > q.by) {
        Sim.order(s, p.id, q.wing, b.x, b.y);
        q.wing = [];
      }
    }
    if (us.every((t) => !t.moving)) return false;
    if (
      L.flee &&
      us.some((t) => lengthOf(t.x - b.x, t.y - b.y) < 150) &&
      foes(b.x, b.y, 190) > us.length * L.flee + 2 &&
      !(b.capBy === p.id && b.cap > 0.7)
    ) {
      // a lost cause: live to fight another day
      const home = [...mine].sort(
        (c, d) => lengthOf(c.x - b.x, c.y - b.y) - lengthOf(d.x - b.x, d.y - b.y),
      )[0];
      if (home) Sim.order(s, p.id, q.ids, home.x, home.y);
      return false;
    }
    return true;
  });
  return new Set(p.plans.flatMap((q) => q.wing));
}
