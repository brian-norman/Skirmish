// Looks for better numbers for the computer by itself: tries one change to a level at a time against the level as it is, and keeps what clearly wins more.
//   node tools/lab/tune.ts [hard] [--minutes 10] [--players 2,4] [--only guard,share] [--set hard.nerve=1.1,...]
// Prints what to put in LEVELS (ai.ts) and changes no file. --set starts from other numbers, such as the last run's. A stronger computer is not always a better
// game: judge what it finds with lab.ts before keeping it (.claude/skills/improve-sim).
import { compareMaps, judge, otherVersion, type Judgement } from './brains/comparing.ts';
import type { MapResult } from './brains/one-table.ts';
import { listOf, takeOption } from './options.ts';
import * as AI from '../../src/ai.ts';

/** A number of the computer, or a habit it has or not. */
type Value = number | boolean;
/** The numbers of a level by their name, such as `nerve` or `want.castle`. */
type Numbers = Record<string, Value>;
type Change = [name: string, value: Value];

/** How quick and how different they are is a matter of difficulty and fun, not of strength. */
const NOT_TUNED = new Set(['think', 'temper', 'mission', 'firstRaid', 'aim']);
/** These are shares, so more than 1 means nothing. */
const SHARES = ['share', 'loot', 'mass'];
/** A race: a few maps for everyone, more only for those who may still turn out well. */
const HEATS = [32, 64, 128];
/** How many standard errors above an even table a change must be to stay in the race, and to be kept. */
const STILL_HOPEFUL = 0.6;
const CLEARLY_BETTER = 2.2;

const args = process.argv.slice(2);
const minutes = +takeOption(args, 'minutes', '10');
const tableSizes = takeOption(args, 'players', '2,4').split(',').map(Number);
const only = listOf(takeOption(args, 'only', ''));
const startFrom = listOf(takeOption(args, 'set', ''));
const level = args[0] || 'hard';

const began = Date.now();
/** How long there is still to try things. */
const secondsLeft = () => minutes * 60 - (Date.now() - began) / 1000;

/** The numbers of the level that can be tuned, with what --set says. */
function numbersToTune() {
  const numbers: Numbers = {};
  for (const [name, value] of Object.entries(AI.LEVELS[level])) {
    // One that is undefined takes a limit away, and there is no number to try others for.
    if (NOT_TUNED.has(name) || value === undefined) continue;
    if (typeof value === 'object') {
      for (const inner in value) if (value[inner] !== undefined) numbers[`${name}.${inner}`] = value[inner];
    } else numbers[name] = value;
  }
  for (const setting of startFrom) {
    const [name, value] = setting.split('=');
    numbers[name.replace(`${level}.`, '')] = JSON.parse(value);
  }
  return numbers;
}

/** The values to try next for a number: a step down and a step up. */
function stepsFrom(name: string, value: Value): Value[] {
  if (typeof value === 'boolean') return [!value];
  if (name.startsWith('want')) return [value - 0.7, value + 0.7];
  if (value === 0) return [name === 'mass' ? 0.4 : 1];
  const isCount = Number.isInteger(value) && value > 2;
  return [value * 0.7, value * 1.35]
    .map((next) => (isCount ? Math.round(next) : +next.toFixed(2)))
    .filter((next) => next !== value && !(SHARES.includes(name) && next > 1));
}

/** The values to try in place of this one. */
const changesFrom = (name: string, value: Value) =>
  stepsFrom(name, value).map((next): Change => [name, next]);

/** The numbers as --set takes them. */
const asSettings = (numbers: Numbers) =>
  Object.entries(numbers).map(
    ([name, value]) =>
      `${level}.${name}=${JSON.stringify(typeof value === 'number' ? +value.toFixed(2) : value)}`,
  );

/** How many standard errors better than an even table, over tables of every size: the more certain of them count for more. */
function certainty(judgements: Judgement[]) {
  const weightOf = ({ error }: Judgement) => 1 / Math.max(1e-9, error * error);
  const sum = judgements.reduce((total, one) => total + one.gain * weightOf(one), 0);
  return sum / Math.sqrt(judgements.reduce((total, one) => total + weightOf(one), 0));
}

/** Races numbers with one change against the numbers as they are. `firstMap` is the first that has not been played on. */
async function race(numbers: Numbers, [name, value]: Change, oldFolder: string, firstMap: number) {
  const oldSettings = asSettings(numbers);
  const newSettings = asSettings({ ...numbers, [name]: value });
  const results: MapResult[][] = tableSizes.map(() => []);
  let nextMap = firstMap;
  let score = 0;
  let shares = '';
  for (const maps of HEATS) {
    for (const [i, players] of tableSizes.entries()) {
      const range = { from: nextMap, to: nextMap + (players > 2 ? maps / 2 : maps) };
      results[i].push(...(await compareMaps({ players, level, newSettings, oldSettings, oldFolder }, range)));
    }
    nextMap += maps;
    const judgements = results.map(judge);
    score = certainty(judgements);
    shares = tableSizes.map((players, i) => `${players}: ${judgements[i].share.toFixed(2)}×`).join('  ');
    if (score < STILL_HOPEFUL || judgements.some(({ share, margin }) => share + margin < 1)) break;
  }
  // Only who came through the first two heats has played this many.
  return { isBetter: score > CLEARLY_BETTER && results[0].length > 100, score, shares, nextMap };
}

/** Tries changes until the time is up, and prints what is worth keeping. */
async function main() {
  const numbers = numbersToTune();
  const old = otherVersion('now');
  const kept: string[] = [];
  let queue = Object.keys(numbers)
    .filter((name) => !only.length || only.includes(name))
    .flatMap((name) => changesFrom(name, numbers[name]));
  // Fresh maps every time, so nothing is chosen for suiting one map.
  let firstMap = 0;
  while (queue.length && secondsLeft() > 0) {
    const change = queue.shift()!; // it is not empty
    const [name, value] = change;
    const { isBetter, score, shares, nextMap } = await race(numbers, change, old.folder, firstMap);
    firstMap = nextMap;
    console.log(
      `${isBetter ? 'KEEP' : '    '} ${name} ${numbers[name]} → ${value}   ${shares}   (${score.toFixed(1)})`,
    );
    if (!isBetter) continue;
    numbers[name] = value;
    kept.push(`${name}=${value}`);
    queue = queue.filter(([other]) => other !== name);
    // And perhaps further the same way.
    if (typeof value !== 'boolean') queue.push(...changesFrom(name, value));
  }
  old.drop();
  console.log(
    kept.length
      ? `\nkept: ${kept.join(', ')}\n--set ${asSettings(numbers).join(',')}`
      : '\nnothing beats what is there',
  );
  if (queue.length) console.log(`out of time with ${queue.length} left to try`);
}

await main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
