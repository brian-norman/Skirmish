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

/** Moves the war on by `dt` seconds, which is 1/30 wherever it has to come out alike. Does nothing once it is over. */
export function step(s: State, dt: number): void {
  if (s.over !== null) return;
  s.t += dt;
  s.n++;
  const day = Math.floor(s.t / RULES.daySeconds);
  if (day > s.day) {
    s.day = day;
    morning(s);
  }
  spawn(s, dt);
  fillTroopGrid(s);
  move(s, dt);
  s.battle += dt;
  if (s.battle >= RULES.battleTick) {
    s.battle -= RULES.battleTick;
    fillTroopGrid(s);
    battle(s);
    fillTroopGrid(s);
    rally(s);
  }
  if (s.n % STEPS_BETWEEN_LOOKS === 0) capture(s, dt * STEPS_BETWEEN_LOOKS);
  if (s.over === null) {
    scheduleSiegeCrate(s);
    runSupply(s, dt);
    landAirstrikes(s);
    if (s.n % 30 === 0) judgeFortunes(s);
  }
}
