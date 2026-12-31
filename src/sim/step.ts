// One step of a war: the phases, in their order.
import { bombs } from './phases/airstrikes.ts';
import { battle } from './phases/battle.ts';
import { capture } from './phases/capture.ts';
import { fortunes } from './phases/fortunes.ts';
import { morning } from './phases/morning.ts';
import { move, REST } from './phases/move.ts';
import { rally } from './phases/rally.ts';
import { sieges } from './phases/siege.ts';
import { spawn } from './phases/spawn.ts';
import { supply } from './phases/supply.ts';
import { RULES } from './rules.ts';
import { gridTroops } from './troop-grid.ts';
import type { State } from './types.ts';

// Moves the war on by `dt` seconds, which is 1/30 wherever it has to come out alike. Does nothing once it is over.
function step(s: State, dt: number): void {
  if (s.over !== null) return;
  s.t += dt;
  s.n++;
  const day = Math.floor(s.t / RULES.daySeconds);
  if (day > s.day) {
    s.day = day;
    morning(s);
  }
  spawn(s, dt);
  gridTroops(s);
  move(s, dt);
  s.battle += dt;
  if (s.battle >= RULES.battleTick) {
    s.battle -= RULES.battleTick;
    gridTroops(s);
    battle(s);
    gridTroops(s);
    rally(s);
  }
  if (s.n % REST === 0) capture(s, dt * REST);
  if (s.over === null) {
    sieges(s);
    supply(s, dt);
    bombs(s);
    if (s.n % 30 === 0) fortunes(s);
  }
}

export { step };
