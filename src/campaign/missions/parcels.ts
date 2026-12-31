// Sign here: walk more wagons home than the Magpie.
import * as Sim from '../../sim.ts';
import type { MissionWar, Point, State } from '../../sim/types.ts';
import { endMission } from '../ending.ts';
import { lengthOf } from '../geometry.ts';
import { grove } from '../maps/landscape.ts';
import { addBase, addBarracks } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { dropCrate } from '../scripts/crates.ts';
import { flock } from '../scripts/flock.ts';
import { heist } from '../scripts/heist.ts';
import { FOE, ME } from '../seats.ts';
import { announce, speakOnce } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';

/** Whoever brings this many home first has won. */
const WAGONS_TO_WIN = 4;

const PLAYER_BASE: Point = [220, 720];
const MAGPIE_BASE: Point = [1390, 430];
const MAGPIE_BARRACKS: Point = [1420, 900];
/** Grey barracks, two on either side of the river. */
const FREE_BARRACKS: Point[] = [
  [250, 240],
  [560, 1030],
  [1060, 1050],
  [1090, 120],
];

/** Where wagons fall: the first two in this order, the others by chance. */
const LANDING_SPOTS: Point[] = [
  [610, 570],
  [1010, 560],
  [520, 250],
  [1010, 900],
  [660, 900],
  [1000, 230],
];
/** How many wagons fall in the order of the list. */
const PLANNED_WAGONS = 2;
/** The most wagons there are at a time. */
const WAGONS_AT_ONCE = 2;
/** A wagon falls at least this far from any other, in map units. */
const WAGONS_APART = 330;
/** When the first wagon comes, in seconds. */
const FIRST_WAGON_AT = 5;
/** Seconds to the next wagon, after the first of a pair and after the second. */
const SECONDS_WITHIN_A_PAIR = 14;
const SECONDS_BETWEEN_PAIRS = 24;

export const parcelsMission: MissionDefinition<'parcels'> = {
  id: 'parcels',
  push: 1,
  star: 'post',
  from: 'post',
  foe: 'magpie',
  tune: 'post',
  name: 'Sign here',
  task: `Get ${WAGONS_TO_WIN} wagons home before the Magpie does`,
  piece: 'wagon',
  quote: 'You know the Duchess? I send her letters back. No stamps. Now parcels are falling. Sign?',
  how: 'Too heavy to open. Stand by a wagon and your troops walk it home. Chase off a crew, and it is yours.',
  tip: 'Let the Magpie do the work: wait by the dots, and rob them near your side.',
  build(color, seed, push) {
    const s = blankMission(parcelsMission, 1600, 1150, color, seed, push);
    layTheLand(s);
    addBase(s, ME, ...PLAYER_BASE, 18);
    addBase(s, FOE, ...MAGPIE_BASE, 18 * push);
    addBarracks(s, Sim.NOBODY, FREE_BARRACKS);
    addBarracks(s, FOE, [MAGPIE_BARRACKS], 4 * push);
    Object.assign(s.mission, { n: 0, at: FIRST_WAGON_AT });
    return s;
  },
  step(s, dt, push) {
    if (s.t >= s.mission.at && s.drops.length < WAGONS_AT_ONCE) dropNextWagon(s);
    keepWagonsFromRotting(s);
    const [mine, theirs] = wagonsHome(s);
    tellTheStory(s, mine, theirs);
    heist(s, FOE, push);
    flock(s, push, { from: 1.5, most: 1, cap: 8 + s.day * 3 });
    if (mine >= WAGONS_TO_WIN) endMission(s, true);
    else if (theirs >= WAGONS_TO_WIN) {
      endMission(s, false, 'The Magpie signs for the last one. With your name.');
    }
  },
  goal(s) {
    const [mine, theirs] = wagonsHome(s);
    return {
      text: `Bring wagons home: ${mine} of ${WAGONS_TO_WIN}`,
      k: mine / WAGONS_TO_WIN,
      foe: theirs / WAGONS_TO_WIN,
      foeText: `Magpie: ${theirs} of ${WAGONS_TO_WIN}`,
    };
  },
  marks: () => [],
  won: ['post', 'All signed for. Funny, though. That is the wax on her letters.'],
};

/** Lays out the river down the middle with its two bridges, the hills and the woods. */
function layTheLand(s: State) {
  s.river = [
    [800, -90],
    [790, 80],
    [812, 250],
    [790, 420],
    [806, 600],
    [826, 780],
    [800, 950],
    [806, 1240],
  ];
  s.bridges = [
    [809, 330, 1, 0],
    [818, 800, 1, 0],
  ];
  s.hills = [
    [430, 420, 85],
    [1180, 740, 85],
  ];
  s.woods = [
    ...grove(600, 740, 45),
    ...grove(1010, 390, 45),
    ...grove(300, 1010, 45),
    ...grove(1320, 160, 45),
  ];
}

/** How many wagons each player has brought home. */
const wagonsHome = (s: MissionWar<'parcels'>) => s.players.map((player) => player.opened || 0);

/** Lets the next wagon fall. They come in pairs. */
function dropNextWagon(s: MissionWar<'parcels'>) {
  const notes = s.mission;
  const spot = notes.n < PLANNED_WAGONS ? LANDING_SPOTS[notes.n] : randomLandingSpot(s);
  dropCrate(s, 'wagon', spot);
  notes.last = spot;
  notes.n++;
  notes.at = s.t + (notes.n % 2 ? SECONDS_WITHIN_A_PAIR : SECONDS_BETWEEN_PAIRS);
}

/** Any of the spots that is away from other wagons, and not where the last one fell. */
function randomLandingSpot(s: MissionWar<'parcels'>): Point {
  const { last } = s.mission;
  const free = LANDING_SPOTS.filter(
    ([x, y]) =>
      !s.drops.some((wagon) => lengthOf(wagon.x - x, wagon.y - y) < WAGONS_APART) &&
      (x !== last?.[0] || y !== last?.[1]),
  );
  return free[Math.floor(Sim.rnd(s) * free.length)];
}

/** Nobody loses the Postmaster's parcels: one that lies there alone counts as only just left. */
function keepWagonsFromRotting(s: MissionWar<'parcels'>) {
  for (const wagon of s.drops) {
    if (wagon.capBy < 0 && s.t > wagon.at) wagon.left = s.t;
  }
}

/** What is said as wagons are walked home, `mine` by the player and `theirs` by the Magpie. */
function tellTheStory(s: MissionWar<'parcels'>, mine: number, theirs: number) {
  if (s.t > 3) speakOnce(s, 'hello', 'post', 'Fragile. That means do not.');
  if (s.drops.some((wagon) => wagon.had === FOE)) {
    speakOnce(s, 'horse', 'magpie', 'I am only minding it.', 'glad');
  }
  if (s.drops.some((wagon) => wagon.capBy === ME && wagon.cap >= 1)) {
    speakOnce(s, 'sign', 'post', 'Sign here. And here. And here.');
  }
  if (mine > 1) speakOnce(s, 'nice', 'post', 'A whole sack, every week. Rules are rules.');
  if (mine > 2) speakOnce(s, 'any', 'duchess', 'Any letters for me, dear? No? Never mind.');
  if (s.t > DAY) speakOnce(s, 'next', 'magpie', 'First the chair. Then her guard. Then the door.');
  if (theirs > 1) speakOnce(s, 'loss', 'post', 'That one was not addressed to you.', 'cross');
  if (theirs === WAGONS_TO_WIN - 1) {
    once(s, 'close', () => announce(s, 'The Magpie needs one more wagon', FOE, true));
  }
}
