// Is every temper (TEMPERS in ai.ts) a real somebody? Each must win its share, and play so differently that a person could tell.
//   node tools/lab/cast.ts [players, 4] [wars, 160] [level, normal] [raider.guard=0.5,warlord.likes.base=2, to try other numbers]
// Under each temper: how far it is from the average of all, in the usual gaps between equal computers (USUAL in metrics.ts). Beyond 0.5 somebody would notice.
// test/wars/cast.test.ts asks the same, and fails if one of them is nobody.
import { farm, isHand, work } from './farm.ts';
import {
  mean,
  rangeOfWins,
  STEP,
  TELLING_TRAITS,
  USUAL,
  type Aim,
  type Deeds,
  type Range,
} from './metrics.ts';
import { listOf } from './options.ts';
import { playWhile } from './playing.ts';
import { TRAITS, Watcher } from './strategies.ts';
import * as AI from '../../src/ai.ts';
import * as Sim from '../../src/sim.ts';

const LAST_DAY = 25;
const STEPS_PER_SECOND = 30;
/** From here on a trait is worth a word, and from here on somebody would notice it. */
const WORTH_A_WORD = 0.25;
const NOTICEABLE = 0.5;

/** A war to play. */
interface Job {
  index: number;
  players: number;
  level: string;
}
/** How one player did in it. */
interface Performance {
  temper: string | undefined;
  hasWon: boolean;
  deeds: Deeds;
}
/** What to make of a temper. */
export interface JudgedTemper {
  who: string;
  /** It wins its share, and is somebody. */
  good: boolean;
  /** That in words. */
  line: string;
}
interface Settings {
  players?: number;
  wars?: number;
  level?: string;
  /** What the processes that play are started with, so that they try the same numbers. */
  args?: string[];
}
type TellingTrait = (typeof TELLING_TRAITS)[number];

/** Reads a value of --set: a number, or yes or no. */
function readValue(text: string) {
  if (text === 'true' || text === 'false') return text === 'true';
  return +text;
}

/** Gives tempers other numbers. They may say something about what they have not mentioned so far. */
function tryNumbers(settings: string[]) {
  for (const setting of settings) {
    const [name, value] = setting.split('=');
    const keys = name.split('.');
    const last = keys.pop()!; // there is always one
    let owner = AI.TEMPERS as Record<string, unknown>;
    for (const key of keys) owner = (owner[key] ||= {}) as Record<string, unknown>;
    owner[last] = readValue(value);
  }
}

/** Plays one war of the cast. */
function play({ index, players, level }: Job): Performance[] {
  const s = Sim.create({ players, seed: 4000 + index * 41, human: false });
  const watcher = new Watcher(Sim, s);
  const afterStep = () => {
    for (const event of s.ev) watcher.event(event);
    if (s.n % (STEPS_PER_SECOND * STEP) === 0) watcher.look();
  };
  playWhile(s, () => s.day < LAST_DAY, { level, afterStep });
  return watcher
    .deeds()
    .map((deeds, seat) => ({ temper: s.players[seat].temper, hasWon: s.over === seat, deeds }));
}

/** What share of the wins a temper should have, as a multiple of an even one. */
const aimFor = (players: number): Aim => (players < 3 ? [0.8, 1.2] : [0.6, 1.5]);

/** Each temper that played: whether it wins its share and is somebody, and a line that says so. */
export async function judgeCast({ players = 4, wars = 160, level = 'normal', args = [] }: Settings = {}) {
  const jobs = Array.from({ length: wars }, (_, index): Job => ({ index, players, level }));
  const all = (await farm<Job, Performance[]>(import.meta.filename, jobs, { args })).flat();
  return Object.keys(AI.TEMPERS).flatMap((who) => {
    const mine = all.filter(({ temper }) => temper === who);
    return mine.length ? [judgeTemper(who, mine, all, players)] : [];
  });
}

/** How far some players are from all of them in one trait, in usual gaps. */
function gapIn(trait: TellingTrait, mine: Performance[], all: Performance[]) {
  const average = (some: Performance[]) => mean(some.map(({ deeds }) => deeds[trait]!)); // nobody lacks a telling one
  return (average(mine) - average(all)) / USUAL[trait];
}

/** Does this temper win its share, and is it recognisable? */
function judgeTemper(who: string, mine: Performance[], all: Performance[], players: number): JudgedTemper {
  const won = mine.filter(({ hasWon }) => hasWon).length;
  const [least, most] = rangeOfWins(won, mine.length).map((percent) => (percent / 100) * players) as Range;
  const traits = TELLING_TRAITS.map((trait) => ({ trait, gap: gapIn(trait, mine, all) }))
    .filter(({ gap }) => Math.abs(gap) >= WORTH_A_WORD)
    .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  const [fewest, highest] = aimFor(players);
  const winsItsShare = !(most < fewest || least > highest);
  const isSomebody = traits.some(({ gap }) => Math.abs(gap) >= NOTICEABLE);
  const inWords = traits.map(
    ({ trait, gap }) => `${gap > 0 ? '+' : '−'}${Math.abs(gap).toFixed(1)} ${TRAITS[trait]}`,
  );
  const share = ((won / mine.length) * players).toFixed(2);
  return {
    who,
    good: winsItsShare && isSomebody,
    line: `${who.padEnd(9)}${share}× (${least.toFixed(2)}–${most.toFixed(2)})   ${inWords.join(', ') || 'nobody could tell it from the others'}`,
  };
}

/** Judges the tempers as the command line asks, and prints it. */
async function report(args: string[], numbers: string) {
  const players = +args[0] || 4;
  const wars = +args[1] || 160;
  const level = args[2]?.includes('=') ? 'normal' : args[2] || 'normal';
  const cast = await judgeCast({ players, wars, level, args });
  console.log(
    `${players} players, ${level}, ${wars} wars${numbers && `, ${numbers}`}. An even share is 1.00×, the aim 0.6–1.5×${players < 3 ? ' (0.8–1.2 in a duel)' : ''}`,
  );
  for (const { good, line } of cast) console.log(good ? 'ok  ' : 'FAIL', line);
  if (cast.some(({ good }) => !good)) process.exitCode = 1;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const numbers = args.find((arg) => arg.includes('=')) || '';
  tryNumbers(listOf(numbers));
  if (isHand) work(play);
  else await report(args, numbers);
}
