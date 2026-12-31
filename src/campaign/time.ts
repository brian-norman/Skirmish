// Telling the time in a war.
import { RULES } from '../sim.ts';
import type { State } from '../sim/types.ts';

export const DAY = RULES.daySeconds;
export const hourOf = (s: State) => ((s.t / DAY) % 1) * 24;
