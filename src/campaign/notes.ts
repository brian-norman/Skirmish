// What a mission writes down for itself, so that a saved one goes on where it was: what has happened once, and the notes of each script.
import type { MissionWar, PlayerId, ScriptNotes } from '../sim/types.ts';
import { FOE } from './seats.ts';

/**
 * Does something the first time it is asked to, and never again in this mission. `key` is how the mission remembers it, so the same words
 * must not be used for two things.
 */
export const once = (s: MissionWar, key: string, f: () => void) => {
  const M = s.mission;
  if (!M.said.includes(key)) {
    M.said.push(key);
    f();
  }
};

/** The notes that scripts keep for one player. The foe's are on the mission itself. */
export const notesOf = (s: MissionWar, o: PlayerId): ScriptNotes =>
  o === FOE ? s.mission : ((s.mission.pals ||= {})[o] ||= {});
