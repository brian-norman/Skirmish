// Strategies against each other, from wars between the plans in strategies.ts: which are still worth playing once everybody plays what wins?
// A win share of 1 is an even one: half the duels, a quarter of the wars of four.
import { mean, sum } from './averages.ts';
import type { Values } from './certainty.ts';
import type { Aim, Goal, Unit } from './measures.ts';
import { NO_LIMIT } from './measures.ts';
import type { TableRecord } from './records.ts';

/** How fast people drift to what wins: twice as many pick a plan that wins 60% of its duels as one that wins 50%. */
const PULL = Math.log(2) / 0.2;
/** How many wars a guess at a match-up is worth. */
const GUESS_COUNTS = 8;
const STRENGTH_ROUNDS = 60;
/** How the field settles: with long strides at first, then with short ones. */
const SETTLING_ROUNDS = 300;
const LONG_STRIDES = 100;

/** Between what win shares a strategy is viable: neither weak, below the first, nor too strong, above the second. */
export function viableBand(players: number): Aim {
  if (players < 3) return [0.8, 1.2];
  return players < 4 ? [0.7, 1.35] : [0.6, 1.5];
}

/** A number for each two strategies, by their places in the list. */
type Table = number[][];

/** What was counted. */
interface Tally {
  /** For each strategy, the wars it was in and those it won. */
  sat: number[];
  won: number[];
  /** How often a was at a table with b, and how often it won then. */
  met: Table;
  beat: Table;
  /** Every group of players that met, by the places of their strategies, and how often. */
  groups: { members: number[]; wars: number }[];
}

/** What the strategies are worth in the end. The lists are in the order of `ids`. */
export interface SettledField extends Omit<Tally, 'groups'> {
  players: number;
  ids: string[];
  /** The share each won against everyone alike. */
  share: number[];
  /** How popular each is once the field has settled: a share. */
  popularity: number[];
  /** What each wins there. */
  worth: number[];
  /** What it wins there from the others. */
  worthAgainstOthers: number[];
  /** `viableBand` for so many players. */
  band: Aim;
  /** By the ids of `BALANCE`, and `spread`, the square of `counter`. It may fall below nothing: that is luck, and the ranges need it. */
  values: Values;
}

/** Counts who won from whom. Wars that nobody won say nothing. */
function count(wars: TableRecord[], ids: string[]): Tally {
  const place = new Map(ids.map((id, i) => [id, i]));
  const zeros = () => Array<number>(ids.length).fill(0);
  const tally: Tally = { sat: zeros(), won: zeros(), met: ids.map(zeros), beat: ids.map(zeros), groups: [] };
  const groups = new Map<string, Tally['groups'][number]>();
  for (const { seats, winner } of wars) {
    if (winner === null) continue;
    const winning = place.get(seats[winner])!; // whoever sits at a table is in the list
    const here = seats.map((id) => place.get(id)!);
    for (const a of here) {
      tally.sat[a]++;
      if (a === winning) tally.won[a]++;
      for (const b of here) {
        if (b === a) continue;
        tally.met[a][b]++;
        if (a === winning) tally.beat[a][b]++;
      }
    }
    const members = here.toSorted((a, b) => a - b);
    const group = groups.get(members.join()) ?? { members, wars: 0 };
    group.wars++;
    groups.set(members.join(), group);
  }
  tally.groups = [...groups.values()];
  return tally;
}

/**
 * How strong each is by itself: the chance to win is your strength as a share of all the strength at the table. Half a war won and half lost
 * against an average player stand in for what was never played.
 */
function strengthsOf({ won, groups }: Tally) {
  let strengths = won.map(() => 1);
  for (let round = 0; round < STRENGTH_ROUNDS; round++) {
    const divisors = strengths.map((strength) => 1 / (strength + 1));
    for (const { members, wars } of groups) {
      let all = 0;
      for (const member of members) all += strengths[member];
      for (const member of members) divisors[member] += wars / all;
    }
    strengths = divisors.map((divisor, i) => (won[i] + 0.5) / divisor);
  }
  return strengths;
}

/** What strengths and match-ups say of a mixture of strategies. */
interface Knowledge {
  players: number;
  strengths: number[];
  /** What strategy a wins with b at the table, by their strengths alone, and as it was played. */
  guess: (a: number, b: number) => number;
  matchups: Table;
}

/** Puts together what is known. A few wars say little, so they are mixed with what the strength of the two explains. */
function know(players: number, tally: Tally): Knowledge {
  const { beat, met } = tally;
  const strengths = strengthsOf(tally);
  const average = mean(strengths);
  const guess = (a: number, b: number) =>
    (players * strengths[a]) / (strengths[a] + strengths[b] + (players - 2) * average);
  const all = [...strengths.keys()];
  const matchups = all.map((a) =>
    all.map((b) =>
      a === b
        ? guess(a, a)
        : (players * beat[a][b] + GUESS_COUNTS * guess(a, b)) / (met[a][b] + GUESS_COUNTS),
    ),
  );
  return { players, strengths, guess, matchups };
}

/** What strategy `a` wins where the others at the table are drawn from a mixture. */
function worthIn(mixture: number[], a: number, { players, strengths, guess, matchups }: Knowledge) {
  if (players < 3) return sum(mixture.map((share, b) => share * matchups[a][b]));
  const usual = sum(mixture.map((share, b) => share * strengths[b]));
  const beyondStrength = sum(mixture.map((share, b) => share * (matchups[a][b] - guess(a, b))));
  return Math.max(
    0,
    (players * strengths[a]) / (strengths[a] + (players - 1) * usual) + (players - 1) * beyondStrength,
  );
}

/** Everyone keeps moving towards what wins against what the others play, until nobody moves. Returns how popular each is then. */
function settle(known: Knowledge) {
  const n = known.strengths.length;
  let mixture = Array<number>(n).fill(1 / n);
  for (let round = 0; round < SETTLING_ROUNDS; round++) {
    const pulls = mixture.map((_, a) => Math.exp(PULL * (worthIn(mixture, a, known) - 1)));
    const all = sum(pulls);
    const stride = round < LONG_STRIDES ? 0.2 : 0.05;
    mixture = mixture.map((share, a) => share + stride * (pulls[a] / all - share));
  }
  return mixture;
}

/** The mixture without one of its strategies. */
const without = (mixture: number[], a: number) =>
  mixture.map((share, b) => (b === a ? 0 : share / (1 - mixture[a])));

/** How far match-ups in duels stray from what the strength of the two explains, squared, less what luck alone would add. In points. */
function spreadOf({ met, beat }: Tally, { guess }: Knowledge) {
  const n = met.length;
  let total = 0;
  let pairs = 0;
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < a; b++) {
      const duels = met[a][b];
      if (duels <= 1) continue;
      const share = beat[a][b] / duels;
      total += (share - guess(a, b) / 2) ** 2 - ((share * (1 - share)) / (duels - 1)) * (1 - 2 / n);
      pairs++;
    }
  }
  return (1e4 * total) / Math.max(1, pairs);
}

/** How many equally popular strategies a mixture is worth: the exponential of its entropy. */
const equallyPopular = (mixture: number[]) =>
  Math.exp(-sum(mixture.map((share) => (share > 0 ? share * Math.log(share) : 0))));

/** Lets the field of these strategies settle, by the wars that were played between them. */
export function settleField(wars: TableRecord[], ids: string[]): SettledField {
  const players = wars[0]?.seats.length || 2;
  const tally = count(wars, ids);
  const { sat, won, met, beat } = tally;
  const known = know(players, tally);
  const popularity = settle(known);
  const worth = ids.map((_, a) => worthIn(popularity, a, known));
  // One that beats them all mostly meets itself in the end, and would look even.
  const worthAgainstOthers = ids.map((_, a) => worthIn(without(popularity, a), a, known));
  const band = viableBand(players);
  const values: Values = {
    viable: worth.filter((share) => share >= band[0]).length,
    real: equallyPopular(popularity),
    top: Math.max(...worthAgainstOthers),
  };
  if (players === 2) {
    values.spread = spreadOf(tally, known);
    values.counter = Math.sqrt(Math.max(0, values.spread));
  }
  const share = won.map((wins, i) => (sat[i] ? (players * wins) / sat[i] : 1));
  return { players, ids, share, sat, won, met, beat, popularity, worth, worthAgainstOthers, band, values };
}

/** A measure of the settled field. */
export interface BalanceMeasure {
  id: 'viable' | 'real' | 'top' | 'counter';
  name: string;
  unit: Unit;
  goal: Goal;
  aim: (players: number, strategies: number) => Aim;
}
export const BALANCE: BalanceMeasure[] = [
  // Plans that still win about an even share in the settled field.
  {
    id: 'viable',
    name: 'Viable strategies',
    unit: '',
    goal: 1,
    aim: (_, strategies) => [Math.ceil(strategies * 0.75), NO_LIMIT],
  },
  // How many equally popular plans that field is worth, as a count alone hides that everybody plays the same thing.
  {
    id: 'real',
    name: 'Real choices',
    unit: '',
    goal: 1,
    aim: (_, strategies) => [strategies * 0.6, NO_LIMIT],
  },
  {
    id: 'top',
    name: 'Best against the rest',
    unit: 'x',
    goal: -1,
    aim: (players) => [0, viableBand(players)[1]],
  },
  // How far match-ups stray from general strength. With none there is one ladder, and only its top matters.
  { id: 'counter', name: 'Counterplay', unit: 'pt', goal: 1, aim: () => [5, NO_LIMIT] },
];
