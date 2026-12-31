// Walking the Major home: clear the road ahead of the Major, and keep the hunters off.
import * as Sim from '../../sim.ts';
import type { Point } from '../../sim/types.ts';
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

/** How many troops walk with the Major. */
const SQUAD_SIZE = 20;

/** The places on the way. The last is the player's base. */
const ROAD_HOME: Point[] = [
  [1500, 330],
  [1230, 420],
  [950, 300],
  [700, 520],
  [480, 760],
  [240, 850],
];

/** When the Duchess sends someone after the Major, in days since the start. */
const HUNT_TIMES = [58, 68, 80, 94, 108, 122, 136, 150, 164, 178].map((h) => h / 24);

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
    const OLD = FIRST_PAL + 1;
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
    addBase(s, ME, ...ROAD_HOME[5], 24);
    addBase(s, FIRST_PAL, 620, 960, 14);
    addBase(s, FOE, 1500, 930, 26 * push);
    addBarracks(s, -1, [
      [230, 520],
      [420, 240],
      [860, 800],
    ]);
    for (const [i, [x, y]] of ROAD_HOME.slice(1, 4).entries()) {
      addBarracks(s, FOE, [[x + 20, y - 70]], (12 - i * 2) * push);
    }
    addCrowd(s, OLD, SQUAD_SIZE, 1690, 200);
    s.players[OLD].ai = false; // walks when told, and stays out of everyone else's war
    Object.assign(s.mission, { leg: 0 });
    Object.assign(s.players[ME].inv, { strike: 1 });
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const OLD = FIRST_PAL + 1;
    const us = s.troops.filter((t) => t.o === OLD);
    const n = us.length;
    if (!n) return endMission(s, false, 'The Major has been arrested, and thinks it is a hotel.');
    const x = us.reduce((k, t) => k + t.x, 0) / n;
    const y = us.reduce((k, t) => k + t.y, 0) / n;
    const near = (px: number, py: number, r: number) =>
      s.troops.some((t) => t.o === FOE && lengthOf(t.x - px, t.y - py) < r) ||
      s.structs.some((b) => b.o === FOE && lengthOf(b.x - px, b.y - py) < 120);
    M.at = [Math.round(x), Math.round(y)];
    const to = ROAD_HOME[M.leg];
    if (lengthOf(x - to[0], y - to[1]) < 70 && M.leg < ROAD_HOME.length - 1) {
      M.leg++;
      M.wait = 1;
    }
    const clear = !near(...ROAD_HOME[M.leg], 190);
    if (s.n % 30 === 0 && clear) {
      if (M.wait) {
        M.wait = 0;
        if (M.leg > 1) announce(s, 'The Major sets off again', OLD);
      }
      Sim.order(
        s,
        OLD,
        us
          .filter((t) => !t.moving && lengthOf(t.x - ROAD_HOME[M.leg][0], t.y - ROAD_HOME[M.leg][1]) > 60)
          .map((t) => t.id),
        ...ROAD_HOME[M.leg],
      );
    }
    if (M.leg && !clear) speakOnce(s, 'wait', 'major', 'I am not hiding. This is tactics.');
    speakOnce(s, 'hello', 'major', 'You! I evicted you! Well met!', 'glad');
    if (s.t > 6) speakOnce(s, 'nose', 'magpie', 'Follow my voice, Major.', 'glad');
    if (s.t > 14) speakOnce(s, 'letter', 'duchess', 'The Major still has my umbrella.', 'cross');
    if (s.t > 26) speakOnce(s, 'stamp', 'post', 'It was a nasty letter. Properly stamped, though.');
    if (M.leg > 2) speakOnce(s, 'gone', 'major', 'No one has walked me home before.');
    if (M.leg > 3) speakOnce(s, 'pocket', 'magpie', 'Check your pocket, Major.');
    const i = M.sent || 0;
    if (i < HUNT_TIMES.length && s.t / DAY >= HUNT_TIMES[i]) {
      M.sent = i + 1;
      const from = s.next;
      addCrowd(s, FOE, (5 + i * 2) * Math.min(push, 1), 1740, 480);
      Sim.order(
        s,
        FOE,
        s.troops.filter((t) => t.id >= from).map((t) => t.id),
        x,
        y,
      );
      announce(s, 'The Duchess sends someone after the Major', FOE, i === 0);
    }
    flock(s, 1, { o: FIRST_PAL, from: 1 });
    if (lengthOf(x - ROAD_HOME[5][0], y - ROAD_HOME[5][1]) < 120) endMission(s, true);
  },
  goal: (s) => {
    const M = s.mission;
    const n = s.troops.reduce((k, t) => k + +(t.o === FIRST_PAL + 1), 0);
    return {
      text: M.wait ? 'Clear the road for the Major' : 'Walk the Major home',
      k: M.leg / ROAD_HOME.length,
      foe: 1 - n / SQUAD_SIZE,
      foeText: `${plural(n, 'troop')} left with the Major`,
    };
  },
  marks: (s) => [
    ...(s.mission.at ? [{ at: s.mission.at, r: 50 }] : []),
    { at: ROAD_HOME[s.mission.leg], r: 30 },
  ],
  won: ['major', 'My medal! It was in my pocket all along!', 'glad'],
  prize: 'The Major joins you. Your troops now need a shorter run-up to charge.',
};
