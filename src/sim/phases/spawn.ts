// Buildings training new troops.
import { rnd } from '../chance.ts';
import { emit } from '../events.ts';
import { cos, sin, TAU } from '../exact-math.ts';
import { ashore } from '../ground/deep-water.ts';
import { HOUR, RULES } from '../rules.ts';
import { addTroop } from '../things.ts';
import type { BuildingRules, State, Struct } from '../types.ts';

/** How many troops each player has, and how many they have room for. Filled anew by every `spawn`. */
const TROOPS_BY_PLAYER = new Int32Array(32);
const ROOM_BY_PLAYER = new Int32Array(32);

/** Trains troops in every building for `dt` seconds, unless its owner is out of room or rivals are taking it. Emits `spawn` for each. */
export function spawn(s: State, dt: number) {
  countTroopsAndRoom(s);
  for (const struct of s.structs) {
    const rules: BuildingRules = RULES[struct.k];
    if (struct.o < 0 || !rules.spawnHours) continue;
    if (TROOPS_BY_PLAYER[struct.o] >= ROOM_BY_PLAYER[struct.o]) continue;
    if (struct.capBy >= 0) continue; // with rivals at the door nobody gets in to join
    const owner = s.players[struct.o];
    // Campaign rivals train to a pace, and whoever is behind in a duel is spurred on.
    struct.spawn += (dt / (rules.spawnHours * HOUR)) * (owner.pace || 1) * owner.spur;
    if (struct.spawn < 1) continue;
    struct.spawn -= 1;
    TROOPS_BY_PLAYER[struct.o]++;
    sendOut(s, struct, rules.r);
  }
}

/** Fills TROOPS_BY_PLAYER and ROOM_BY_PLAYER. */
function countTroopsAndRoom(s: State) {
  const troops = s.troops;
  for (let i = 0; i < s.players.length; i++) {
    TROOPS_BY_PLAYER[i] = 0;
    ROOM_BY_PLAYER[i] = 0;
  }
  for (let i = 0; i < troops.length; i++) TROOPS_BY_PLAYER[troops[i].o]++;
  for (const struct of s.structs) {
    if (struct.o >= 0) ROOM_BY_PLAYER[struct.o] += RULES[struct.k].houses || 0;
  }
}

/** A new troop steps out of a building of radius `radius`, in any direction, and walks to a post just outside. */
function sendOut(s: State, struct: Struct, radius: number) {
  const angle = rnd(s) * TAU;
  const distance = radius + 14 + rnd(s) * 18;
  const troop = addTroop(
    s,
    struct.o,
    struct.x + cos(angle) * radius * 0.6,
    struct.y + sin(angle) * radius * 0.6,
  );
  [troop.tx, troop.ty] = ashore(s, struct.x + cos(angle) * distance, struct.y + sin(angle) * distance);
  troop.a = angle;
  emit(s, 'spawn', { id: struct.id });
}
