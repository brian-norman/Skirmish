// Tea at four: walk the tea trolley past the Magpie to the Duchess.
import { ally, RULES } from '../../sim.ts';
import type { Point } from '../../sim/types.ts';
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

/** The day on which the tea is cold: Friday, as 0 is Monday. */
const DEADLINE = 4;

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
  look: (s, b) => b.id === s.mission.cart && 'trolley',
  quote: 'I am giving a party, dear, and I want you there most of all. Would you bring the trolley?',
  how: 'Troops beside the trolley walk it along. Never leave it alone with the Magpie.',
  tip: 'Walk with a crowd, not four. A few troops ahead see trouble coming.',
  build(color, seed, push) {
    const s = blankMission(teaMission, 1700, 1100, color, seed, push);
    s.hills = [
      [860, 470, 85],
      [1130, 760, 85],
    ];
    s.woods = [
      ...grove(700, 820, 52),
      ...grove(980, 330, 48),
      ...grove(1290, 610, 52),
      ...grove(420, 380, 50),
    ];
    addBase(s, ME, 220, 860, 22);
    addBase(s, FOE, 1430, 940, 22 * push);
    addBase(s, FIRST_PAL, 1460, 230, 14);
    addBarracks(s, -1, [
      [560, 960],
      [300, 560],
      [640, 180],
    ]);
    addBarracks(s, FOE, [[1010, 960]], 6 * push);
    const d = dropCrate(s, 'reinforce', TROLLEY_START, ME);
    Object.assign(s.mission, { cart: d.id, leg: 0, went: 0, next: DAY * 0.9 });
    addCrowd(s, ME, 3, ...TROLLEY_START);
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const d = s.drops.find((d) => d.id === M.cart);
    const lid = s.day >= DEADLINE;
    speakOnce(s, 'hello', 'duchess', 'Did your invitation not come? How odd, dear.');
    if (!d) return endMission(s, false, 'The Magpie has the trolley, the teapot and most of the scones.');
    if (d.capBy >= 0 && ally(s, d.capBy, ME)) {
      d.capBy = -1;
      d.cap = 0;
    }
    if (d.capBy === FOE) speakOnce(s, 'hands', 'magpie', 'Ooh, scones.', 'glad');
    const by = s.troops.filter((t) => lengthOf(t.x - d.x, t.y - d.y) < RULES.supply.r);
    const crew = by.filter((t) => t.o === ME && !t.moving);
    if (crew.length > 3 && by.every((t) => ally(s, t.o, ME))) {
      // off it goes, and whoever stands by it goes along
      const [x, y] = TROLLEY_ROUTE[M.leg];
      const k = lengthOf(x - d.x, y - d.y);
      const v = Math.min(k, 11 * dt);
      const dx = ((x - d.x) / (k || 1)) * v;
      const dy = ((y - d.y) / (k || 1)) * v;
      d.x += dx;
      d.y += dy;
      M.went += v;
      for (const t of crew) {
        t.tx += dx;
        t.ty += dy;
      }
      if (k < 4) M.leg++;
    }
    if (M.leg > 0) speakOnce(s, 'place', 'duchess', 'I am laying your place, next to mine.', 'glad');
    if (M.leg > 1) speakOnce(s, 'half', 'magpie', 'One lump or two? I took both.', 'glad');
    if (M.leg > 2) speakOnce(s, 'near', 'duchess', 'I can hear the cups!', 'glad');
    if (s.day === DEADLINE - 1) {
      once(s, 'last', () => announce(s, 'Thursday. The tea is getting cold', ME, true));
    }
    if (s.t >= M.next) {
      M.next = s.t + DAY * 0.42;
      pounce(s, FOE, (5 + s.day * 3) * push, d.x, d.y);
    }
    flock(s, push, { from: 1 });
    if (M.leg >= TROLLEY_ROUTE.length) endMission(s, true);
    else if (lid) endMission(s, false, 'Friday. The tea is cold, and so is the Duchess.');
  },
  goal: (s) => {
    const M = s.mission;
    const d = DEADLINE - s.t / DAY;
    const all = TROLLEY_ROUTE.reduce((n, p, i) => {
      const q = TROLLEY_ROUTE[i - 1] || TROLLEY_START;
      return n + lengthOf(p[0] - q[0], p[1] - q[1]);
    }, 0);
    return {
      text: 'Walk the trolley to the Duchess',
      k: M.went / all,
      foe: 1 - d / DEADLINE,
      foeText: `Tea is cold in ${daysLeft(d)}`,
    };
  },
  marks: (s) => {
    const d = s.drops.find((d) => d.id === s.mission.cart);
    const p = TROLLEY_ROUTE[s.mission.leg];
    return [
      ...(d
        ? ([
            { at: [d.x, d.y], r: 66 },
            ...nameTags(s, [[d.x, d.y]], 'Tea trolley', 40, () => s.t > 14),
          ] satisfies Mark[])
        : []),
      ...(p ? [{ at: p, r: 30 }] : []),
    ];
  },
  won: ['duchess', 'You came! Nobody ever does. That is your chair now, dear, always.', 'glad'],
};
