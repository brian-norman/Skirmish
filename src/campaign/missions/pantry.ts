// The pantry: open the Duchess's stashes of crates before they are moved.
import * as Sim from '../../sim.ts';
import { ally, atan2 } from '../../sim.ts';
import type { Drop, Point } from '../../sim/types.ts';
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
import type { MissionDefinition } from '../types.ts';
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

/** The day on which the pantry is moved: the second Monday, as 0 is the first. */
const DEADLINE = 7;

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
  look: (s, d) => d.own === FOE && (d.id === s.mission.run ? 'cart' : 'jar'),
  quote: 'I used to dust in there. There is one door she never let me open.',
  how: `Open all ${STASHES.length} stashes. The Major marches out at noon, which is a good time to call.`,
  tip: 'One stash at a time, with everyone. Walk round to the side with no wall.',
  build(color, seed, push) {
    const s = blankMission(pantryMission, 1900, 1300, color, seed, push);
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
    addBase(s, ME, 240, 620, 18);
    addBase(s, FOE, 1600, 600, 30 * push);
    addBase(s, FIRST_PAL, 420, 1110, 14);
    STASHES.forEach((p, i) => {
      dropCrate(s, (['reinforce', 'strike', 'rush', 'reinforce', 'turncoat', 'strike'] as const)[i], p, FOE);
      addCrowd(s, FOE, (13 + i * 2) * push, ...p);
      const a = Math.round((atan2(620 - p[1], 240 - p[0]) / FULL_CIRCLE) * 360);
      addWalls(s, FOE, wallArc(...p, 92, a - 85, a + 85));
    });
    for (const [x, y] of [
      [1420, 480],
      [1640, 980],
    ]) {
      Sim.addStruct(s, 'castle', FOE, x, y);
    }
    addBarracks(s, -1, [
      [300, 260],
      [660, 640],
      [690, 1010],
    ]);
    addBarracks(s, FOE, [
      [1440, 200],
      [1740, 1120],
      [1800, 520],
    ]);
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const stash = s.drops.filter((d) => d.own === FOE);
    const n = stash.length;
    const mine = s.structs.filter((b) => ally(s, b.o, ME));
    const half = Math.floor((s.t / DAY) * 2 + 0.55);
    if (half > 1 && M.fell !== half) {
      M.fell = half;
      dropCrate(
        s,
        (['rush', 'strike', 'reinforce'] as const)[half % 3],
        (
          [
            [700, 860],
            [740, 470],
            [960, 720],
            [700, 200],
            [1050, 420],
          ] as const
        )[half % 5],
      );
    } // just before dawn and just before dusk
    speakOnce(s, 'hello', 'magpie', 'Mind the third step. It squeaks.', 'glad');
    if (n < STASHES.length) speakOnce(s, 'open', 'duchess', 'That was for guests!', 'cross');
    if (n <= 2) speakOnce(s, 'two', 'major', 'Not the marmalade!', 'cross');
    if (s.day === 2) speakOnce(s, 'map', 'major', 'Has anyone seen my other map?');
    if (s.t > DAY * 2 + 6) speakOnce(s, 'map2', 'magpie', 'No.', 'glad');
    if (n <= 3 && !M.run) {
      // the furthest from your troops
      const us = s.troops.filter((t) => t.o === ME);
      const gap = (d: Drop) => us.reduce((n, t) => Math.min(n, lengthOf(t.x - d.x, t.y - d.y)), 1e9);
      const d = [...stash].sort((a, b) => gap(b) - gap(a))[0];
      if (d) {
        M.run = d.id;
        announce(s, 'They have loaded one on a cart. Head it off!', FOE, true);
      }
    }
    const run = stash.find((d) => d.id === M.run);
    if (run && !carryOff(s, run, CART_ROUND, 16 * push)) {
      speakOnce(s, 'caught', 'major', 'Guard the cart! What cart?', 'cross');
    }
    if (s.day === DEADLINE - 1) {
      once(s, 'last', () => announce(s, 'Sunday. The pantry is moved at dawn', FOE, true));
    }
    raid(s, () => {
      const [b] = [...mine].sort((a, c) => (a.x === c.x ? a.id - c.id : c.x - a.x));
      return (
        b &&
        s.day > 0 && {
          n: (8 + s.day * 4) * push,
          x: b.x,
          y: b.y,
          meet: [1180, 600],
          home: 10,
          keep: stash.map((d) => [d.x, d.y, 110]),
        }
      );
    });
    flock(s, 1, { o: FIRST_PAL, from: 0.6 });
    if (!n) endMission(s, true);
    else if (s.day >= DEADLINE) {
      endMission(s, false, 'Monday. The pantry is empty, and somebody has swept it.');
    }
  },
  goal: (s) => {
    const n = s.drops.filter((d) => d.own === FOE).length;
    const d = DEADLINE - s.t / DAY;
    return {
      text: `Empty the pantry: ${plural(n, 'stash').replace(/hs$/, 'hes')} left`,
      k: 1 - n / STASHES.length,
      foe: 1 - d / DEADLINE,
      foeText: `It is moved in ${daysLeft(d)}`,
    };
  },
  marks: (s) =>
    s.t < 8
      ? [...STASHES.map((p) => ({ at: p, r: 66 })), ...nameTags(s, STASHES, 'Stash', 37, () => false)]
      : s.drops.filter((d) => d.id === s.mission.run).map((d) => ({ at: [d.x, d.y], r: 66 })),
  won: ['magpie', 'Crates! So she drops them. To keep us all fighting.', 'cross'],
};
