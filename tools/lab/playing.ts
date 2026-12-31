// What every instrument does that plays wars: moving a war on, step by step, with computers in the seats.
import * as TodaysAI from '../../src/ai.ts';
import * as TodaysSim from '../../src/sim.ts';
import type { State } from '../../src/sim/types.ts';

/** The length of a step, as in the game: thirty to a second. */
export const STEP_SECONDS = 1 / 30;

/** The modules a war is played with. They may be those of another commit (versions.ts). */
export interface Players {
  Sim: Pick<typeof TodaysSim, 'step'>;
  AI: Pick<typeof TodaysAI, 'step'>;
}

interface Playing {
  /** How well the computers play. */
  level?: string;
  /** Called after every step, while `s.ev` still has what happened in it. */
  afterStep?: () => void;
  game?: Players;
}

/** Plays a war between computers until somebody wins, or for as long as `goesOn` says. */
export function playWhile(
  s: State,
  goesOn: () => boolean,
  { level = 'normal', afterStep, game = { Sim: TodaysSim, AI: TodaysAI } }: Playing = {},
) {
  while (s.over === null && goesOn()) {
    game.Sim.step(s, STEP_SECONDS);
    game.AI.step(s, STEP_SECONDS, level);
    afterStep?.();
    s.ev.length = 0;
  }
}
