// The wars that people played, from the stats database (worker/queries.sql says how to get them), by the same measures as those of the lab.
import type { LevelName } from '../../../src/ai/types.ts';
import {
  bootstrap,
  DAY,
  learnWeights,
  mean,
  median,
  quantile,
  tellStory,
  twist,
  type Aim,
  type Holdings,
  type OutlinedWar,
  type Story,
  type Unit,
  type Weights,
} from '../metrics.ts';
import { MEASURES } from '../metrics/measures.ts';
import { aimInWords, amount, indent, pad, range, verdict } from './words.ts';

/** A row of the table with wars, as the database gives it. Yes and no are 1 and 0. */
export interface StatRow {
  mode: string;
  level: string;
  rivals: number;
  won: number;
  /** They gave up. */
  gave: number;
  /** Null when they left before the end. */
  ended: number | null;
  /** How long it was in the time of the war, and in that of the person. */
  seconds: number;
  played: number;
  /** Seconds of dead air. */
  quiet: number;
  /** What everyone had at each dawn: days divided by `;`, players by `,` and numbers in base 36 by `.`, in the order of `Holdings`. */
  story: string | null;
  /** The morning cards, two letters a day: the one they took, and the other. */
  picks: string | null;
}
/** A row with its war as the lab keeps one, seen at each dawn only, with the person who sent it in seat 0. */
export interface RealWar extends OutlinedWar {
  row: StatRow;
}
interface ToldWar {
  war: RealWar;
  story: Story;
}

/** Fewer than this say too little to judge. */
const FEW = 12;

/** What everyone had at one dawn, or null if it was missed, or cut short. */
function readDawn(text: string, players: number): Holdings[] | null {
  const holdings = text.split(',').map((player) => player.split('.').map((digits) => parseInt(digits, 36)));
  const isWhole =
    holdings.length === players &&
    holdings.every((numbers) => numbers.length === 4 && numbers.every(Number.isFinite));
  return isWhole ? (holdings as Holdings[]) : null;
}

/** Reads a row. */
export function readRow(row: StatRow): RealWar {
  const players = row.rivals + 1;
  const samples: Holdings[][] = [];
  for (const dawn of (row.story || '').split(';')) {
    // One that is missing is taken to be as the last.
    const sample = readDawn(dawn, players) ?? samples.at(-1);
    if (sample) samples.push(sample);
  }
  const outAt = Array<number | null>(players).fill(null);
  if (!row.won) outAt[0] = row.seconds;
  let winner: number | null = 0;
  // Of a war that goes on without the person, nobody knows who won.
  if (!row.won) winner = players === 2 ? 1 : null;
  return { players, sampledEvery: DAY, samples, winner, minutes: row.seconds / 60, outAt, row };
}

/** The solo wars on a level in what the database gave, which may have put them inside something else. */
export function soloWars(file: unknown, level: LevelName): StatRow[] {
  const rows = (Array.isArray(file) && file[0]?.results) || file;
  return (rows as StatRow[]).filter((row) => row.mode === 'solo' && row.level === level && row.seconds > 0);
}

/** A line of the report: one number about some wars. */
interface Line {
  name: string;
  /** What is known of each. */
  values: number[];
  unit: Unit;
  aim?: Aim | null;
  /** What to make of them. The average, if nothing is said. */
  of?: (values: number[]) => number;
}

/** One line of the report: a measure, its value and its aim. */
function lineOf({ name, values, unit, aim, of = mean }: Line) {
  if (!values.length) return `        ${pad(name, 32)}-`;
  const value = of(values);
  const could = bootstrap([values], ([drawn]) => ({ value: of(drawn) })).value;
  let word = '      ';
  if (aim) word = values.length < FEW ? 'few?  ' : verdict(value, could, aim);
  return ` ${word} ${pad(name, 32)}${pad(amount(value, unit), 9)}${pad(range(could, unit), 14)}${pad(aim ? aimInWords(aim, unit) : '', 16)}${values.length}`;
}

/** 100 for yes, 0 for no, so that the average is a percentage. */
const percent = (answer: boolean | number) => 100 * Number(answer);
/** The aim that the scorecard of the lab has for this. */
const aimOf = (id: string, players: number) => MEASURES.find((measure) => measure.id === id)!.aim(players);

/** What wars are like for people. A loser leaves before the end, so length, doubt and comebacks come from wars they won. */
function warLines(told: ToldWar[], players: number): Line[] {
  const won = told.filter(({ war }) => war.row.won);
  const lost = told.filter(({ war }) => !war.row.won);
  const minutesWon = won.map(({ war }) => war.minutes);
  const swings = told.flatMap(({ story }) => story.swings);
  const aim = (id: string) => aimOf(id, players);
  const lines: Line[] = [
    { name: 'Typical war (won)', values: minutesWon, unit: 'min', aim: aim('length'), of: median },
    {
      name: 'Long war (won, 1 in 10)',
      values: minutesWon,
      unit: 'min',
      aim: aim('tail'),
      of: (minutes) => quantile(minutes, 0.9),
    },
    {
      name: 'Real minutes spent on a war',
      values: told.map(({ war }) => war.row.played / 60),
      unit: 'min',
      of: median,
    },
    {
      name: 'In doubt (won)',
      values: won.map(({ story }) => 100 * story.doubt!),
      unit: '%',
      aim: aim('doubt'),
    },
    {
      name: 'Days with a twist',
      values: swings.map((swing) => percent(swing >= twist(players))),
      unit: '%',
      aim: aim('twists'),
    },
    {
      name: 'Comebacks (won)',
      values: won.map(({ story }) => percent(story.isComeback!)),
      unit: '%',
      aim: aim('back'),
    },
    {
      name: 'Dead air',
      values: told.map(({ war }) => (100 * war.row.quiet) / war.row.seconds),
      unit: '%',
      aim: aim('quiet'),
    },
    {
      name: 'Hopeless (lost)',
      values: lost.map(({ story }) => story.hopeless[0]),
      unit: 's',
      aim: aim('lost'),
    },
  ];
  if (players > 2) {
    lines.push({
      name: 'Out before Day 4',
      values: told.map(({ war }) => percent(!war.row.won && war.row.seconds < 3 * DAY)),
      unit: '%',
      aim: aim('early'),
    });
  }
  return lines;
}

/** How wars end for people. */
function endingLines(rows: StatRow[]): Line[] {
  const finished = rows.filter((row) => row.ended !== null);
  const left = rows.filter((row) => row.ended === null);
  return [
    { name: 'Won', values: finished.map((row) => percent(row.won)), unit: '%' },
    { name: 'Conceded', values: finished.map((row) => percent(row.gave)), unit: '%' },
    { name: 'Left unfinished', values: rows.map((row) => percent(row.ended === null)), unit: '%' },
    { name: 'Day they left on', values: left.map((row) => row.seconds / DAY + 1), unit: '', of: median },
  ];
}

const CARDS: Record<string, string> = { b: 'barracks', c: 'castle', w: 'walls', s: 'airstrike' };

/** How often each card is taken when it is offered. */
function cardsLine(rows: StatRow[]) {
  const mornings = rows.flatMap((row) => (row.picks || '').match(/../g) ?? []);
  const shares = Object.entries(CARDS).map(([letter, name]) => {
    const offered = mornings.join('').split(letter).length - 1;
    const taken = mornings.filter((morning) => morning[0] === letter).length;
    return `${name} ${offered ? `${Math.round((100 * taken) / offered)}%` : '-'}`;
  });
  return `        cards taken when offered: ${shares.join(', ')}`;
}

/**
 * The report on the solo wars with this many players. `simulated`: wars between computers, which there are enough of to learn from what the
 * chances to win are.
 */
export function realWarsReport(rows: StatRow[], simulated: OutlinedWar[], level: string): string {
  const players = rows[0].rivals + 1;
  const weights: Weights = learnWeights(simulated);
  const finished = rows.filter((row) => row.ended !== null);
  const told = finished.map(readRow).map((war): ToldWar => ({ war, story: tellStory(war, weights) }));
  const won = finished.filter((row) => row.won).length;
  return [
    `\n${players} players, ${level}, real solo wars: ${won} won, ${finished.length - won} lost, ${rows.length - finished.length} left unfinished`,
    `${indent(40)}now      could be      aim             from`,
    ...[...warLines(told, players), ...endingLines(rows)].map(lineOf),
    cardsLine(finished),
  ].join('\n');
}
