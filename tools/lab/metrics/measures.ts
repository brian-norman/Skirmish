// What makes a war short, dramatic and fair, each as a number with an aim.
import { mean, median, quantile, sum } from './averages.ts';
import type { Values } from './certainty.ts';
import { DAY, type Deeds, type Trait, type WarRecord } from './records.ts';
import { tellStory, type Story } from './story.ts';
import { learnWeights, type Weights } from './win-chances.ts';

/** The least and the most something should be. */
export type Aim = [least: number, most: number];
/** Which way is better: more, less, or anywhere inside the aim. */
export type Goal = 1 | -1 | 0;
/** What a number counts. `x` is times as many, `pt` percentage points. */
export type Unit = 'min' | 'x' | '%' | 's' | 'pt' | '';

/** An aim that has no upper end says this. */
export const NO_LIMIT = 99;

export interface Measure {
  group: 'Short' | 'Dramatic' | 'Fair';
  id: string;
  name: string;
  unit: Unit;
  goal: Goal;
  /** It means nothing with fewer players. */
  fewestPlayers?: number;
  aim: (players: number) => Aim;
  of: (wars: WarRecord[], stories: Story[]) => number;
}

/** How far a win chance must move in a day to count: 15 points, less in big wars, where an even chance is smaller to begin with. */
export const twist = (players: number) => Math.min(0.15, 0.6 / players);

/** How many minutes a typical war should take, by the number of players. */
const LENGTHS: Record<number, Aim> = {
  2: [2.5, 5],
  3: [3.5, 6.5],
  4: [4.5, 8],
  5: [5.5, 9],
  6: [6.5, 10],
  7: [7, 11],
  8: [7.5, 12],
};

/** How long each war took. */
const minutesOf = (wars: WarRecord[]) => wars.map((war) => war.minutes);
/** How often the answer is yes, in percent. */
const percentOf = (answers: boolean[]) => 100 * mean(answers.map(Number));
/** Is there a value at all? */
const isKnown = <Value>(value: Value | null): value is Value => value !== null;

export const MEASURES: Measure[] = [
  // Minutes at normal speed, on maps that grow with the players. Never drop a war for being slow, or every answer looks shorter than it is.
  {
    group: 'Short',
    id: 'length',
    name: 'Typical war',
    unit: 'min',
    goal: 0,
    aim: (players) => LENGTHS[players],
    of: (wars) => median(minutesOf(wars)),
  },
  {
    group: 'Short',
    id: 'tail',
    name: 'Long war (1 in 10)',
    unit: 'min',
    goal: -1,
    aim: (players) => [0, LENGTHS[players][1] * 1.5],
    of: (wars) => quantile(minutesOf(wars), 0.9),
  },
  {
    group: 'Short',
    id: 'far',
    name: 'Big maps against small',
    unit: 'x',
    goal: -1,
    aim: () => [0, 1.35],
    of: (wars) => {
      const byDistance = [...wars].sort((a, b) => a.walk - b.walk || a.seed - b.seed);
      const third = Math.max(1, Math.floor(byDistance.length / 3));
      return median(minutesOf(byDistance.slice(-third))) / median(minutesOf(byDistance.slice(0, third)));
    },
  },
  // How far into the war the winner's chance was last below SURE. After that everyone is going through the motions.
  {
    group: 'Dramatic',
    id: 'doubt',
    name: 'In doubt',
    unit: '%',
    goal: 1,
    aim: (players) => [players < 3 ? 50 : 60, 85],
    of: (_, stories) => 100 * mean(stories.map((story) => story.doubt).filter(isKnown)),
  },
  // Full days in which somebody's chance moved by `twist` or more from dawn to dawn. A flat middle shows up here.
  {
    group: 'Dramatic',
    id: 'twists',
    name: 'Days with a twist',
    unit: '%',
    goal: 1,
    aim: () => [50, 100],
    of: (wars, stories) => {
      const swings = stories.flatMap((story) => story.swings);
      const twists = swings.filter((swing) => swing >= twist(wars[0].players));
      return (100 * twists.length) / Math.max(1, swings.length);
    },
  },
  // How often somebody new becomes the likeliest winner, by 10 points or more. The story has turns.
  {
    group: 'Dramatic',
    id: 'leads',
    name: 'Changes of favourite',
    unit: '',
    goal: 1,
    aim: (players) => [players < 3 ? 1 : 2, NO_LIMIT],
    of: (_, stories) => mean(stories.map((story) => story.leads)),
  },
  // Wars whose winner once had, after the first day, less than half an even chance. Too few: falling behind is the end. Too many: the opening does not matter.
  {
    group: 'Dramatic',
    id: 'back',
    name: 'Comebacks',
    unit: '%',
    goal: 0,
    aim: (players) => (players < 3 ? [10, 30] : [15, 40]),
    of: (_, stories) => percentOf(stories.map((story) => story.isComeback).filter(isKnown)),
  },
  // Share of players' time in stretches of 15 seconds or more with no fight, loss, takeover or crate. Boredom.
  {
    group: 'Dramatic',
    id: 'quiet',
    name: 'Dead air',
    unit: '%',
    goal: -1,
    aim: () => [0, 5],
    of: (wars) => {
      const played = wars.map((war) => sum(war.outAt.map((second) => second ?? war.minutes * 60)));
      return (100 * sum(wars.map((war) => sum(war.quiet)))) / sum(played);
    },
  },
  // Seconds a loser plays on after their chance fell for good below a fifth of an even one. Losing is fine, waiting to lose is not.
  {
    group: 'Dramatic',
    id: 'lost',
    name: 'Hopeless',
    unit: 's',
    goal: -1,
    aim: () => [0, DAY],
    of: (_, stories) => mean(stories.flatMap((story) => story.hopeless)),
  },
  // How differently two players at one table play (see `gapAtTable`). 1 is the gap that luck makes between equal computers. Every war should have its own cast.
  {
    group: 'Dramatic',
    id: 'apart',
    name: 'Rivals apart',
    unit: 'x',
    goal: 1,
    aim: () => [1.15, NO_LIMIT],
    of: (wars) => mean(wars.map((war) => gapAtTable(war.deeds!))), // `measure` leaves it out when there are none
  },
  {
    group: 'Fair',
    id: 'early',
    name: 'Out before Day 4',
    unit: '%',
    goal: -1,
    fewestPlayers: 3,
    aim: () => [0, 5],
    of: (wars) =>
      percentOf(wars.flatMap((war) => war.outAt.map((second) => second !== null && second < 3 * DAY))),
  },
  {
    group: 'Fair',
    id: 'stuck',
    name: 'Never ends',
    unit: '%',
    goal: -1,
    aim: () => [0, 1],
    of: (wars) => percentOf(wars.map((war) => war.winner === null)),
  },
];

/** The spread of each trait among computers that were all alike. */
export const USUAL = {
  first: 2.58,
  abroad: 5.29,
  barracks: 0.18,
  castles: 0.13,
  walls: 1.41,
  strikes: 0.16,
  crates: 0.34,
  outposts: 1.15,
  bases: 1.59,
  woods: 1.9,
  fronts: 0.71,
} satisfies Partial<Record<Trait, number>>;
/** The traits that tell players apart. Nobody lacks one of these. */
export const TELLING_TRAITS = Object.keys(USUAL) as (keyof typeof USUAL)[];
/** The gap that luck alone makes among those computers. */
const GAP_BY_LUCK = 1.34;

/**
 * How differently the players at one table play: the usual gap between two of them over how often they do what, against the gap that luck
 * alone makes between equal computers.
 */
export function gapAtTable(deeds: Deeds[]) {
  let total = 0;
  let pairs = 0;
  deeds.forEach((mine, i) => {
    for (const theirs of deeds.slice(0, i)) {
      const gaps = TELLING_TRAITS.map((trait) => ((mine[trait]! - theirs[trait]!) / USUAL[trait]) ** 2);
      total += Math.sqrt(mean(gaps));
      pairs++;
    }
  });
  return total / pairs / GAP_BY_LUCK;
}

/** All that can be said of some wars with the same number of players. */
export interface Measured {
  /** By the ids of `MEASURES`, without those that mean nothing here. */
  values: Values;
  stories: Story[];
  weights: Weights;
}

/** Measures some wars. `start`: weights that are about right, which saves time. */
export function measure(wars: WarRecord[], start?: Weights): Measured {
  const weights = learnWeights(wars, start);
  const stories = wars.map((war) => tellStory(war, weights));
  const [{ players, deeds }] = wars;
  const values: Values = {};
  for (const { id, fewestPlayers = 0, of } of MEASURES) {
    if (players < fewestPlayers || (id === 'apart' && !deeds)) continue;
    values[id] = of(wars, stories);
  }
  return { values, stories, weights };
}
