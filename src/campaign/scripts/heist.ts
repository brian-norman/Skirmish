// How somebody goes after wagons.
import * as Sim from '../../sim.ts';
import { ally, RULES } from '../../sim.ts';
import type { PlayerId, State, Troop } from '../../sim/types.ts';
import { lengthOf } from '../geometry.ts';
import { baseOf } from '../holdings.ts';
import type { HeistOptions } from '../types.ts';

/**
 * Wagons: a band goes for any that nobody of theirs is walking home, to where it will be by the time they get there, but only if they would
 * outnumber whoever is with it.
 */
export function heist(
  s: State,
  o: PlayerId,
  push: number,
  { keep = 6, cap = 14 + s.day * 5, edge = 1.35 }: HeistOptions = {},
) {
  if (s.n % 45) return;
  const h = baseOf(s, o);
  if (!h) return;
  const far = (t: Pick<Troop, 'x' | 'y'>, q: Pick<Troop, 'x' | 'y'>) => lengthOf(t.x - q.x, t.y - q.y);
  for (const d of s.drops) {
    if (d.k !== 'wagon' || s.t < d.at - 5) continue;
    const idle = s.troops
      .filter((t) => t.o === o && !t.moving && !s.drops.some((q) => far(t, q) < RULES.supply.r))
      .sort((a, b) => far(a, h) - far(b, h) || a.id - b.id)
      .slice(Math.round(keep));
    if (!idle.length) continue;
    let q: { x: number; y: number } = d;
    for (let i = 0; i < 3; i++) {
      q = Sim.whither(d, idle.reduce((m, t) => Math.min(m, far(t, q)), 1e9) / RULES.troop.speed);
    }
    const us = d.capBy >= 0 && s.t >= d.at && ally(s, d.capBy, o);
    const foes = s.troops.filter(
      (t) =>
        !ally(s, t.o, o) &&
        !Sim.hidden(s, t, o) &&
        (far(t, d) < 170 || (t.moving && lengthOf(t.tx - q.x, t.ty - q.y) < 90)),
    ).length;
    const there = s.troops.filter(
      (t) => ally(s, t.o, o) && (far(t, d) < 80 || (t.moving && lengthOf(t.tx - q.x, t.ty - q.y) < 110)),
    ).length;
    const need = Math.ceil(foes * edge) + (us ? 3 : 6) - there;
    if (need > 0 && idle.length >= need && need <= cap * push) {
      Sim.order(
        s,
        o,
        idle
          .sort((a, b) => far(a, q) - far(b, q) || a.id - b.id)
          .slice(0, need + 1)
          .map((t) => t.id),
        q.x,
        q.y,
      );
    }
  }
}
