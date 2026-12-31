// How a mission ends.
import type { MissionWar } from '../sim/types.ts';
import { FOE, ME } from './seats.ts';

/** Ends the mission, won or lost, unless it has ended already. `why` tells the player how it was lost. */
export const endMission = (s: MissionWar, won: boolean, why?: string) => {
  if (s.over !== null) return;
  s.mission.why = why;
  s.over = won ? ME : FOE;
  s.ev.push({ k: 'over', who: s.over });
};
