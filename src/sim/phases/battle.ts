// A round of dice between rivals in contact, with what earns an extra die, and blows at walls.
import { cacheOf } from '../cache.ts';
import { rollDie } from '../chance.ts';
import { emit } from '../events.ts';
import { cos, lengthOf, sin } from '../exact-math.ts';
import { segDist } from '../geometry.ts';
import { inWater } from '../ground/river.ts';
import { ally } from '../players.ts';
import { RULES } from '../rules.ts';
import { nearestRival } from '../troop-grid.ts';
import type { State, Troop, Wall } from '../types.ts';
import { wallGridOf, wallsNear } from '../wall-grid.ts';
import { keepRubble } from '../walls.ts';
import { sieging } from './siege.ts';
import { wallBarringWagon } from './wagons.ts';

/**
 * Has this troop run far enough for its next blow to be a charge? `drill`, a trick from the campaign (`trait` and GIFTS in campaign.ts), shortens
 * the run-up. Both `!` are for the oldest saves, where these can be missing: comparing with undefined is false, as it should be.
 */
export const charging = (s: State, t: Troop): boolean =>
  t.run! >=
  RULES.charge.run *
    (s.players[t.o].drill ? 0.6 : 1) *
    (s.players[t.o].rush! > s.t ? RULES.supply.rushRun : 1);

/** Is a castle of this troop's side near enough to earn it an extra die? */
const nearCastle = (s: State, t: Troop) =>
  s.structs.some(
    (b) => b.k === 'castle' && ally(s, b.o, t.o) && lengthOf(b.x - t.x, b.y - t.y) < RULES.castle.aura,
  );

/** Is this troop near the only base of a player who is making a last stand? That earns an extra die. */
const makingLastStand = (s: State, t: Troop) =>
  !!s.players[t.o].stand &&
  s.structs.some((b) => b.k === 'base' && b.o === t.o && lengthOf(b.x - t.x, b.y - t.y) < RULES.stand.aura);

/**
 * One round of dice. Rivals in contact fight in pairs, and the others hit the wall that stops them, or one next to them. The dead and the broken
 * walls are gone afterwards.
 */
export function battle(s: State) {
  const seen = new Set<number>();
  const wg = wallGridOf(s);
  let broke = false;
  let died = false;
  for (const t of s.troops) {
    if (t.dead) continue;
    const e = nearestRival(s, t, RULES.troop.contact);
    if (e) {
      const k = Math.min(t.id, e.id) * 1e7 + Math.max(t.id, e.id);
      if (seen.has(k)) continue;
      seen.add(k);
      // Risk dice: high roll wins. A castle, higher ground, a charge, a flank and a last stand each earn a second die, and the best one counts. In the water nothing does.
      // On a tie whoever has two or more of those wins, if the other has fewer; failing that, a flank; failing that, the side holding its ground, unless it is being charged; if both or neither are, nothing happens.
      const d = lengthOf(e.x - t.x, e.y - t.y) || 1;
      const ux = (e.x - t.x) / d;
      const uy = (e.y - t.y) / d;
      const back = (v: Troop, side: number) => (cos(v.a) * ux + sin(v.a) * uy) * side < RULES.flank.side;
      const ct = charging(s, t);
      const ce = charging(s, e);
      const ft = back(e, -1);
      const fe = back(t, 1);
      const why = (u: Troop, v: Troop, edge: number) =>
        inWater(s, u.x, u.y)
          ? 0
          : edge + +((u.high || 0) > (v.high || 0)) + +nearCastle(s, u) + +makingLastStand(s, u); // how many reasons for an extra die
      const roll = (n: number) => {
        let r = rollDie(s);
        for (; n > 0; n--) r = Math.max(r, rollDie(s));
        return r;
      };
      const wt = why(t, e, +ct + +ft);
      const we = why(e, t, +ce + +fe);
      const ta = Math.min(RULES.mostDice - 1, wt);
      const eb = Math.min(RULES.mostDice - 1, we);
      const a = roll(ta);
      const b = roll(eb);
      // In the oldest saves `run` can be missing. That gives NaN, which `move` counts as 0.
      for (const u of [t, e]) u.run = Math.max(0, u.run! - RULES.charge.run);
      const trump = a === b && wt !== we && Math.max(wt, we) > 1;
      const dead =
        a > b
          ? e
          : b > a
            ? t
            : trump
              ? wt > we
                ? e
                : t
              : ft !== fe
                ? ft
                  ? e
                  : t
                : ct || ce || t.moving === e.moving
                  ? null
                  : t.moving
                    ? t
                    : e;
      emit(s, 'duel', {
        x: (t.x + e.x) / 2,
        y: (t.y + e.y) / 2,
        a: [t.o, a, ta, t.id],
        b: [e.o, b, eb, e.id],
        ux,
        uy,
        w: dead ? (dead === t ? 1 : 0) : -1,
        trump,
      });
      if (dead) {
        const win = dead === t ? e : t;
        dead.dead = died = true;
        s.players[win.o].kills++;
        s.players[dead.o].lost++;
        emit(s, 'die', { x: dead.x, y: dead.y, o: dead.o });
      }
      continue;
    }
    let w: Wall | 0 | null | undefined = t.wall && wg.byId.get(t.wall);
    if (!w && !t.moving) {
      w =
        wallsNear(s, t.x, t.y).find(
          (v) => !ally(s, v.o, t.o) && segDist(t.x, t.y, v.x1, v.y1, v.x2, v.y2) < 17,
        ) || wallBarringWagon(s, t);
    }
    if (w && w.hp > 0 && (t.moving || (Math.floor(s.n / 15) + t.id) % RULES.troop.slack === 0)) {
      w.hp -= sieging(s, t.o) ? RULES.final.raze : 1;
      emit(s, 'hit', { x: t.x, y: t.y, o: w.o, id: w.id, by: t.id });
      if (w.hp <= 0) {
        broke = true;
        keepRubble(s, w);
        emit(s, 'break', { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2, o: w.o });
      }
    }
  }
  if (died) s.troops = s.troops.filter((t) => !t.dead);
  if (broke) {
    s.walls = s.walls.filter((w) => w.hp > 0);
    cacheOf(s).walls = null;
  }
}
