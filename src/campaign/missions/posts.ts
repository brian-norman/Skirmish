// Three doors: guard the Duchess's posts from the Magpie.
import { looks, named } from '../costumes.ts';
import { end } from '../ending.ts';
import { owns } from '../holdings.ts';
import { base, posts } from '../maps/settlements.ts';
import { start } from '../maps/start.ts';
import { DOORS, HOUSE, NEST, valley } from '../maps/valley.ts';
import { once } from '../notes.ts';
import { flock } from '../scripts/flock.ts';
import { FOE, ME } from '../seats.ts';
import { say, tell } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { left } from '../wording.ts';

const SHUT = 5;
const SACK = 1.7;

export const postsMission: MissionDefinition<'posts'> = {
  id: 'posts',
  push: 0.7,
  from: 'duchess',
  foe: 'magpie',
  name: 'Three doors',
  task: 'Guard three posts until Saturday',
  piece: 'post',
  look: looks(['post', DOORS]),
  quote:
    'You have been so good to me, dear. Would you mind my three posts? I trust nobody else with the spoons.',
  how: 'The Magpie strips any post she holds, and you lose once her sack is full. She cannot see troops hidden in woods.',
  tip: 'Keep a guard at every door, and send help as soon as the Magpie sets out.',
  build(color, seed, push) {
    const s = start(postsMission, 1700, 1200, color, seed, push);
    valley(s);
    base(s, ME, ...HOUSE, 10);
    base(s, FOE, ...NEST, 16 * push);
    posts(s, ME, DOORS, 5);
    posts(
      s,
      FOE,
      [
        [170, 200],
        [1540, 560],
        [200, 1050],
      ],
      7 * push,
    );
    Object.assign(s.mission, { sack: 0 });
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const lost = DOORS.filter((p) => owns(s, FOE, p)).length;
    M.sack += (lost * dt) / DAY;
    if (s.t > 4) tell(s, 'soup', 'duchess', 'I sent soup, dear. You looked tired.', 'glad');
    if (lost) tell(s, 'lost', 'magpie', "You weren't using it.", 'glad');
    if (M.sack > SACK * 0.6) {
      once(s, 'sack', () => say(s, "The Magpie's sack is more than half full", FOE, true));
    }
    if (s.day === 2) tell(s, 'maid', 'magpie', 'I dusted those spoons for six years.');
    if (s.day === SHUT - 1) once(s, 'last', () => say(s, 'Friday. One more night', ME, true));
    flock(s, push, { from: 0.25, most: 1 + s.day, cap: 34 + s.day * 8, edge: 1.3 });
    if (M.sack >= SACK) end(s, false, 'The sack is full. The Magpie even took the doors.');
    else if (s.day >= SHUT) end(s, true);
  },
  goal: (s) => {
    const n = DOORS.filter((p) => owns(s, ME, p)).length;
    const d = SHUT - s.t / DAY;
    return {
      text: `Guard the posts: ${n} of 3, ${left(d)} to go`,
      k: 1 - d / SHUT,
      foe: s.mission.sack / SACK,
      foeText: "Magpie's sack",
    };
  },
  marks: (s) => [
    ...DOORS.filter((p) => s.t < 8 || !owns(s, ME, p)).map((p) => ({ at: p, r: 46 })),
    ...named(s, DOORS, 'Post', 34, () => s.t > 14),
  ],
  won: ['magpie', 'She was this sweet to me, once. Same house, too.'],
};
