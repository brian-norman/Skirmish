// The pantry: open the Duchess's stashes of crates before they are moved.
import * as Sim from '../../sim.ts';
import { ally, atan2 } from '../../sim.ts';
import type { CrateKind, Drop, MissionWar, Point, State } from '../../sim/types.ts';
import { nameTags } from '../costumes.ts';
import { endMission } from '../ending.ts';
import { lengthOf, FULL_CIRCLE } from '../geometry.ts';
import { grove } from '../maps/landscape.ts';
import { wallArc, addBase, addCrowd, addBarracks, addWalls } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { carryOff, dropCrate } from '../scripts/crates.ts';
import { flock } from '../scripts/flock.ts';
import { raid } from '../scripts/marches.ts';
import { FOE, ME, FIRST_PAL } from '../seats.ts';
import { announce, speakOnce } from '../speech.ts';
import { DAY } from '../time.ts';
import type { March, MissionDefinition } from '../types.ts';
import { daysLeft, plural } from '../wording.ts';

/** Where the stashes are. */
const STASHES: Point[] = [
  [1250, 330],
  [1180, 830],
  [1330, 560],
  [1480, 1040],
  [1690, 250],
  [1790, 860],
];
/** What is in each of them. */
const STASH_CONTENTS: CrateKind[] = ['reinforce', 'strike', 'rush', 'reinforce', 'turncoat', 'strike'];
/** The wall round a stash: how far from it, and how many degrees to either side of the way to the player's base. */
const STASH_WALL_RADIUS = 92;
const STASH_WALL_REACH = 85;

/** The day on which the pantry is moved: the second Monday, as 0 is the first. */
const DEADLINE = 7;

/** Once so few stashes are left, one of them goes on a cart. */
const STASHES_WHEN_CART_SETS_OUT = 3;
/** How many walk the cart, times `push`. */
const CART_BAND = 16;
/** The places that the cart with one of the last stashes goes round and round. */
const CART_ROUND: Point[] = [
  [1250, 170],
  [1000, 420],
  [1010, 740],
  [1060, 1200],
  [1590, 1200],
  [1820, 700],
  [1560, 130],
];

/** What else falls, twice a day near the river: what is in it and where, each over and over in this order. */
const LOOSE_CRATES: CrateKind[] = ['rush', 'strike', 'reinforce'];
const LOOSE_CRATE_SPOTS: Point[] = [
  [700, 860],
  [740, 470],
  [960, 720],
  [700, 200],
  [1050, 420],
];
/** How much earlier than midnight and noon they fall, in half days: just before dawn and just before dusk. */
const HALF_DAY_LEAD = 0.55;

const PLAYER_BASE: Point = [240, 620];
const MAJOR_BASE: Point = [1600, 600];
const MAGPIE_BASE: Point = [420, 1110];
const MAJOR_CASTLES: Point[] = [
  [1420, 480],
  [1640, 980],
];
const MAJOR_BARRACKS: Point[] = [
  [1440, 200],
  [1740, 1120],
  [1800, 520],
];
/** Grey barracks on the player's side of the river. */
const FREE_BARRACKS: Point[] = [
  [300, 260],
  [660, 640],
  [690, 1010],
];
/** Where the Major's marches gather. */
const MARCH_MEETS: Point = [1180, 600];
/** Whoever stands this near to a stash guards it, and does not march, in map units. */
const STASH_GUARD_RADIUS = 110;

/** For how many seconds the stashes are ringed and named at the start. */
const RINGS_SHOWN = 8;
/** The ring round a stash. */
const STASH_RING = 66;

export const pantryMission: MissionDefinition<'pantry'> = {
  id: 'pantry',
  push: 1.6,
  star: 'magpie',
  from: 'magpie',
  foe: 'major',
  pals: ['magpie'],
  name: 'The pantry',
  task: "Empty the Duchess's pantry before Monday",
  piece: 'jar',
  look: (s, thing) => thing.own === FOE && (thing.id === s.mission.run ? 'cart' : 'jar'),
  quote: 'I used to dust in there. There is one door she never let me open.',
  how: `Open all ${STASHES.length} stashes. The Major marches out at noon, which is a good time to call.`,
  tip: 'One stash at a time, with everyone. Walk round to the side with no wall.',
  build(color, seed, push) {
    const s = blankMission(pantryMission, 1900, 1300, color, seed, push);
    layTheLand(s);
    addBase(s, ME, ...PLAYER_BASE, 18);
    addBase(s, FOE, ...MAJOR_BASE, 30 * push);
    addBase(s, FIRST_PAL, ...MAGPIE_BASE, 14);
    addStashes(s, push);
    for (const [x, y] of MAJOR_CASTLES) Sim.addStruct(s, 'castle', FOE, x, y);
    addBarracks(s, Sim.NOBODY, FREE_BARRACKS);
    addBarracks(s, FOE, MAJOR_BARRACKS);
    return s;
  },
  step(s, dt, push) {
    const stashes = stashesLeft(s);
    dropLooseCrate(s);
    tellTheStory(s, stashes.length);
    if (stashes.length <= STASHES_WHEN_CART_SETS_OUT && !s.mission.run) loadCart(s, stashes);
    moveCart(s, stashes, push);
    if (s.day === DEADLINE - 1) {
      once(s, 'last', () => announce(s, 'Sunday. The pantry is moved at dawn', FOE, true));
    }
    raid(s, () => majorsMarch(s, stashes, push));
    flock(s, 1, { o: FIRST_PAL, from: 0.6 });
    if (!stashes.length) endMission(s, true);
    else if (s.day >= DEADLINE) {
      endMission(s, false, 'Monday. The pantry is empty, and somebody has swept it.');
    }
  },
  goal(s) {
    const left = stashesLeft(s).length;
    const daysToGo = DEADLINE - s.t / DAY;
    return {
      text: `Empty the pantry: ${plural(left, 'stash').replace(/hs$/, 'hes')} left`,
      k: 1 - left / STASHES.length,
      foe: 1 - daysToGo / DEADLINE,
      foeText: `It is moved in ${daysLeft(daysToGo)}`,
    };
  },
  marks(s) {
    if (s.t < RINGS_SHOWN) {
      return [
        ...STASHES.map((stash) => ({ at: stash, r: STASH_RING })),
        ...nameTags(s, STASHES, 'Stash', 37, () => false),
      ];
    }
    return s.drops
      .filter((drop) => drop.id === s.mission.run)
      .map((cart) => ({ at: [cart.x, cart.y], r: STASH_RING }));
  },
  won: ['magpie', 'Crates! So she drops them. To keep us all fighting.', 'cross'],
};

/** Lays out the river with its two bridges, the hills and the woods. */
function layTheLand(s: State) {
  s.river = [
    [830, -90],
    [850, 120],
    [900, 330],
    [880, 560],
    [830, 790],
    [860, 1010],
    [910, 1200],
    [930, 1400],
  ];
  s.bridges = [
    [890, 440, 1, 0],
    [845, 900, 1, 0],
  ];
  s.hills = [
    [1090, 560, 90],
    [430, 800, 85],
  ];
  s.woods = [
    ...grove(1130, 230, 55),
    ...grove(1330, 760, 55),
    ...grove(1500, 340, 60),
    ...grove(1700, 800, 60),
    ...grove(1050, 1060, 50),
    ...grove(620, 330, 45),
  ];
}

/** Puts down the stashes, each with its guards, more from one to the next, and a wall on the side that faces the player. */
function addStashes(s: State, push: number) {
  STASHES.forEach((stash, i) => {
    dropCrate(s, STASH_CONTENTS[i], stash, FOE);
    addCrowd(s, FOE, (13 + i * 2) * push, ...stash);
    const toPlayer = atan2(PLAYER_BASE[1] - stash[1], PLAYER_BASE[0] - stash[0]);
    const degrees = Math.round((toPlayer / FULL_CIRCLE) * 360);
    addWalls(
      s,
      FOE,
      wallArc(...stash, STASH_WALL_RADIUS, degrees - STASH_WALL_REACH, degrees + STASH_WALL_REACH),
    );
  });
}

/** The stashes that nobody has opened yet, the one on the cart included. */
const stashesLeft = (s: MissionWar<'pantry'>) => s.drops.filter((drop) => drop.own === FOE);

/** Twice a day, from the first evening on, a crate falls that is part of nobody's hoard. */
function dropLooseCrate(s: MissionWar<'pantry'>) {
  const halfDay = Math.floor((s.t / DAY) * 2 + HALF_DAY_LEAD);
  if (halfDay <= 1 || s.mission.fell === halfDay) return;
  s.mission.fell = halfDay;
  dropCrate(
    s,
    LOOSE_CRATES[halfDay % LOOSE_CRATES.length],
    LOOSE_CRATE_SPOTS[halfDay % LOOSE_CRATE_SPOTS.length],
  );
}

/** What is said as the pantry empties. `left` is how many stashes there still are. */
function tellTheStory(s: MissionWar<'pantry'>, left: number) {
  speakOnce(s, 'hello', 'magpie', 'Mind the third step. It squeaks.', 'glad');
  if (left < STASHES.length) speakOnce(s, 'open', 'duchess', 'That was for guests!', 'cross');
  if (left <= 2) speakOnce(s, 'two', 'major', 'Not the marmalade!', 'cross');
  if (s.day === 2) speakOnce(s, 'map', 'major', 'Has anyone seen my other map?');
  if (s.t > DAY * 2 + 6) speakOnce(s, 'map2', 'magpie', 'No.', 'glad');
}

/** The Major's people put the stash furthest from the player's troops on a cart. */
function loadCart(s: MissionWar<'pantry'>, stashes: Drop[]) {
  const mine = s.troops.filter((troop) => troop.o === ME);
  const distanceToPlayer = (stash: Drop) =>
    mine.reduce((nearest, troop) => Math.min(nearest, lengthOf(troop.x - stash.x, troop.y - stash.y)), 1e9);
  const furthest = [...stashes].sort((a, b) => distanceToPlayer(b) - distanceToPlayer(a))[0];
  if (!furthest) return;
  s.mission.run = furthest.id;
  announce(s, 'They have loaded one on a cart. Head it off!', FOE, true);
}

/** Moves the cart on its round, if there is one, until everyone who walks it has been caught. */
function moveCart(s: MissionWar<'pantry'>, stashes: Drop[], push: number) {
  const cart = stashes.find((stash) => stash.id === s.mission.run);
  if (cart && !carryOff(s, cart, CART_ROUND, CART_BAND * push)) {
    speakOnce(s, 'caught', 'major', 'Guard the cart! What cart?', 'cross');
  }
}

/** The Major's march of the day, from the second on: to the player's or the Magpie's building furthest east. The guards of the stashes stay. */
function majorsMarch(s: MissionWar<'pantry'>, stashes: Drop[], push: number): March | undefined {
  const [goal] = s.structs
    .filter((struct) => ally(s, struct.o, ME))
    .sort((a, b) => (a.x === b.x ? a.id - b.id : b.x - a.x));
  if (!goal || s.day === 0) return;
  return {
    n: (8 + s.day * 4) * push,
    x: goal.x,
    y: goal.y,
    meet: MARCH_MEETS,
    home: 10,
    keep: stashes.map((stash) => [stash.x, stash.y, STASH_GUARD_RADIUS]),
  };
}
