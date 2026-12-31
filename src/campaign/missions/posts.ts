// Three doors: guard the Duchess's posts from the Magpie.
import { costumesAt, nameTags } from '../costumes.ts';
import { endMission } from '../ending.ts';
import { ownsBuildingAt } from '../holdings.ts';
import { addBase, addBarracks } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { POSTS, PLAYER_HOUSE, MAGPIE_NEST, layValley } from '../maps/valley.ts';
import { once } from '../notes.ts';
import { flock } from '../scripts/flock.ts';
import { FOE, ME } from '../seats.ts';
import { announce, speakOnce } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { daysLeft } from '../wording.ts';

/** It is won when this many days have passed: on Saturday, as every story starts on a Monday. */
const DAYS_TO_GUARD = 5;
/** It is lost once the Magpie has held posts for this many days, added up over the posts. */
const SACK_SIZE = 1.7;

export const postsMission: MissionDefinition<'posts'> = {
  id: 'posts',
  push: 0.7,
  from: 'duchess',
  foe: 'magpie',
  name: 'Three doors',
  task: 'Guard three posts until Saturday',
  piece: 'post',
  look: costumesAt(['post', POSTS]),
  quote:
    'You have been so good to me, dear. Would you mind my three posts? I trust nobody else with the spoons.',
  how: 'The Magpie strips any post she holds, and you lose once her sack is full. She cannot see troops hidden in woods.',
  tip: 'Keep a guard at every door, and send help as soon as the Magpie sets out.',
  build(color, seed, push) {
    const s = blankMission(postsMission, 1700, 1200, color, seed, push);
    layValley(s);
    addBase(s, ME, ...PLAYER_HOUSE, 10);
    addBase(s, FOE, ...MAGPIE_NEST, 16 * push);
    addBarracks(s, ME, POSTS, 5);
    addBarracks(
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
    const lost = POSTS.filter((p) => ownsBuildingAt(s, FOE, p)).length;
    M.sack += (lost * dt) / DAY;
    if (s.t > 4) speakOnce(s, 'soup', 'duchess', 'I sent soup, dear. You looked tired.', 'glad');
    if (lost) speakOnce(s, 'lost', 'magpie', "You weren't using it.", 'glad');
    if (M.sack > SACK_SIZE * 0.6) {
      once(s, 'sack', () => announce(s, "The Magpie's sack is more than half full", FOE, true));
    }
    if (s.day === 2) speakOnce(s, 'maid', 'magpie', 'I dusted those spoons for six years.');
    if (s.day === DAYS_TO_GUARD - 1) once(s, 'last', () => announce(s, 'Friday. One more night', ME, true));
    flock(s, push, { from: 0.25, most: 1 + s.day, cap: 34 + s.day * 8, edge: 1.3 });
    if (M.sack >= SACK_SIZE) endMission(s, false, 'The sack is full. The Magpie even took the doors.');
    else if (s.day >= DAYS_TO_GUARD) endMission(s, true);
  },
  goal: (s) => {
    const n = POSTS.filter((p) => ownsBuildingAt(s, ME, p)).length;
    const d = DAYS_TO_GUARD - s.t / DAY;
    return {
      text: `Guard the posts: ${n} of 3, ${daysLeft(d)} to go`,
      k: 1 - d / DAYS_TO_GUARD,
      foe: s.mission.sack / SACK_SIZE,
      foeText: "Magpie's sack",
    };
  },
  marks: (s) => [
    ...POSTS.filter((p) => s.t < 8 || !ownsBuildingAt(s, ME, p)).map((p) => ({ at: p, r: 46 })),
    ...nameTags(s, POSTS, 'Post', 34, () => s.t > 14),
  ],
  won: ['magpie', 'She was this sweet to me, once. Same house, too.'],
};
