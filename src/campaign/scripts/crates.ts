// Crates and wagons that a mission brings in, and the band that runs off with one.
import * as Sim from '../../sim.ts';
import { RULES } from '../../sim.ts';
import type { Drop, DropKind, PlayerId, Point, State } from '../../sim/types.ts';
import { lengthOf } from '../geometry.ts';
import { FOE } from '../seats.ts';
import type { Spot } from '../types.ts';

/**
 * Lets a crate or a wagon fall at a chosen spot. `own` makes it part of somebody's hoard, already on the ground. (Without `own`, `undefined
 * >= 0` is false, which is what is meant.)
 */
export function dropCrate(s: State, k: DropKind, [x, y]: Spot, own?: PlayerId): Drop {
  const d: Drop = { id: s.next++, k, x, y, at: own! >= 0 ? s.t : s.t + RULES.supply.fall, capBy: -1, cap: 0 };
  if (own! >= 0) d.own = own;
  else s.ev.push({ k: 'drop', x, y, kind: k });
  s.drops.push(d);
  return d;
}

/**
 * A band of `n` runs off with part of the hoard, round and round the places in `lap` until somebody catches them. False once nobody of the
 * band is left.
 */
export function carryOff(s: State, d: Drop, lap: Point[], n: number) {
  const all = s.troops.filter((t) => t.o === FOE);
  if (!d.band) {
    d.band = all
      .filter((t) => lengthOf(t.x - d.x, t.y - d.y) < 330)
      .sort((a, b) => lengthOf(a.x - d.x, a.y - d.y) - lengthOf(b.x - d.x, b.y - d.y) || a.id - b.id)
      .slice(0, n)
      .map((t) => t.id);
    d.leg = lap.reduce(
      (m, p, i) => (lengthOf(p[0] - d.x, p[1] - d.y) < lengthOf(lap[m][0] - d.x, lap[m][1] - d.y) ? i : m),
      0,
    );
  }
  const band = all.filter((t) => d.band!.includes(t.id));
  if (!band.length) {
    d.band = [];
    return false;
  }
  const x = band.reduce((m, t) => m + t.x, 0) / band.length;
  const y = band.reduce((m, t) => m + t.y, 0) / band.length;
  const k = Math.min(1, 2 / (lengthOf(x - d.x, y - d.y) || 1));
  d.x += (x - d.x) * k;
  d.y += (y - d.y) * k;
  if (lengthOf(x - lap[d.leg!][0], y - lap[d.leg!][1]) < 70) {
    d.leg = (d.leg! + 1) % lap.length;
    d.set = s.t;
  } // and a short breather
  if (s.t > (d.set || 0) + 3) {
    d.set = s.t;
    Sim.order(s, FOE, d.band, ...lap[d.leg!]);
  }
  return true;
}
