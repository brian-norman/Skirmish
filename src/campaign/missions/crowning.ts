// Long live the Duchess: hold most of the Duchess's manors before she is crowned.
import * as Sim from '../../sim.ts';
import { atan2, RULES } from '../../sim.ts';
import type { Point } from '../../sim/types.ts';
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
    addBase(s, ME, 230, 1010, 16);
    addBase(s, FIRST_PAL, 230, 420, 10);
    addBase(s, FIRST_PAL + 1, 640, 1090, 10);
    addBase(s, FOE, 1640, 300, 30 * push);
    MANORS.forEach((p, i) => {
      addBarracks(s, FOE, [p], (4 + i * 1.6) * push);
      if (i > 2) {
        const a = Math.round((atan2(1010 - p[1], 230 - p[0]) / FULL_CIRCLE) * 360);
        addWalls(s, FOE, wallArc(...p, 88, a - 75, a + 75));
      }
    });
    Sim.addStruct(s, 'castle', FOE, 1420, 640);
    Object.assign(s.players[ME].inv, { strike: 1 });
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const mine = MANORS.filter((p) => weOwnBuildingAt(s, p));
    const n = mine.length;
    const far = (p: Point) => lengthOf(p[0] - 1640, p[1] - 300);
    speakOnce(s, 'hello', 'duchess', 'Do stand up straight, everyone.');
    if (n) speakOnce(s, 'one', 'duchess', 'That was my summer house!', 'cross');
    if (n > 2) speakOnce(s, 'three', 'magpie', 'Is the crown heavy? Asking for me.', 'glad');
    if (n > 4) speakOnce(s, 'five', 'duchess', 'Who is going to clap? You used to, dear.');
    if (s.day === 2) speakOnce(s, 'pillow', 'major', 'I still have the cushion.', 'glad');
    if (s.day === DEADLINE - 1) {
      once(s, 'last', () => announce(s, 'Saturday. She is trying on the robe', FOE, true));
    }
    raid(
      s,
      () => {
        const [p] = [...mine].sort((a, b) => far(a) - far(b));
        const b = baseOf(s, ME);
        const at = p || (s.day > 1 && b && [b.x, b.y]);
        return at && { n: (8 + s.day * 6) * push, x: at[0], y: at[1], meet: [1330, 560], home: 12 };
      },
      { at: 5, go: 8 },
    );
    raid(
      s,
      () => {
        const p = [...mine].sort((a, b) => far(a) - far(b))[1];
        return p && s.day > 0 && { n: (4 + s.day * 5) * push, x: p[0], y: p[1], meet: [1330, 560], home: 12 };
      },
      { at: 16, go: 19, M: (M.eve ||= {}) },
    );
    raid(
      s,
      () => {
        const h = baseOf(s, FIRST_PAL + 1);
        const [p] = MANORS.filter((p) => !weOwnBuildingAt(s, p)).sort(
          (a, b) => lengthOf(a[0] - 640, a[1] - 1090) - lengthOf(b[0] - 640, b[1] - 1090),
        );
        return h && p && s.day > 0 && { n: 8 + s.day * 3, x: p[0], y: p[1], meet: [720, 990] };
      },
      { o: FIRST_PAL + 1 },
    );
    flock(s, 1, { o: FIRST_PAL, from: 0.5 });
    if (n >= MANORS_NEEDED) endMission(s, true);
    else if (s.day >= DEADLINE) {
      endMission(s, false, 'Sunday. The crown is on, and she can no longer hear you.');
    }
  },
  goal: (s) => {
    const n = MANORS.filter((p) => weOwnBuildingAt(s, p)).length;
    const d = DEADLINE - s.t / DAY;
    return {
      text: `Hold the manors: ${n} of ${MANORS_NEEDED}`,
      k: n / MANORS_NEEDED,
      foe: 1 - d / DEADLINE,
      foeText: `The coronation is in ${daysLeft(d)}`,
    };
  },
  marks: (s) => [
    ...(s.t < 8 ? MANORS.map((p) => ({ at: p, r: 46 })) : []),
    ...nameTags(s, MANORS, 'Manor', 38),
  ],
  won: ['duchess', 'It is only a hat, dears. Do give it back. No? Then I shall take your Mason.', 'cross'],
};
