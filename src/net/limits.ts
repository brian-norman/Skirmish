// The numbers that several files of online play share. Those that only one needs are at the top of that one.
import type { Mode } from '../protocol.ts';

/** Which messages this copy of the game understands. Pages with another number cannot play together. */
export const VERSION = 3;

/** The most players in a war, computers included. */
export const SEATS = 8;

/** How many colours there are. */
export const COLORS = 8;

/** How many letters the code of a room has. */
export const CODE_LENGTH = 4;

/** For how many seconds the world holds still each morning, at most. */
export const CHOOSE = 15;

/** Who can fight whom, as a host chooses it. */
export const MODES: Mode[] = ['free', 'sides', 'coop'];

/** How many steps of the simulation a turn has. */
export const STEPS_PER_TURN = 3;

/** How many steps the simulation takes in a second at the usual speed. */
export const STEPS_PER_SECOND = 30;

/** How long a step of the simulation is, in seconds. */
export const STEP = 1 / STEPS_PER_SECOND;

/** The moment of what has never happened, in seconds. */
export const NEVER = -1e9;
