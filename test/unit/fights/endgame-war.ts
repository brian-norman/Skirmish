// Wars late enough for the endgame, for the tests of that.
import * as Sim from '../../../src/sim.ts';
import type { CreateOptions, PlayerId, Point, State } from '../../../src/sim.ts';
import { addCopies, inRows, levelWar, run, stopTraining } from '../../support/staged-war.ts';

const { RULES } = Sim;
const [MODEL] = Sim.create({ players: 2, seed: 7 }).troops;

/** A war a second into a day, without any troops, in which nobody trains any. */
export function warOnDay(day: number, options: CreateOptions = {}): State {
  const s = levelWar({ players: 2, seed: 7, ...options });
  s.troops = [];
  s.day = day;
  s.t = day * RULES.daySeconds + 1;
  stopTraining(s);
  return s;
}

/** Such a war just after the endgame has begun. */
export function beginEndgame(options?: CreateOptions, day: number = RULES.final.from): State {
  const s = warOnDay(day, options);
  run(s, 1.1);
  return s;
}

export const addSquad = (s: State, owner: PlayerId, count: number, at: Point) =>
  addCopies(s, MODEL, owner, inRows(count, at, 5, 12), { moving: false });
