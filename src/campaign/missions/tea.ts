// Tea at four: walk the tea trolley past the Magpie to the Duchess.
import * as Sim from '../../sim.ts';
import { ally, RULES } from '../../sim.ts';
import type { Drop, MissionWar, Point, State, Troop } from '../../sim/types.ts';
import { nameTags } from '../costumes.ts';
import { endMission } from '../ending.ts';
import { lengthOf } from '../geometry.ts';
import { grove } from '../maps/landscape.ts';
import { addBase, addCrowd, addBarracks } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { dropCrate } from '../scripts/crates.ts';
import { flock } from '../scripts/flock.ts';
import { pounce } from '../scripts/marches.ts';
import { FOE, ME, FIRST_PAL } from '../seats.ts';
import { announce, speakOnce } from '../speech.ts';
import { DAY } from '../time.ts';
import type { Mark, MissionDefinition } from '../types.ts';
import { daysLeft } from '../wording.ts';

/** Where the trolley stands at first. */
const TROLLEY_START: Point = [420, 760];

/** The places on its way to the Duchess. */
const TROLLEY_ROUTE: Point[] = [
  [620, 590],
  [860, 690],
  [1080, 520],
  [1330, 350],
];

/** How far the trolley has to go in all, in map units. */
const ROUTE_LENGTH = TROLLEY_ROUTE.reduce((total, [x, y], i) => {
  const [fromX, fromY] = TROLLEY_ROUTE[i - 1] || TROLLEY_START;
  return total + lengthOf(x - fromX, y - fromY);
}, 0);

/** The day on which the tea is cold: Friday, as 0 is Monday. */
const DEADLINE = 4;

/** How many of the player's troops it takes to walk the trolley. */
const TROLLEY_CREW = 4;
/** How fast it rolls, in map units a second. */
const TROLLEY_SPEED = 11;
/** It has reached a place on its way when it is this near. */
const AT_THE_PLACE = 4;

/** When the Magpie first goes for the trolley, and how long until she tries again, both in days. */
const FIRST_POUNCE_AT = 0.9;
const DAYS_BETWEEN_POUNCES = 0.42;

const PLAYER_BASE: Point = [220, 860];
const MAGPIE_BASE: Point = [1430, 940];
const MAGPIE_BARRACKS: Point = [1010, 960];
/** The Duchess's base, at the end of the way. */
const DUCHESS_BASE: Point = [1460, 230];
/** Grey barracks, for whoever comes first. */
const FREE_BARRACKS: Point[] = [
  [560, 960],
  [300, 560],
  [640, 180],
];

/** For how many seconds the trolley has its name on. */
const NAME_SHOWN = 14;

export const teaMission: MissionDefinition<'tea'> = {
  id: 'tea',
  push: 1,
  star: 'duchess',
  from: 'duchess',
  foe: 'magpie',
  pals: ['duchess'],
  name: 'Tea at four',
  task: 'Bring the tea trolley to the Duchess by Friday',
  piece: 'trolley',
  look: (s, thing) => thing.id === s.mission.cart && 'trolley',
  quote: 'I am giving a party, dear, and I want you there most of all. Would you bring the trolley?',
  how: 'Troops beside the trolley walk it along. Never leave it alone with the Magpie.',
  tip: 'Walk with a crowd, not four. A few troops ahead see trouble coming.',
  build(color, seed, push) {
    const s = blankMission(teaMission, 1700, 1100, color, seed, push);
    layTheLand(s);
    addBase(s, ME, ...PLAYER_BASE, 22);
    addBase(s, FOE, ...MAGPIE_BASE, 22 * push);
    addBase(s, FIRST_PAL, ...DUCHESS_BASE, 14);
    addBarracks(s, Sim.NOBODY, FREE_BARRACKS);
    addBarracks(s, FOE, [MAGPIE_BARRACKS], 6 * push);
    const trolley = dropCrate(s, 'reinforce', TROLLEY_START, ME);
    Object.assign(s.mission, { cart: trolley.id, leg: 0, went: 0, next: DAY * FIRST_POUNCE_AT });
    addCrowd(s, ME, 3, ...TROLLEY_START);
    return s;
  },
  step(s, dt, push) {
    speakOnce(s, 'hello', 'duchess', 'Did your invitation not come? How odd, dear.');
    const trolley = trolleyOf(s);
    if (!trolley) {
      return endMission(s, false, 'The Magpie has the trolley, the teapot and most of the scones.');
    }
    guardTheTea(s, trolley);
    const crew = crewOf(s, trolley);
    if (crew) rollTrolley(s, dt, trolley, crew);
    tellTheStory(s);
    if (s.t >= s.mission.next) {
      s.mission.next = s.t + DAY * DAYS_BETWEEN_POUNCES;
      pounce(s, FOE, (5 + s.day * 3) * push, trolley.x, trolley.y);
    }
    flock(s, push, { from: 1 });
    if (s.mission.leg >= TROLLEY_ROUTE.length) endMission(s, true);
    else if (s.day >= DEADLINE) endMission(s, false, 'Friday. The tea is cold, and so is the Duchess.');
  },
  goal(s) {
    const daysToGo = DEADLINE - s.t / DAY;
    return {
      text: 'Walk the trolley to the Duchess',
      k: s.mission.went / ROUTE_LENGTH,
      foe: 1 - daysToGo / DEADLINE,
      foeText: `Tea is cold in ${daysLeft(daysToGo)}`,
    };
  },
  marks(s) {
    const marks: Mark[] = [];
    const trolley = trolleyOf(s);
    if (trolley) {
      const at: Point = [trolley.x, trolley.y];
      marks.push({ at, r: 66 }, ...nameTags(s, [at], 'Tea trolley', 40, () => s.t > NAME_SHOWN));
    }
    const nextPlace = TROLLEY_ROUTE[s.mission.leg];
    if (nextPlace) marks.push({ at: nextPlace, r: 30 });
    return marks;
  },
  won: ['duchess', 'You came! Nobody ever does. That is your chair now, dear, always.', 'glad'],
};

/** Lays out the hills and the woods. */
function layTheLand(s: State) {
  s.hills = [
    [860, 470, 85],
    [1130, 760, 85],
  ];
  s.woods = [...grove(700, 820, 52), ...grove(980, 330, 48), ...grove(1290, 610, 52), ...grove(420, 380, 50)];
}

/** The trolley. None once the Magpie has it. */
const trolleyOf = (s: MissionWar<'tea'>) => s.drops.find((drop) => drop.id === s.mission.cart);

/** Underneath, the trolley is a crate. The player's side never opens it, but the Magpie can. */
function guardTheTea(s: MissionWar<'tea'>, trolley: Drop) {
  if (trolley.capBy >= 0 && ally(s, trolley.capBy, ME)) {
    trolley.capBy = Sim.NOBODY;
    trolley.cap = 0;
  }
  if (trolley.capBy === FOE) speakOnce(s, 'hands', 'magpie', 'Ooh, scones.', 'glad');
}

/** The player's troops who can walk the trolley now: enough of them stand beside it, and no rival does. Otherwise null. */
function crewOf(s: MissionWar<'tea'>, trolley: Drop): Troop[] | null {
  const beside = s.troops.filter(
    (troop) => lengthOf(troop.x - trolley.x, troop.y - trolley.y) < RULES.supply.r,
  );
  const crew = beside.filter((troop) => troop.o === ME && !troop.moving);
  if (crew.length < TROLLEY_CREW || !beside.every((troop) => ally(s, troop.o, ME))) return null;
  return crew;
}

/** Off it goes towards the next place on its way, and whoever stands by it goes along. */
function rollTrolley(s: MissionWar<'tea'>, dt: number, trolley: Drop, crew: Troop[]) {
  const notes = s.mission;
  const [x, y] = TROLLEY_ROUTE[notes.leg];
  const distance = lengthOf(x - trolley.x, y - trolley.y);
  const stretch = Math.min(distance, TROLLEY_SPEED * dt);
  const dx = ((x - trolley.x) / (distance || 1)) * stretch;
  const dy = ((y - trolley.y) / (distance || 1)) * stretch;
  trolley.x += dx;
  trolley.y += dy;
  notes.went += stretch;
  for (const troop of crew) {
    troop.tx += dx;
    troop.ty += dy;
  }
  if (distance < AT_THE_PLACE) notes.leg++;
}

/** What is said as the trolley gets from place to place. */
function tellTheStory(s: MissionWar<'tea'>) {
  const { leg } = s.mission;
  if (leg > 0) speakOnce(s, 'place', 'duchess', 'I am laying your place, next to mine.', 'glad');
  if (leg > 1) speakOnce(s, 'half', 'magpie', 'One lump or two? I took both.', 'glad');
  if (leg > 2) speakOnce(s, 'near', 'duchess', 'I can hear the cups!', 'glad');
  if (s.day === DEADLINE - 1) {
    once(s, 'last', () => announce(s, 'Thursday. The tea is getting cold', ME, true));
  }
}
