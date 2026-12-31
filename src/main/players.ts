// Who is who in the war on the screen, in words. player-names.ts works it out for any war.
import type { Temper } from '../ai.ts';
import type { PlayerId } from '../sim/types.ts';
import { isTeammateOf, nameFor, teamFor, temperIn } from './player-names.ts';
import type { Viewer } from './player-names.ts';
import { learning, session } from './state.ts';

/** Us, looking at the war on the screen. */
export const ourselves = (): Viewer => ({
  s: session.state,
  seat: session.mySeat,
  names: session.online?.names,
});

/**
 * Every computer in an ordinary war has a way of its own (TEMPERS in ai.ts). Few enough to remember are introduced at the start; tapping a
 * colour at the top tells you again. Null for anybody without one.
 */
export const temperOf = (player: PlayerId): Temper | null =>
  learning.lesson ? null : temperIn(session.state, player);

/** On your team, but not you. */
export const isTeammate = (player: PlayerId) => isTeammateOf(ourselves(), player);

/** Everyone on the team of this player, in words, and you first. */
export const teamInWords = (player: PlayerId) => teamFor(ourselves(), player);

/** What to call a player in a sentence: You, their name, or else their colour. */
export const nameOf = (player: PlayerId): string => nameFor(ourselves(), player);
