// Buildings training new troops.
import { rnd } from '../chance.ts';
import { emit } from '../events.ts';
import { cos, sin, TAU } from '../exact-math.ts';
import { ashore } from '../ground/deep-water.ts';
import { HOUR, RULES } from '../rules.ts';
import { addTroop } from '../things.ts';
import type { BuildingRules, State } from '../types.ts';

/** How many troops each player has, and how many they have room for. Filled anew by every `spawn`. */
const TROOPS_BY_PLAYER = new Int32Array(32);
const ROOM_BY_PLAYER = new Int32Array(32);

/** Trains troops in every building for `dt` seconds, unless its owner is out of room or rivals are taking it. */
export function spawn(s: State, dt: number) {
  const n = s.players.length;
  const T = s.troops;
  const count = TROOPS_BY_PLAYER;
  const room = ROOM_BY_PLAYER;
  for (let i = 0; i < n; i++) count[i] = room[i] = 0;
  for (let i = 0; i < T.length; i++) count[T[i].o]++;
  for (const b of s.structs) if (b.o >= 0) room[b.o] += RULES[b.k].houses || 0;
  for (const b of s.structs) {
    const R: BuildingRules = RULES[b.k];
    if (b.o < 0 || !R.spawnHours || count[b.o] >= room[b.o] || b.capBy >= 0) continue; // with rivals at the door nobody gets in to join
    b.spawn += (dt / (R.spawnHours * HOUR)) * (s.players[b.o].pace || 1) * s.players[b.o].spur; // campaign rivals train to a pace, and whoever is behind in a duel is spurred on
    if (b.spawn >= 1) {
      b.spawn -= 1;
      count[b.o]++;
      const a = rnd(s) * TAU;
      const r = R.r + 14 + rnd(s) * 18;
      const t = addTroop(s, b.o, b.x + cos(a) * R.r * 0.6, b.y + sin(a) * R.r * 0.6);
      [t.tx, t.ty] = ashore(s, b.x + cos(a) * r, b.y + sin(a) * r);
      t.a = a;
      emit(s, 'spawn', { id: b.id });
    }
  }
}
