// The first war is the only one with a coach in it.
import type { CoachedWar, State } from '../sim/types.ts';

/** Whether this is the first war. TypeScript does not learn it from `s.coach` by itself. */
export const isCoachedWar = (s: State): s is CoachedWar => !!s.coach;
