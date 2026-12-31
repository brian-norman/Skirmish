// Telling the time in a war.
import { RULES } from '../sim.ts';
import type { State } from '../sim/types.ts';

/** How many seconds a day lasts. */
export const DAY = RULES.daySeconds;
const HOURS_IN_A_DAY = 24;
/** The hour of the day, from 0 to 24. */
export const hourOf = (s: State) => ((s.t / DAY) % 1) * HOURS_IN_A_DAY;
