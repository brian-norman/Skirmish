// What gives light on the ground at night.
import type { SeenWar } from '../../seen.ts';
import * as Sim from '../../sim.ts';
import { RULES } from '../../sim.ts';
import type { Lamp, Lights } from '../types.ts';
import { TILE_SIZE } from './tile-size.ts';

/** How much farther than it can shoot a building shines, in map units. */
const LAMP_BEYOND_REACH = 50;
/** How far a crate shines, in times its ring. */
const CRATE_SHINE = 1.15;
/** A wagon moves its light in steps of so many map units, or its tiles would be made again every frame. */
const CRATE_LIGHT_STEP = 6;

const toLightStep = (place: number) => Math.round(place / CRATE_LIGHT_STEP) * CRATE_LIGHT_STEP;

/** One number for all of these lamps (an FNV hash, of eighths of a map unit). */
function fingerprint(lamps: Lamp[]) {
  let hash = 7;
  for (const lamp of lamps) {
    for (const value of lamp) hash = Math.imul(hash ^ Math.round(value * 8), 16777619);
  }
  return hash;
}

/** Every lamp and every castle's reach. */
function lampsOf(s: SeenWar) {
  const lamps: Lamp[] = [];
  for (const struct of s.structs) {
    const { x, y, k: kind, o: owner } = struct;
    if (owner >= 0) lamps.push([x, y, RULES[kind].attackRadius + LAMP_BEYOND_REACH, 0]);
    if (kind === 'castle') lamps.push([x, y, RULES.castle.aura, owner + 2]);
  }
  for (const drop of s.drops) {
    if (s.t >= drop.at) {
      lamps.push([toLightStep(drop.x), toLightStep(drop.y), Sim.ringOf(drop) * CRATE_SHINE, 0]);
    }
  }
  return lamps;
}

/** Every lamp and every castle's reach, and a number (`seal`) that changes with them. `near`: the same number for what touches one tile. */
export function lightsOf(s: SeenWar): Lights {
  const all = lampsOf(s);
  return {
    all,
    seal: fingerprint(all),
    near(i, j, scale) {
      const side = TILE_SIZE / scale;
      return fingerprint(
        all.filter(
          ([x, y, radius]) =>
            x + radius > i * side &&
            x - radius < (i + 1) * side &&
            y + radius > j * side &&
            y - radius < (j + 1) * side,
        ),
      );
    },
  };
}
