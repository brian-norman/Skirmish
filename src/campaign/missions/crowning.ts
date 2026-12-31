// Long live the Duchess: hold most of the Duchess's manors before she is crowned.
import * as Sim from '../../sim.ts';
import { atan2, RULES } from '../../sim.ts';
import type { Point } from '../../sim/types.ts';
import { looks, named } from '../costumes.ts';
import { end } from '../ending.ts';
import { hyp, TAU } from '../geometry.ts';
import { home, ours } from '../holdings.ts';
import { grove } from '../maps/landscape.ts';
import { arc, base, posts, wall } from '../maps/settlements.ts';
import { start } from '../maps/start.ts';
import { once } from '../notes.ts';
import { flock } from '../scripts/flock.ts';
import { raid } from '../scripts/marches.ts';
import { FOE, ME, PAL } from '../seats.ts';
import { say, tell } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { left } from '../wording.ts';

const MANOR: Point[] = [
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

const MANORS = 6;
const SUNDAY = 6;

export const crowningMission: MissionDefinition<'crowning'> = {
  id: 'crowning',
  push: 0.75,
  star: 'duchess',
  from: 'major',
  foe: 'duchess',
  pals: ['magpie', 'major'],
  name: 'Long live the Duchess',
  task: `Hold ${MANORS} of her ${MANOR.length} manors before Sunday`,
  piece: 'manor',
  look: looks(['manor', MANOR]),
  quote: 'They crown her on Sunday, in real gold! I was to hold the cushion.',
  how: `She already wears it, so every manor you take brings ${RULES.crown.barracks} troops over to you. Her army comes to take one back each morning.`,
  tip: 'Begin with the nearest. Each brings you the troops for the next, so do not stop to rest.',
  build(color, seed, push) {
    const s = start(crowningMission, 1900, 1250, color, seed, push);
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
    base(s, ME, 230, 1010, 16);
    base(s, PAL, 230, 420, 10);
    base(s, PAL + 1, 640, 1090, 10);
    base(s, FOE, 1640, 300, 30 * push);
    MANOR.forEach((p, i) => {
      posts(s, FOE, [p], (4 + i * 1.6) * push);
      if (i > 2) {
        const a = Math.round((atan2(1010 - p[1], 230 - p[0]) / TAU) * 360);
        wall(s, FOE, arc(...p, 88, a - 75, a + 75));
      }
    });
    Sim.addStruct(s, 'castle', FOE, 1420, 640);
    Object.assign(s.players[ME].inv, { strike: 1 });
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const mine = MANOR.filter((p) => ours(s, p));
    const n = mine.length;
    const far = (p: Point) => hyp(p[0] - 1640, p[1] - 300);
    tell(s, 'hello', 'duchess', 'Do stand up straight, everyone.');
    if (n) tell(s, 'one', 'duchess', 'That was my summer house!', 'cross');
    if (n > 2) tell(s, 'three', 'magpie', 'Is the crown heavy? Asking for me.', 'glad');
    if (n > 4) tell(s, 'five', 'duchess', 'Who is going to clap? You used to, dear.');
    if (s.day === 2) tell(s, 'pillow', 'major', 'I still have the cushion.', 'glad');
    if (s.day === SUNDAY - 1) {
      once(s, 'last', () => say(s, 'Saturday. She is trying on the robe', FOE, true));
    }
    raid(
      s,
      () => {
        const [p] = [...mine].sort((a, b) => far(a) - far(b));
        const b = home(s, ME);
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
        const h = home(s, PAL + 1);
        const [p] = MANOR.filter((p) => !ours(s, p)).sort(
          (a, b) => hyp(a[0] - 640, a[1] - 1090) - hyp(b[0] - 640, b[1] - 1090),
        );
        return h && p && s.day > 0 && { n: 8 + s.day * 3, x: p[0], y: p[1], meet: [720, 990] };
      },
      { o: PAL + 1 },
    );
    flock(s, 1, { o: PAL, from: 0.5 });
    if (n >= MANORS) end(s, true);
    else if (s.day >= SUNDAY) end(s, false, 'Sunday. The crown is on, and she can no longer hear you.');
  },
  goal: (s) => {
    const n = MANOR.filter((p) => ours(s, p)).length;
    const d = SUNDAY - s.t / DAY;
    return {
      text: `Hold the manors: ${n} of ${MANORS}`,
      k: n / MANORS,
      foe: 1 - d / SUNDAY,
      foeText: `The coronation is in ${left(d)}`,
    };
  },
  marks: (s) => [...(s.t < 8 ? MANOR.map((p) => ({ at: p, r: 46 })) : []), ...named(s, MANOR, 'Manor', 38)],
  won: ['duchess', 'It is only a hat, dears. Do give it back. No? Then I shall take your Mason.', 'cross'],
};
