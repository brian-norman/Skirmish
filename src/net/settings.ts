// The settings of a war: who is on which team, whether it can be played at all, and what it is called. Every browser works all this out from the
// same numbers, so it must come out the same everywhere.
import type { Mode, SeatRow, Unchecked, WarId, WarSettings } from '../protocol.ts';
import type { TeamId } from '../sim/types.ts';
import { cleanName, isWholeNumber } from './checks.ts';
import { COLORS, MODES, SEATS } from './limits.ts';
import { parts } from './parts.ts';
import type { LobbyView, Person } from './types.ts';

/** How many letters of people's ids are in the name of a war. */
const ID_LETTERS_IN_NAME = 16;
/** How long the seed is at least in the name of a war, in letters. */
const SEED_LETTERS_IN_NAME = 6;

/** What decides who is on which team. */
type Line = Pick<LobbyView, 'mode' | 'seats' | 'bots'>;

/** The side that fewer are on, or 0 if there are as many on both. */
export function smallerSide(sides: TeamId[]): TeamId {
  const onSideOne = sides.reduce((sum, side) => sum + side, 0);
  return onSideOne < sides.length - onSideOne ? 1 : 0;
}

/**
 * The team of every player, people first and then computers, or null without teams.
 * free: everyone for themselves. sides: people pick one of two teams, and computers fill up the smaller. coop: people against computers.
 */
export function teamsOf({ mode, seats, bots }: Line): TeamId[] | null {
  if (mode === 'coop') return [...seats.map(() => 0), ...Array(bots).fill(1)];
  if (mode !== 'sides') return null;
  const sides = seats.map(([, , , side]) => side);
  for (let i = 0; i < bots; i++) sides.push(smallerSide(sides));
  return sides;
}

/** Is there somebody to fight? */
export function isFair(line: Line): boolean {
  const teams = teamsOf(line);
  return !teams || (teams.includes(0) && teams.includes(1));
}

/** Is this somebody's seat, with a colour and a side that there are? Trusted: that the id is a text. The name goes through `cleanName` wherever it is used. */
const isSeatRow = (row: unknown): row is SeatRow =>
  Array.isArray(row) && isWholeNumber(row[1], 0, COLORS - 1) && isWholeNumber(row[3], 0, 1);

/**
 * Are these settings of a war that we can play? They come from another page, by way of the relay, or out of the browser's storage. Both `as` are for
 * calls that take anything there.
 */
export function isPlayable(settings: Unchecked<WarSettings> | null | undefined): settings is WarSettings {
  if (!settings) return false;
  const { seed, seats, bots, level, mode } = settings;
  if (!Number.isInteger(seed) || !Array.isArray(seats) || seats.length > SEATS) return false;
  if (!isWholeNumber(bots, 0, SEATS - 1)) return false;
  const players = seats.length + bots;
  if (players < 2 || players > SEATS) return false;
  if (!Object.hasOwn(parts.AI.LEVELS, level as string)) return false;
  if (!seats.every(isSeatRow) || !MODES.includes(mode as Mode)) return false;
  return isFair({ seats, bots, mode: mode as Mode });
}

/** The name of a war, the same for everyone in it. */
export function warIdOf({ seats, seed }: Pick<WarSettings, 'seats' | 'seed'>): WarId {
  const ids = seats.map(([id]) => id).join('');
  return ids.slice(0, ID_LETTERS_IN_NAME) + seed.toString(36).padStart(SEED_LETTERS_IN_NAME, '0');
}

/** The people in a war, to show, in the order of their seats. */
export const peopleIn = ({ seats }: Pick<WarSettings, 'seats'>): Person[] =>
  seats.map(([, color, name]) => ({ color, name: cleanName(name) }));
