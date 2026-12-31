// Telling the time in a war.
import { RULES } from '../sim.ts';
import type { State } from '../sim/types.ts';

/** How many seconds a day lasts. */
export const DAY = RULES.daySeconds;
/** The hour of the day, from 0 to 24. */
export const hourOf = (s: State) => ((s.t / DAY) % 1) * 24;
