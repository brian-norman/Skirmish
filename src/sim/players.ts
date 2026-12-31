// Who is on whose side, and how much each player has.
import { NOBODY, RULES } from './rules.ts';
import type { PlayerId, State, TeamId } from './types.ts';

// Teams. Everyone has one, their own number unless the war is played in teams, and nobody (-1) is a team of its own.
export const teamOf = (s: State, o: PlayerId): TeamId => (o < 0 ? NOBODY : s.players[o].team);
export const ally = (s: State, a: PlayerId, b: PlayerId): boolean => teamOf(s, a) === teamOf(s, b); // ally: the same player, or a teammate

// How many troops somebody's buildings have room for
export const housing = (s: State, pid: PlayerId): number =>
  s.structs.reduce((n, b) => n + (b.o === pid ? RULES[b.k].houses || 0 : 0), 0);
export const troopCount = (s: State, pid: PlayerId): number =>
  s.troops.reduce((n, t) => n + +(t.o === pid), 0);

// How strong somebody is: their troops, and eight more for each building
export const strength = (s: State, pid: PlayerId): number =>
  troopCount(s, pid) + 8 * s.structs.reduce((n, b) => n + +(b.o === pid), 0);
