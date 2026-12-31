// One step of a war: the phases, in their order.
import { landAirstrikes } from './phases/airstrikes.ts';
import { battle } from './phases/battle.ts';
import { capture } from './phases/capture.ts';
import { judgeFortunes } from './phases/fortunes.ts';
import { morning } from './phases/morning.ts';
import { move, STEPS_BETWEEN_LOOKS } from './phases/move.ts';
import { rally } from './phases/rally.ts';
import { scheduleSiegeCrate } from './phases/siege.ts';
import { spawn } from './phases/spawn.ts';
import { runSupply } from './phases/supply.ts';
import { RULES } from './rules.ts';
import { fillTroopGrid } from './troop-grid.ts';
import type { State } from './types.ts';

/** Steps between two looks at who is strong and who is weak: a second. */
const STEPS_BETWEEN_JUDGEMENTS = 30;

/** Moves the war on by `seconds`, which is 1/30 wherever it has to come out alike. Does nothing once it is over. */
export function step(s: State, seconds: number): void {
  if (s.over !== null) return;
  s.t += seconds;
  s.n++;
  beginDay(s);
  spawn(s, seconds);
  fillTroopGrid(s);
  move(s, seconds);
  rollDice(s, seconds);
  if (s.n % STEPS_BETWEEN_LOOKS === 0) capture(s, seconds * STEPS_BETWEEN_LOOKS);
  if (s.over !== null) return; // the last takeover may have ended it
  scheduleSiegeCrate(s);
  runSupply(s, seconds);
  landAirstrikes(s);
  if (s.n % STEPS_BETWEEN_JUDGEMENTS === 0) judgeFortunes(s);
}

/** When the clock has passed into a new day, begins that with its morning. */
function beginDay(s: State) {
  const day = Math.floor(s.t / RULES.daySeconds);
  if (day <= s.day) return;
  s.day = day;
  morning(s);
}

/** Every `RULES.battleTick` those in a fight roll their dice, and whoever is idle looks for trouble nearby. */
function rollDice(s: State, seconds: number) {
  s.battle += seconds;
  if (s.battle < RULES.battleTick) return;
  s.battle -= RULES.battleTick;
  fillTroopGrid(s); // everyone has moved
  battle(s);
  fillTroopGrid(s); // some have fallen
  rally(s);
}
