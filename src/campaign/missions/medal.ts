// Walking the Major home: clear the road ahead of the Major, and keep the hunters off.
import * as Sim from '../../sim.ts';
import type { MissionWar, Point, Troop } from '../../sim/types.ts';
import { endMission } from '../ending.ts';
import { lengthOf } from '../geometry.ts';
import { grove } from '../maps/landscape.ts';
import { addBase, addCrowd, addBarracks } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { flock } from '../scripts/flock.ts';
import { FOE, ME, FIRST_PAL } from '../seats.ts';
import { announce, speakOnce } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { plural } from '../wording.ts';

/** The friends, by their seats. */
const MAGPIE = FIRST_PAL;
const MAJOR = FIRST_PAL + 1;

/** The player's base. */
const HOME: Point = [240, 850];

/** How many troops walk with the Major. */
const SQUAD_SIZE = 20;

/** The places on the way. The last is the player's base. */
const ROAD_HOME: Point[] = [[1500, 330], [1230, 420], [950, 300], [700, 520], [480, 760], HOME];
/** From how near the Major counts as having reached one of them, and home. */
const PLACE_REACHED = 70;
const HOME_REACHED = 120;
/** Whoever of the squad is this near to the next place stays there. */
const CLOSE_ENOUGH = 60;

/** The road is blocked while the Duchess has troops this near to the next place, or a building this near. */
const BLOCKED_BY_TROOPS = 190;
const BLOCKED_BY_BUILDINGS = 120;

/** When the Duchess sends someone after the Major, in days since the start. */
const HUNT_TIMES = [58, 68, 80, 94, 108, 122, 136, 150, 164, 178].map((hour) => hour / 24);
/** Where they come from: her side of the map. */
const HUNTERS_FROM: Point = [1740, 480];

export const medalMission: MissionDefinition<'medal'> = {
  id: 'medal',
  push: 1.3,
  star: 'major',
  from: 'major',
  foe: 'duchess',
  pals: ['magpie', 'major'],
  name: 'Walking the Major home',
  task: 'Bring the Major safely to your house',
  quote: 'Sacked! By letter! I am not lost, you know. Where is this?',
  how: 'The Major will not take a step while the road ahead is blocked. Clear it, and mind who follows.',
  tip: 'Clear the road well ahead of the Major, and keep a guard behind.',
  build(color, seed, push) {
    const s = blankMission(medalMission, 1800, 1100, color, seed, push);
    s.hills = [
      [1010, 560, 95],
      [600, 330, 80],
    ];
    s.woods = [
      ...grove(1390, 520, 52),
      ...grove(830, 420, 48),
      ...grove(560, 620, 45),
      ...grove(1100, 200, 48),
    ];
    addBase(s, ME, ...HOME, 24);
    addBase(s, MAGPIE, 620, 960, 14);
    addBase(s, FOE, 1500, 930, 26 * push);
    addBarracks(s, -1, [
      [230, 520],
      [420, 240],
      [860, 800],
    ]);
    // Three roadblocks, the strongest nearest the Major
    for (const [i, [x, y]] of ROAD_HOME.slice(1, 4).entries()) {
      addBarracks(s, FOE, [[x + 20, y - 70]], (12 - i * 2) * push);
    }
    addCrowd(s, MAJOR, SQUAD_SIZE, 1690, 200);
    s.players[MAJOR].ai = false; // walks when told, and stays out of everyone else's war
    Object.assign(s.mission, { leg: 0 });
    Object.assign(s.players[ME].inv, { strike: 1 });
    return s;
  },
  step(s, dt, push) {
    const squad = s.troops.filter((troop) => troop.o === MAJOR);
    if (!squad.length) return endMission(s, false, 'The Major has been arrested, and thinks it is a hotel.');
    const [x, y] = middleOf(squad);
    s.mission.at = [Math.round(x), Math.round(y)];
    walkHome(s, squad, [x, y]);
    tellStory(s);
    sendHunters(s, push, [x, y]);
    flock(s, 1, { o: MAGPIE, from: 1 });
    if (lengthOf(x - HOME[0], y - HOME[1]) < HOME_REACHED) endMission(s, true);
  },
  goal: (s) => {
    const { wait, leg } = s.mission;
    const left = s.troops.reduce((n, troop) => n + +(troop.o === MAJOR), 0);
    return {
      text: wait ? 'Clear the road for the Major' : 'Walk the Major home',
      k: leg / ROAD_HOME.length,
      foe: 1 - left / SQUAD_SIZE,
      foeText: `${plural(left, 'troop')} left with the Major`,
    };
  },
  marks: (s) => [
    ...(s.mission.at ? [{ at: s.mission.at, r: 50 }] : []),
    { at: ROAD_HOME[s.mission.leg], r: 30 },
  ],
  won: ['major', 'My medal! It was in my pocket all along!', 'glad'],
  prize: 'The Major joins you. Your troops now need a shorter run-up to charge.',
};

/** The middle of a crowd. */
function middleOf(troops: Troop[]): Point {
  const x = troops.reduce((sum, troop) => sum + troop.x, 0) / troops.length;
  const y = troops.reduce((sum, troop) => sum + troop.y, 0) / troops.length;
  return [x, y];
}

/** Is somebody of the Duchess's at this place on the road? */
const isBlocked = (s: MissionWar, [x, y]: Point) =>
  s.troops.some((troop) => troop.o === FOE && lengthOf(troop.x - x, troop.y - y) < BLOCKED_BY_TROOPS) ||
  s.structs.some((struct) => struct.o === FOE && lengthOf(struct.x - x, struct.y - y) < BLOCKED_BY_BUILDINGS);

/** The Major walks from place to place, and waits at each until the next is clear. (x, y) is where the squad is. */
function walkHome(s: MissionWar<'medal'>, squad: Troop[], [x, y]: Point) {
  const notes = s.mission;
  const goal = ROAD_HOME[notes.leg];
  if (lengthOf(x - goal[0], y - goal[1]) < PLACE_REACHED && notes.leg < ROAD_HOME.length - 1) {
    notes.leg++;
    notes.wait = 1;
  }
  const next = ROAD_HOME[notes.leg];
  const isClear = !isBlocked(s, next);
  if (isClear && s.n % 30 === 0) {
    if (notes.wait) {
      notes.wait = 0;
      if (notes.leg > 1) announce(s, 'The Major sets off again', MAJOR);
    }
    const behind = squad.filter(
      (troop) => !troop.moving && lengthOf(troop.x - next[0], troop.y - next[1]) > CLOSE_ENOUGH,
    );
    Sim.order(
      s,
      MAJOR,
      behind.map((troop) => troop.id),
      ...next,
    );
  }
  if (notes.leg && !isClear) speakOnce(s, 'wait', 'major', 'I am not hiding. This is tactics.');
}

/** What is said on the way. Times are in seconds. */
function tellStory(s: MissionWar<'medal'>) {
  const { leg } = s.mission;
  speakOnce(s, 'hello', 'major', 'You! I evicted you! Well met!', 'glad');
  if (s.t > 6) speakOnce(s, 'nose', 'magpie', 'Follow my voice, Major.', 'glad');
  if (s.t > 14) speakOnce(s, 'letter', 'duchess', 'The Major still has my umbrella.', 'cross');
  if (s.t > 26) speakOnce(s, 'stamp', 'post', 'It was a nasty letter. Properly stamped, though.');
  if (leg > 2) speakOnce(s, 'gone', 'major', 'No one has walked me home before.');
  if (leg > 3) speakOnce(s, 'pocket', 'magpie', 'Check your pocket, Major.');
}

/** At their hours the Duchess's people set out for where the Major is now, more of them each time. An easy mission has fewer, a hard one no more. */
function sendHunters(s: MissionWar<'medal'>, push: number, major: Point) {
  const notes = s.mission;
  const i = notes.sent || 0;
  if (i >= HUNT_TIMES.length || s.t / DAY < HUNT_TIMES[i]) return;
  notes.sent = i + 1;
  const firstId = s.next;
  addCrowd(s, FOE, (5 + i * 2) * Math.min(push, 1), ...HUNTERS_FROM);
  const hunters = s.troops.filter((troop) => troop.id >= firstId);
  Sim.order(
    s,
    FOE,
    hunters.map((troop) => troop.id),
    ...major,
  );
  announce(s, 'The Duchess sends someone after the Major', FOE, i === 0);
}
