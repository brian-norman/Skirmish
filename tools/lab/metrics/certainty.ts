// How sure a number is that comes from a few wars.
import { mean, quantile, sum } from './averages.ts';

/** From where to where a number could really be, 95%. */
export type Range = [least: number, most: number];
/** Some measures by their id. */
export type Values = Record<string, number>;
export type Ranges = Record<string, Range>;

const LOW_END = 0.025;
const HIGH_END = 0.975;

/** Chance that is the same every time. Each call gives a number from 0 to 1. */
function dice(seed: number) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let bits = Math.imul(state ^ (state >>> 15), 1 | state);
    bits = (bits + Math.imul(bits ^ (bits >>> 7), 61 | bits)) ^ bits;
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
}

/** What `of` gives, time after time: for each measure all its values. */
function gather(times: number, of: () => Values) {
  const all: Record<string, number[]> = {};
  for (let i = 0; i < times; i++) {
    for (const [id, value] of Object.entries(of())) (all[id] ||= []).push(value);
  }
  return all;
}

/**
 * The bootstrap: draws as many wars again from these, with repeats, and sees how much the answer moves.
 * `lists`: the same wars played under one or two sets of rules. `of` measures such lists.
 */
export function bootstrap<War>(lists: War[][], of: (lists: War[][]) => Values, times = 300): Ranges {
  const next = dice(7);
  const n = lists[0].length;
  const drawn = gather(times, () => {
    const picks = Array.from({ length: n }, () => Math.floor(next() * n));
    return of(lists.map((list) => picks.map((i) => list[i])));
  });
  return Object.fromEntries(
    Object.entries(drawn).map(([id, values]): [string, Range] => {
      const finite = values.filter(Number.isFinite);
      return [id, [quantile(finite, LOW_END), quantile(finite, HIGH_END)]];
    }),
  );
}

interface Leaning {
  /** The range of counterplay comes from its square, `spread`, which has luck taken out already, so it is only centred. */
  usesSquares?: boolean;
  times?: number;
}

/**
 * Drawn again and again like `bootstrap`, but these measures lean one way when wars are few, so the ranges are mirrored to lean back.
 * `real` is what `of` gives for the wars themselves. The lists can be of different wars.
 */
export function leaningBootstrap<War>(
  lists: War[][],
  of: (lists: War[][]) => Values,
  real: Values,
  { usesSquares = true, times = 200 }: Leaning = {},
): Ranges {
  const next = dice(7);
  const longest = Math.max(...lists.map((list) => list.length));
  const drawn = gather(times, () => {
    const picks = Array.from({ length: longest }, () => next());
    return of(lists.map((list) => list.map((_, i) => list[Math.floor(picks[i] * list.length)])));
  });
  const ranges: Ranges = {};
  for (const [id, values] of Object.entries(drawn)) {
    ranges[id] = [2 * real[id] - quantile(values, HIGH_END), 2 * real[id] - quantile(values, LOW_END)];
  }
  if (usesSquares && drawn.spread) {
    const off = real.spread - mean(drawn.spread);
    const rootAt = (share: number) => Math.sqrt(Math.max(0, quantile(drawn.spread, share) + off));
    ranges.counter = [rootAt(LOW_END), rootAt(HIGH_END)];
  }
  return ranges;
}

/** The range that a share of so many wars could really be (Wilson), as win rates in percent. */
export function rangeOfWins(won: number, wars: number): Range {
  // So many standard deviations hold 95% of what chance does. The formula has their square.
  const deviations = 1.96;
  const square = deviations * deviations;
  const share = won / wars;
  const divisor = 1 + square / wars;
  const middle = (share + square / 2 / wars) / divisor;
  const reach = (deviations * Math.sqrt((share * (1 - share)) / wars + square / 4 / wars / wars)) / divisor;
  return [100 * (middle - reach), 100 * (middle + reach)];
}

/** How often luck alone would spread the wins between seats at least this unevenly: a share. */
export function chanceOfSpread(winsBySeat: number[]): number {
  const TIMES = 2000;
  const wars = sum(winsBySeat);
  const seats = winsBySeat.length;
  if (!wars) return 1;
  const expected = wars / seats;
  const unevenness = (wins: number[]) => sum(wins.map((won) => (won - expected) ** 2 / expected));
  const real = unevenness(winsBySeat);
  const next = dice(11);
  let asUneven = 0;
  for (let i = 0; i < TIMES; i++) {
    const wins = Array<number>(seats).fill(0);
    for (let war = 0; war < wars; war++) wins[Math.floor(next() * seats)]++;
    if (unevenness(wins) >= real - 1e-9) asUneven++;
  }
  return asUneven / TIMES;
}
