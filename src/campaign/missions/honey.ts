// Bedtime for bees: hold most of the Beekeeper's hives at once.
import * as Sim from '../../sim.ts';
import type { MissionWar, Point } from '../../sim/types.ts';
import { costumesAt, nameTags } from '../costumes.ts';
import { endMission } from '../ending.ts';
import { troopsNear, weOwnBuildingAt } from '../holdings.ts';
import { addBase, addBarracks, addWalls } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { APIARY, layOrchard, HIVES, PLAYER_LODGE, orchardWall } from '../maps/twins-orchard.ts';
import { once } from '../notes.ts';
import { beesAwake, swarm } from '../scripts/swarm.ts';
import { FOE, ME } from '../seats.ts';
import { announce, speakOnce } from '../speech.ts';
import { DAY, hourOf } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { daysLeft } from '../wording.ts';

/** How many hives the player must hold at once. */
const HIVES_NEEDED = 4;
/** The day on which the honey is sold: Saturday, as 0 is Monday. */
const DEADLINE = 5;

/** Where the Mason lives, with nobody in. */
const MASONS_HOUSE: Point = [380, 330];
/** A grey barracks south of the wall. */
const SOUTH_BARRACKS: Point = [640, 1090];

/** The gap in the old wall between the twins: its middle, and how near to it is there, in map units. */
const WALL_GAP: Point = [730, 420];
const AT_THE_GAP = 90;

/** For how many seconds the hives are ringed at the start. */
const RINGS_SHOWN = 8;

export const honeyMission: MissionDefinition<'honey'> = {
  id: 'honey',
  push: 1.2,
  from: 'duchess',
  foe: 'bees',
  name: 'Bedtime for bees',
  task: `Hold ${HIVES_NEEDED} of the 5 hives at once`,
  piece: 'hive',
  look: costumesAt(['hive', HIVES]),
  quote:
    "The Mason's twin will sell me no more honey, dear, and tells such stories about me! Would you fetch it? All of it?",
  how: 'By day the whole swarm flies out at you. By night it sleeps. Be done before Saturday.',
  tip: 'Gather beside a hive at dusk, strike in the dark, and leave a few behind.',
  build(color, seed, push) {
    const s = blankMission(honeyMission, 1700, 1200, color, seed, push);
    layOrchard(s);
    addWalls(s, FOE, orchardWall());
    addBase(s, ME, ...PLAYER_LODGE, 24);
    addBase(s, FOE, ...APIARY, 36 * push);
    addBarracks(s, FOE, HIVES, 6 * push);
    addBarracks(s, Sim.NOBODY, [MASONS_HOUSE, SOUTH_BARRACKS]);
    return s;
  },
  step(s, dt, push) {
    const hivesHeld = countHives(s);
    speakOnce(s, 'hello', 'bees', 'The bees heard you coming.');
    noticeNightfall(s);
    tellTheStory(s, hivesHeld);
    swarm(s, FOE, HIVES, Math.round(6 * push));
    if (hivesHeld >= HIVES_NEEDED) endMission(s, true);
    else if (s.day >= DEADLINE) {
      endMission(s, false, 'Saturday. The honey is sold, and the bees look smug.');
    }
  },
  goal(s) {
    const hivesHeld = countHives(s);
    const daysToGo = DEADLINE - s.t / DAY;
    return {
      text: `Hold the hives: ${hivesHeld} of ${HIVES_NEEDED}`,
      k: hivesHeld / HIVES_NEEDED,
      foe: 1 - daysToGo / DEADLINE,
      foeText: `Swarm ${beesAwake(s) ? 'awake' : 'asleep'}, ${daysLeft(daysToGo)} to go`,
    };
  },
  marks: (s) => [
    ...(s.t < RINGS_SHOWN ? HIVES.map((hive) => ({ at: hive, r: 46 })) : []),
    ...nameTags(s, HIVES, 'Hive', 35),
  ],
  won: ['bees', 'Take it, then. But who is that bridge for? I would ask my twin, if we spoke.'],
};

/** How many of the hives the player has. */
const countHives = (s: MissionWar<'honey'>) => HIVES.filter((hive) => weOwnBuildingAt(s, hive)).length;

/** Says, once a night, that the swarm goes to sleep: the Beekeeper the first time, a notice from then on. */
function noticeNightfall(s: MissionWar<'honey'>) {
  const notes = s.mission;
  if (beesAwake(s) || s.t <= DAY * 0.5 || notes.night === s.day) return;
  notes.night = s.day;
  if (hourOf(s) <= 12) return; // dusk is in the second half of the day
  if (notes.said.includes('shh')) announce(s, 'Dusk. The swarm goes to sleep');
  else speakOnce(s, 'shh', 'bees', 'Shh. Bedtime.');
}

/** What is said as hives are taken and the days go by. */
function tellTheStory(s: MissionWar<'honey'>, hivesHeld: number) {
  if (hivesHeld) speakOnce(s, 'one', 'bees', 'That one was called Gerald.', 'cross');
  if (hivesHeld === HIVES_NEEDED - 1) {
    speakOnce(s, 'most', 'duchess', 'I am cutting your toast, dear!', 'glad');
  }
  if (s.t > DAY * 0.4) speakOnce(s, 'jars', 'bees', 'Forty jars a week. For one lady?');
  if (s.t > DAY * 1.2) speakOnce(s, 'boots', 'bees', 'The bees hear boots behind the palace.');
  if (troopsNear(s, ME, ...WALL_GAP, AT_THE_GAP) > 3) {
    speakOnce(s, 'wall', 'bees', "My twin built that wall. We don't talk.");
  }
  if (s.day === DEADLINE - 1) {
    once(s, 'last', () => announce(s, 'Friday. The honey is sold at dawn', FOE, true));
  }
}
