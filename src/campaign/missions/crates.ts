// Finders keepers: open more crates than the Magpie.
import * as Sim from '../../sim.ts';
import type { CrateKind, MissionWar, Point } from '../../sim/types.ts';
import { endMission } from '../ending.ts';
import { lengthOf } from '../geometry.ts';
import { grove } from '../maps/landscape.ts';
import { addBarracks, addBase } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { dropCrate } from '../scripts/crates.ts';
import { flock } from '../scripts/flock.ts';
import { FOE, ME } from '../seats.ts';
import { announce, speakOnce } from '../speech.ts';
import type { MissionDefinition } from '../types.ts';

/** Whoever opens this many first has won. */
const CRATES_TO_WIN = 7;

const PLAYER_BASE: Point = [210, 600];
const MAGPIE_BASE: Point = [1290, 450];
/** How many troops each side starts with, the Magpie's times `push`. */
const STARTING_TROOPS = 16;
/** Grey barracks, for whoever comes first. */
const FREE_BARRACKS: Point[] = [
  [330, 250],
  [560, 900],
  [1170, 800],
  [940, 170],
];

/** Where crates fall: the first three in this order, the others by chance. */
const LANDING_SPOTS: Point[] = [
  [620, 420],
  [890, 640],
  [560, 690],
  [960, 400],
  [760, 300],
  [745, 760],
  [1080, 590],
  [420, 470],
];
/** How many crates fall in the order of the list. */
const PLANNED_CRATES = 3;
/** What is in the crates, over and over in this order. */
const CONTENTS: CrateKind[] = ['reinforce', 'rush', 'strike', 'reinforce', 'turncoat', 'rush'];
/** The most crates there are at a time. */
const CRATES_AT_ONCE = 2;
/** A crate falls at least this far from any other, in map units. */
const CRATES_APART = 330;
/** When the first crate comes, in seconds. */
const FIRST_CRATE_AT = 6;
/** Seconds from one crate to the next, and to the second of a pair. */
const SECONDS_BETWEEN_CRATES = 19;
const SECONDS_WITHIN_A_PAIR = 3;

export const cratesMission: MissionDefinition<'crates'> = {
  id: 'crates',
  push: 0.6,
  from: 'duchess',
  foe: 'magpie',
  name: 'Finders keepers',
  task: `Open ${CRATES_TO_WIN} crates before the Magpie`,
  quote:
    'Welcome, my dear! The house is yours, for as long as you like. Would you fetch me those crates, before that bird does?',
  how: 'Stand in the ring until the dial fills. Set off while the crate is still in the air.',
  tip: 'Only the crate matters. Send everyone near it at once, and be there when it lands.',
  build(color, seed, push) {
    const s = blankMission(cratesMission, 1500, 1050, color, seed, push);
    s.hills = [[750, 525, 105]];
    s.woods = [...grove(500, 215, 50), ...grove(1010, 850, 50), ...grove(330, 900, 42)];
    addBase(s, ME, ...PLAYER_BASE, STARTING_TROOPS);
    addBase(s, FOE, ...MAGPIE_BASE, STARTING_TROOPS * push);
    addBarracks(s, Sim.NOBODY, FREE_BARRACKS);
    Object.assign(s.mission, { n: 0, at: FIRST_CRATE_AT });
    return s;
  },
  step(s, dt, push) {
    if (s.t >= s.mission.at && s.drops.length < CRATES_AT_ONCE) dropNextCrate(s);
    const [mine, theirs] = cratesOpened(s);
    tellTheStory(s, mine, theirs);
    flock(s, push, { from: 2 });
    if (mine >= CRATES_TO_WIN) endMission(s, true);
    else if (theirs >= CRATES_TO_WIN) endMission(s, false, 'The Magpie skips off with the last crate.');
  },
  goal(s) {
    const [mine, theirs] = cratesOpened(s);
    return {
      text: `Open ${CRATES_TO_WIN} crates: ${mine} of ${CRATES_TO_WIN}`,
      k: mine / CRATES_TO_WIN,
      foe: theirs / CRATES_TO_WIN,
      foeText: `Magpie: ${theirs} of ${CRATES_TO_WIN}`,
    };
  },
  marks: () => [],
  won: ['magpie', "I didn't want it anyway. Ever wonder who drops them?", 'cross'],
};

/** How many crates each player has opened. */
const cratesOpened = (s: MissionWar<'crates'>) => s.players.map((player) => player.opened || 0);

/** Lets the next crate fall. The first few always fall in the same places, two at a time later on. */
function dropNextCrate(s: MissionWar<'crates'>) {
  const notes = s.mission;
  const spot = notes.n < PLANNED_CRATES ? LANDING_SPOTS[notes.n] : randomLandingSpot(s);
  dropCrate(s, CONTENTS[notes.n % CONTENTS.length], spot);
  notes.last = spot;
  notes.n++;
  const secondOfPairIsNext = notes.n > PLANNED_CRATES && notes.n % 2;
  notes.at = s.t + (secondOfPairIsNext ? SECONDS_WITHIN_A_PAIR : SECONDS_BETWEEN_CRATES);
}

/** Any of the spots that is away from other crates, and not where the last one fell. */
function randomLandingSpot(s: MissionWar<'crates'>): Point {
  const { last } = s.mission;
  const free = LANDING_SPOTS.filter(
    ([x, y]) =>
      !s.drops.some((drop) => lengthOf(drop.x - x, drop.y - y) < CRATES_APART) &&
      (x !== last?.[0] || y !== last?.[1]),
  );
  return free[Math.floor(Sim.rnd(s) * free.length)];
}

/** What is said as the crates are opened, `mine` by the player and `theirs` by the Magpie. Times are in seconds. */
function tellTheStory(s: MissionWar<'crates'>, mine: number, theirs: number) {
  if (s.t > 3) speakOnce(s, 'cake', 'duchess', 'There is a cake on your doorstep, dear.', 'glad');
  if (s.t > 40) speakOnce(s, 'stair', 'magpie', 'Nice house. Does the stair still squeak?');
  if (theirs) speakOnce(s, 'first', 'magpie', 'Finders keepers.', 'glad');
  if (mine >= 2) speakOnce(s, 'two', 'duchess', 'Oh, beautifully done, dear!', 'glad');
  if (mine >= 3) speakOnce(s, 'three', 'magpie', 'You are meant to let me have some.', 'cross');
  if (mine >= 5) speakOnce(s, 'five', 'duchess', 'I do love watching you all share.', 'glad');
  if (theirs === CRATES_TO_WIN - 1) {
    once(s, 'close', () => announce(s, 'The Magpie needs one more crate', FOE, true));
  }
}
