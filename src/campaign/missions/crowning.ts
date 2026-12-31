// Long live the Duchess: hold most of the Duchess's manors before she is crowned.
import * as Sim from '../../sim.ts';
import { atan2, RULES } from '../../sim.ts';
import type { MissionWar, Point } from '../../sim/types.ts';
import { costumesAt, nameTags } from '../costumes.ts';
import { endMission } from '../ending.ts';
import { lengthOf, FULL_CIRCLE } from '../geometry.ts';
import { baseOf, weOwnBuildingAt } from '../holdings.ts';
import { grove } from '../maps/landscape.ts';
import { wallArc, addBase, addBarracks, addWalls } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { flock } from '../scripts/flock.ts';
import { raid } from '../scripts/marches.ts';
import { FOE, ME, FIRST_PAL } from '../seats.ts';
import { announce, speakOnce } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { daysLeft } from '../wording.ts';

/** The friends, by their seats. */
const MAGPIE = FIRST_PAL;
const MAJOR = FIRST_PAL + 1;

/** The bases of the player, the Major and the Duchess. */
const PLAYER_BASE: Point = [230, 1010];
const MAJOR_BASE: Point = [640, 1090];
const DUCHESS_BASE: Point = [1640, 300];

/** Where her manors are, roughly in the order of their distance from the player's base. */
const MANORS: Point[] = [
  [540, 830],
  [500, 560],
  [860, 900],
  [800, 590],
  [640, 250],
  [1210, 700],
  [1040, 330],
  [1260, 1010],
  [1580, 760],
];

/** How many the player must hold at once. */
const MANORS_NEEDED = 6;
/** The day on which she is crowned: Sunday, as 0 is Monday. */
const DEADLINE = 6;

/** The first few manors are open. The others have a wall towards the player: how many are open, and how many degrees it reaches to either side. */
const MANORS_WITHOUT_WALL = 3;
const WALL_TO_EACH_SIDE = 75;

/** Where her marches gather, and how many of her troops stay at home. */
const DUCHESS_MEETS: Point = [1330, 560];
const DUCHESS_AT_HOME = 12;
/** Where the Major's marches gather. */
const MAJOR_MEETS: Point = [720, 990];

export const crowningMission: MissionDefinition<'crowning'> = {
  id: 'crowning',
  push: 0.75,
  star: 'duchess',
  from: 'major',
  foe: 'duchess',
  pals: ['magpie', 'major'],
  name: 'Long live the Duchess',
  task: `Hold ${MANORS_NEEDED} of her ${MANORS.length} manors before Sunday`,
  piece: 'manor',
  look: costumesAt(['manor', MANORS]),
  quote: 'They crown her on Sunday, in real gold! I was to hold the cushion.',
  how: `She already wears it, so every manor you take brings ${RULES.crown.barracks} troops over to you. Her army comes to take one back each morning.`,
  tip: 'Begin with the nearest. Each brings you the troops for the next, so do not stop to rest.',
  build(color, seed, push) {
    const s = blankMission(crowningMission, 1900, 1250, color, seed, push);
    s.crown = FOE;
    s.players[FOE].pace! *= 1.3;
    s.hills = [
      [1010, 740, 90],
      [1330, 470, 100],
    ];
    s.woods = [
      ...grove(700, 720, 48),
      ...grove(870, 420, 50),
      ...grove(1420, 860, 50),
      ...grove(330, 250, 45),
    ];
    addBase(s, ME, ...PLAYER_BASE, 16);
    addBase(s, MAGPIE, 230, 420, 10);
    addBase(s, MAJOR, ...MAJOR_BASE, 10);
    addBase(s, FOE, ...DUCHESS_BASE, 30 * push);
    MANORS.forEach((manor, i) => {
      addBarracks(s, FOE, [manor], (4 + i * 1.6) * push);
      if (i >= MANORS_WITHOUT_WALL) wallTowardsPlayer(s, manor);
    });
    Sim.addStruct(s, 'castle', FOE, 1420, 640);
    Object.assign(s.players[ME].inv, { strike: 1 });
    return s;
  },
  step(s, dt, push) {
    const held = MANORS.filter((manor) => weOwnBuildingAt(s, manor));
    tellStory(s, held.length);
    marchInTheMorning(s, push, held);
    marchInTheEvening(s, push, held);
    sendTheMajor(s);
    flock(s, 1, { o: MAGPIE, from: 0.5 });
    if (held.length >= MANORS_NEEDED) endMission(s, true);
    else if (s.day >= DEADLINE) {
      endMission(s, false, 'Sunday. The crown is on, and she can no longer hear you.');
    }
  },
  goal: (s) => {
    const held = MANORS.filter((manor) => weOwnBuildingAt(s, manor)).length;
    const left = DEADLINE - s.t / DAY;
    return {
      text: `Hold the manors: ${held} of ${MANORS_NEEDED}`,
      k: held / MANORS_NEEDED,
      foe: 1 - left / DEADLINE,
      foeText: `The coronation is in ${daysLeft(left)}`,
    };
  },
  marks: (s) => [
    ...(s.t < 8 ? MANORS.map((manor) => ({ at: manor, r: 46 })) : []),
    ...nameTags(s, MANORS, 'Manor', 38),
  ],
  won: ['duchess', 'It is only a hat, dears. Do give it back. No? Then I shall take your Mason.', 'cross'],
};

/** Puts a wall round a manor, on the side from which the player comes. */
function wallTowardsPlayer(s: MissionWar, manor: Point) {
  const direction = Math.round(
    (atan2(PLAYER_BASE[1] - manor[1], PLAYER_BASE[0] - manor[0]) / FULL_CIRCLE) * 360,
  );
  addWalls(s, FOE, wallArc(...manor, 88, direction - WALL_TO_EACH_SIDE, direction + WALL_TO_EACH_SIDE));
}

/** What is said as the manors change hands and Sunday comes nearer. */
function tellStory(s: MissionWar<'crowning'>, held: number) {
  speakOnce(s, 'hello', 'duchess', 'Do stand up straight, everyone.');
  if (held > 0) speakOnce(s, 'one', 'duchess', 'That was my summer house!', 'cross');
  if (held > 2) speakOnce(s, 'three', 'magpie', 'Is the crown heavy? Asking for me.', 'glad');
  if (held > 4) speakOnce(s, 'five', 'duchess', 'Who is going to clap? You used to, dear.');
  if (s.day === 2) speakOnce(s, 'pillow', 'major', 'I still have the cushion.', 'glad');
  if (s.day === DEADLINE - 1) {
    once(s, 'last', () => announce(s, 'Saturday. She is trying on the robe', FOE, true));
  }
}

/** Places in the order of their distance from another, the nearest first. */
const nearestTo = ([x, y]: Point, places: Point[]) =>
  [...places].sort((a, b) => lengthOf(a[0] - x, a[1] - y) - lengthOf(b[0] - x, b[1] - y));

/** Every morning her army comes for the manor that is nearest to her. While the player's side has none it comes for their base, from the third day on. */
function marchInTheMorning(s: MissionWar<'crowning'>, push: number, held: Point[]) {
  const target = () => {
    const [manor] = nearestTo(DUCHESS_BASE, held);
    if (manor) return manor;
    const base = baseOf(s, ME);
    return s.day > 1 && base && ([base.x, base.y] satisfies Point);
  };
  raid(
    s,
    () => {
      const at = target();
      return (
        at && { n: (8 + s.day * 6) * push, x: at[0], y: at[1], meet: DUCHESS_MEETS, home: DUCHESS_AT_HOME }
      );
    },
    { at: 5, go: 8 },
  );
}

/** Every evening but the first a smaller march comes for the manor that is second nearest to her. */
function marchInTheEvening(s: MissionWar<'crowning'>, push: number, held: Point[]) {
  const notes = s.mission;
  raid(
    s,
    () => {
      const manor = nearestTo(DUCHESS_BASE, held)[1];
      return (
        manor &&
        s.day > 0 && {
          n: (4 + s.day * 5) * push,
          x: manor[0],
          y: manor[1],
          meet: DUCHESS_MEETS,
          home: DUCHESS_AT_HOME,
        }
      );
    },
    { at: 16, go: 19, M: (notes.eve ||= {}) },
  );
}

/** The Major sets off at noon, for the nearest manor that is still hers. */
function sendTheMajor(s: MissionWar<'crowning'>) {
  raid(
    s,
    () => {
      const hers = MANORS.filter((manor) => !weOwnBuildingAt(s, manor));
      const [manor] = nearestTo(MAJOR_BASE, hers);
      return (
        baseOf(s, MAJOR) &&
        manor &&
        s.day > 0 && { n: 8 + s.day * 3, x: manor[0], y: manor[1], meet: MAJOR_MEETS }
      );
    },
    { o: MAJOR },
  );
}
