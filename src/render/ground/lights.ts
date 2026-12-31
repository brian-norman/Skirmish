// What gives light on the ground at night.
import type { SeenWar } from '../../seen.ts';
import * as Sim from '../../sim.ts';
import { RULES } from '../../sim.ts';
import type { Lamp, Lights } from '../types.ts';
import { TILE_SIZE } from './tile-size.ts';

/** Every lamp and every castle's reach, and a number (`seal`) that changes with them. `near`: the same number for what touches one tile. */
export function lightsOf(s: SeenWar): Lights {
  const all: Lamp[] = [];
  for (const b of s.structs) {
    if (b.o >= 0) all.push([b.x, b.y, RULES[b.k].attackRadius + 50, 0]);
    if (b.k === 'castle') all.push([b.x, b.y, RULES.castle.aura, b.o + 2]);
  }
  for (const d of s.drops) {
    if (s.t >= d.at) all.push([Math.round(d.x / 6) * 6, Math.round(d.y / 6) * 6, Sim.ringOf(d) * 1.15, 0]);
  } // a wagon moves its light in small steps
  const sum = (l: Lamp[]) => {
    let h = 7;
    for (const q of l) for (const v of q) h = Math.imul(h ^ Math.round(v * 8), 16777619);
    return h;
  };
  return {
    all,
    seal: sum(all),
    near(i, j, k) {
      const t = TILE_SIZE / k;
      return sum(
        all.filter(
          ([x, y, r]) => x + r > i * t && x - r < (i + 1) * t && y + r > j * t && y - r < (j + 1) * t,
        ),
      );
    },
  };
}
