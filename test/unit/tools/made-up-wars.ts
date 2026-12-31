// Records of wars that nobody played, whose story is known.
import type { Deeds, WarRecord } from '../../../tools/lab/metrics.ts';

/** Seconds between two samples, as in tools/lab/metrics/records.ts. */
const STEP = 5;

/** A war with these troops in each sample, for each player. Whoever has any troops has one base, and nothing else happens. The first player wins. */
export const madeUpWar = (troops: number[][], rest: Partial<WarRecord> = {}): WarRecord => ({
  index: 0,
  players: troops[0].length,
  winner: 0,
  minutes: (troops.length * STEP) / 60,
  walk: 20,
  seed: 1,
  seats: null,
  outAt: troops[0].map(() => null),
  quiet: troops[0].map(() => 0),
  days: [],
  crates: { dropped: 0, opened: 0, foughtOver: 0 },
  samples: troops.map((sample) => sample.map((count) => [count, count ? 1 : 0, 0, 0])),
  ...rest,
});

/** The same samples for as many times. */
export const times = (count: number, troops: number[]) => Array<number[]>(count).fill(troops);

/** What somebody did who did nothing. */
export const nothingDone = (rest: Partial<Deeds> = {}): Deeds => ({
  ...{ first: 0, abroad: 0, barracks: 0, castles: 0, walls: 0, strikes: 0, crates: 0, wagons: 0 },
  ...{ robbed: 0, greys: 0, outposts: 0, bases: 0, crowned: 0, woods: 0, sieges: 0, fronts: 0 },
  ...rest,
});

/** Chance that is the same every time. Each call gives a number from 0 to 1. */
export function chance(seed = 5) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}
