// Three doors: guard the Duchess's posts from the Magpie.
import { expect, test } from 'vitest';
import { POSTS } from '../../../../src/campaign/maps/valley.ts';
import { postsMission } from '../../../../src/campaign/missions/posts.ts';
import { DAY } from '../../../../src/campaign/time.ts';
import { FOE, ME, begin, hand, linesOf, placesOf, runScript, setClock } from './staging.ts';

test('the three posts are the player’s from the start, each with a guard', () => {
  const s = begin(postsMission);

  expect(placesOf(s, 'barracks', ME)).toEqual(POSTS);
  for (const [x, y] of POSTS) {
    const guards = s.troops.filter((troop) => troop.o === ME && Math.hypot(troop.x - x, troop.y - y) < 60);
    expect(guards).toHaveLength(5);
  }
  expect(postsMission.goal(s)).toMatchObject({ text: 'Guard the posts: 3 of 3, 5 days to go', k: 0, foe: 0 });
});

test('the posts are pointed out at first, and later only those that are lost', () => {
  const s = begin(postsMission);
  const ringed = () => postsMission.marks(s).flatMap((mark) => (mark.r ? [mark.at] : []));
  expect(ringed()).toEqual(POSTS);

  s.t = 20;
  expect(postsMission.marks(s)).toEqual([]);
  hand(s, FOE, [POSTS[1]]);
  expect(ringed()).toEqual([POSTS[1]]);
});

test('the sack fills faster the more posts the Magpie has', () => {
  const s = begin(postsMission);
  hand(s, FOE, POSTS.slice(0, 2));

  runScript(postsMission, s, DAY / 4);

  expect(s.mission.sack).toBeCloseTo(0.5);
  expect(linesOf(s)).toContain("Magpie: “You weren't using it.”");
});

test('it is lost once the sack is full', () => {
  const s = begin(postsMission);
  s.mission.sack = 1.7;

  runScript(postsMission, s);

  expect(s.over).toBe(FOE);
  expect(s.mission.why).toMatch(/sack is full/);
});

test('it is won on Saturday, whoever has the posts then', () => {
  const s = begin(postsMission);
  setClock(s, 4, 23);
  runScript(postsMission, s);
  expect(linesOf(s)).toContain('Friday. One more night');
  expect(s.over).toBeNull();

  setClock(s, 5);
  runScript(postsMission, s);

  expect(s.over).toBe(ME);
});
