// Three doors: guard the Duchess's posts from the Magpie.
import type { MissionWar, PlayerId, Point } from '../../sim/types.ts';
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
/** How full the sack is when the player is warned: a share. */
const SACK_WARNING = 0.6;

/** The Magpie's barracks, in the corners of the valley. */
const MAGPIE_BARRACKS: Point[] = [
  [170, 200],
  [1540, 560],
  [200, 1050],
];

/** For how many seconds all the posts are ringed at the start, and for how many they have their names on. */
const RINGS_SHOWN = 8;
const NAMES_SHOWN = 14;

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
    addBarracks(s, FOE, MAGPIE_BARRACKS, 7 * push);
    Object.assign(s.mission, { sack: 0 });
    return s;
  },
  step(s, dt, push) {
    const postsLost = countPosts(s, FOE);
    s.mission.sack += (postsLost * dt) / DAY;
    tellTheStory(s, postsLost);
    flock(s, push, { from: 0.25, most: 1 + s.day, cap: 34 + s.day * 8, edge: 1.3 });
    if (s.mission.sack >= SACK_SIZE) {
      endMission(s, false, 'The sack is full. The Magpie even took the doors.');
    } else if (s.day >= DAYS_TO_GUARD) endMission(s, true);
  },
  goal(s) {
    const daysToGo = DAYS_TO_GUARD - s.t / DAY;
    return {
      text: `Guard the posts: ${countPosts(s, ME)} of ${POSTS.length}, ${daysLeft(daysToGo)} to go`,
      k: 1 - daysToGo / DAYS_TO_GUARD,
      foe: s.mission.sack / SACK_SIZE,
      foeText: "Magpie's sack",
    };
  },
  marks: (s) => [
    ...POSTS.filter((post) => s.t < RINGS_SHOWN || !ownsBuildingAt(s, ME, post)).map((post) => ({
      at: post,
      r: 46,
    })),
    ...nameTags(s, POSTS, 'Post', 34, () => s.t > NAMES_SHOWN),
  ],
  won: ['magpie', 'She was this sweet to me, once. Same house, too.'],
};

/** How many of the three posts somebody has. */
const countPosts = (s: MissionWar<'posts'>, owner: PlayerId) =>
  POSTS.filter((post) => ownsBuildingAt(s, owner, post)).length;

/** What is said while the player keeps watch. `postsLost` is how many posts the Magpie has now. */
function tellTheStory(s: MissionWar<'posts'>, postsLost: number) {
  if (s.t > 4) speakOnce(s, 'soup', 'duchess', 'I sent soup, dear. You looked tired.', 'glad');
  if (postsLost) speakOnce(s, 'lost', 'magpie', "You weren't using it.", 'glad');
  if (s.mission.sack > SACK_SIZE * SACK_WARNING) {
    once(s, 'sack', () => announce(s, "The Magpie's sack is more than half full", FOE, true));
  }
  if (s.day === 2) speakOnce(s, 'maid', 'magpie', 'I dusted those spoons for six years.');
  if (s.day === DAYS_TO_GUARD - 1) once(s, 'last', () => announce(s, 'Friday. One more night', ME, true));
}
