// Who is on whose side, and how much each player has.
import { NOBODY, RULES } from './rules.ts';
import type { PlayerId, State, TeamId } from './types.ts';

/** How many troops a building counts for in somebody's strength. */
const TROOPS_PER_BUILDING = 8;

/** The side a player is on. Everyone has one, their own number unless the war is played in teams, and nobody (-1) is a team of its own. */
export const teamOf = (s: State, pid: PlayerId): TeamId => (pid < 0 ? NOBODY : s.players[pid].team);

/** Are these on the same side: the same player, or teammates? */
export const ally = (s: State, a: PlayerId, b: PlayerId): boolean => teamOf(s, a) === teamOf(s, b);

/** How many troops somebody's buildings have room for. */
export const housing = (s: State, pid: PlayerId): number =>
  s.structs.reduce((n, struct) => n + (struct.o === pid ? RULES[struct.k].houses || 0 : 0), 0);

/** How many troops somebody has. */
export const troopCount = (s: State, pid: PlayerId): number =>
  s.troops.reduce((n, troop) => n + (troop.o === pid ? 1 : 0), 0);

/** How many buildings somebody has. */
const buildingCount = (s: State, pid: PlayerId): number =>
  s.structs.reduce((n, struct) => n + (struct.o === pid ? 1 : 0), 0);

/** How strong somebody is: their troops, and `TROOPS_PER_BUILDING` more for each building. */
export const strength = (s: State, pid: PlayerId): number =>
  troopCount(s, pid) + TROOPS_PER_BUILDING * buildingCount(s, pid);
