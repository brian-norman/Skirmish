// What is kept of a war, for the measures to work on. Types only, but for the lengths of time that the records are made with.
import type { PlayerId, Place } from '../../../src/sim/types.ts';

/** Seconds in a day. */
export const DAY = 45;
/** Seconds between two samples. */
export const STEP = 5;

/** What a player has at one moment. Bases are 0 once they are out. */
export type Holdings = [troops: number, bases: number, barracks: number, castles: number];

/** As much of a war as it takes to tell its story. */
export interface OutlinedWar {
  /** How many. */
  players: number;
  /** Who won, or null if it was never decided. */
  winner: PlayerId | null;
  minutes: number;
  /** What everyone had, player by player, every few seconds. The first is some seconds after the start. */
  samples: Holdings[][];
  /** Seconds between two samples, when it is not `STEP`. */
  sampledEvery?: number;
  /** For each player the second in which they were out, or null. */
  outAt: (number | null)[];
}

/** All that is kept of a war between computers. */
export interface WarRecord extends OutlinedWar {
  /** Which war of its kind it is. The seed follows from it. */
  index: number;
  seed: number;
  /** The kind of country it is on. */
  place?: Place | null;
  /** Seconds to walk from a base to the nearest other, on average. */
  walk: number;
  /** Who was how: a way to play for each seat, or null for the usual. Null when nobody was anything special. */
  seats: (string | null)[] | null;
  /** For each player, the seconds in long stretches without anything happening to them. */
  quiet: number[];
  /** What happened on each day. One on which nothing did can be missing, which JSON turns into null. */
  days: (DayRecord | null | undefined)[];
  crates: { dropped: number; opened: number; foughtOver: number };
  /** What each player did. Missing in wars made by hand. */
  deeds?: Deeds[];
}
export type DayRecord = [deaths: number, buildingsTaken: number];

/** A war between plans (strategies.ts), of which less is kept. */
export interface TableRecord {
  /** Which table it was, with all that decides how it goes. */
  key: string;
  index: number;
  /** The plan of each seat. */
  seats: string[];
  winner: PlayerId | null;
  minutes: number;
  deeds: Deeds[];
}

/** What can be told of how somebody plays, from outside. `TRAITS` in strategies.ts says what each means. */
export type Trait =
  | 'first'
  | 'abroad'
  | 'barracks'
  | 'castles'
  | 'walls'
  | 'strikes'
  | 'crates'
  | 'wagons'
  | 'robbed'
  | 'greys'
  | 'outposts'
  | 'bases'
  | 'crowned'
  | 'woods'
  | 'sieges'
  | 'fronts';
/** What somebody did in a war. Null where they never had the occasion. */
export type Deeds = Record<Trait, number | null>;
