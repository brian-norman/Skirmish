// What is in a crate, and how near one must be to open it.
import { emit } from '../events.ts';
import { cos, lengthOf, sin } from '../exact-math.ts';
import { ally, strength, troopCount } from '../players.ts';
import { NOBODY, RULES } from '../rules.ts';
import { addTroop } from '../things.ts';
import type { Drop, PlayerId, State } from '../types.ts';

/** How near you must be to open a crate, in map units. */
export const ringOf = (d: Pick<Drop, 'k'>): number => (d.k === 'siege' ? RULES.final.r : RULES.supply.r);

/** Gives a player what is in a crate, or what a wagon brings home. The caller takes it off the map. */
export function openCrate(s: State, d: Drop, o: PlayerId) {
  const R = RULES.supply;
  const p = s.players[o];
  let n = 0;
  let from: PlayerId = NOBODY;
  p.opened = (p.opened || 0) + 1;
  if (d.k === 'reinforce') {
    for (
      const most = Math.max(...s.players.map((q) => troopCount(s, q.id))),
        all = Math.max(R.reinforce[0], Math.min(R.reinforce[1], Math.round((most - troopCount(s, o)) / 3)));
      n < all;
      n++
    ) {
      // more for whoever is further behind
      const a = n * 2.39996;
      const r = 12 + Math.sqrt(n) * 11;
      addTroop(s, o, d.x + cos(a) * r, d.y + sin(a) * r);
    }
  } else if (d.k === 'wagon') {
    for (; n < RULES.wagon.troops; n++) {
      const a = n * 2.39996;
      const r = 12 + Math.sqrt(n) * 11;
      addTroop(s, o, d.x + cos(a) * r, d.y + sin(a) * r);
    }
  } else if (d.k === 'siege') {
    p.siege = s.t + RULES.final.days * RULES.daySeconds;
    for (; n < RULES.final.troops; n++) {
      const a = n * 2.39996;
      const r = 12 + Math.sqrt(n) * 11;
      addTroop(s, o, d.x + cos(a) * r, d.y + sin(a) * r);
    }
  } else if (d.k === 'strike') p.inv.strike = (p.inv.strike || 0) + 1;
  else if (d.k === 'rush') p.rush = s.t + R.rush;
  else {
    // a squad of the strongest rival's troops, the nearest ones, changes sides where it stands
    const foe = s.players
      .filter((q) => q.alive && !ally(s, q.id, o))
      .sort((a, b) => strength(s, b.id) - strength(s, a.id) || a.id - b.id)[0];
    const squad = s.troops
      .filter((t) => t.o === foe.id)
      .sort((a, b) => lengthOf(a.x - d.x, a.y - d.y) - lengthOf(b.x - d.x, b.y - d.y) || a.id - b.id);
    from = foe.id;
    for (const t of squad.slice(0, Math.min(R.turncoat, Math.ceil(squad.length / 2)))) {
      n++;
      t.o = o;
      t.moving = false;
      t.wp = null;
      t.tx = t.x;
      t.ty = t.y;
      t.run = 0;
      emit(s, 'turn', { x: t.x, y: t.y, o });
    }
  }
  emit(s, 'open', { x: d.x, y: d.y, o, kind: d.k, n, from });
}
