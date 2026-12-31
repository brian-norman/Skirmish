// The pantry: open the Duchess's stashes of crates before they are moved.
import { expect, test } from 'vitest';
import { pantryMission } from '../../../../src/campaign/missions/pantry.ts';
import type { MissionWar } from '../../../../src/sim/types.ts';
import {
  FOE,
  ME,
  THIRD as MAGPIE,
  begin,
  countHeadedFor,
  linesOf,
  placesOf,
  runScript,
  setClock,
} from './staging.ts';

/** Takes stashes away until so many are left. */
function leaveStashes(s: MissionWar<'pantry'>, count: number) {
  s.drops = s.drops.filter((drop) => drop.own === FOE).slice(0, count);
}

test('six guarded stashes, each with a wall towards the player', () => {
  const s = begin(pantryMission);

  expect(s.drops).toHaveLength(6);
  for (const { x, y, own } of s.drops) {
    expect(own).toBe(FOE);
    const isBeside = (place: { x: number; y: number }) => Math.hypot(place.x - x, place.y - y) < 100;
    expect(s.troops.filter((troop) => troop.o === FOE && isBeside(troop)).length).toBeGreaterThan(12);
    const walls = s.walls.map((wall) => ({ x: wall.x1, y: wall.y1 })).filter(isBeside);
    expect(walls.length).toBeGreaterThan(3);
    const middle = walls.reduce((sum, wall) => sum + wall.x, 0) / walls.length;
    expect(middle, 'to the west').toBeLessThan(x);
  }
  expect(s.players[MAGPIE].team).toBe(s.players[ME].team);
  expect(placesOf(s, 'castle', FOE)).toHaveLength(2);
  expect(pantryMission.goal(s)).toMatchObject({ text: 'Empty the pantry: 6 stashes left', k: 0 });
});

test('the panel counts down to one stash', () => {
  const s = begin(pantryMission);
  leaveStashes(s, 1);
  expect(pantryMission.goal(s).text).toBe('Empty the pantry: 1 stash left');
});

test('the Duchess notices the first that is gone', () => {
  const s = begin(pantryMission);
  leaveStashes(s, 5);
  runScript(pantryMission, s);
  expect(linesOf(s)).toContain('Duchess: “That was for guests!”');
});

test('one of the last three goes on a cart, the one furthest from the player', () => {
  const s = begin(pantryMission);
  leaveStashes(s, 3);
  const furthest = s.drops[2];
  expect([furthest.x, furthest.y]).toEqual([1330, 560]);

  runScript(pantryMission, s);
  s.t = 10;

  expect(s.mission.run).toBe(furthest.id);
  expect(linesOf(s)).toContain('They have loaded one on a cart. Head it off!');
  expect(furthest.band).toHaveLength(16);
  expect(pantryMission.marks(s)).toEqual([{ at: [furthest.x, furthest.y], r: 66 }]);
});

test('a loose crate falls just before dusk, once', () => {
  const s = begin(pantryMission);
  setClock(s, 0, 18);

  runScript(pantryMission, s);
  runScript(pantryMission, s);

  expect(s.drops.filter((drop) => drop.own === undefined)).toHaveLength(1);
});

test('the Major marches at noon from the second day on, to our building furthest east', () => {
  const s = begin(pantryMission);
  setClock(s, 0, 9);
  runScript(pantryMission, s);
  expect(s.mission.band).toEqual([]);

  setClock(s, 1, 9);
  runScript(pantryMission, s);
  const band = s.mission.band;
  expect(band).toHaveLength(12);
  setClock(s, 1, 12);
  runScript(pantryMission, s);

  const [nest] = placesOf(s, 'base', MAGPIE);
  expect(countHeadedFor(s, band, nest)).toBe(12);
});

test('it is won when nothing is left', () => {
  const s = begin(pantryMission);
  leaveStashes(s, 0);
  runScript(pantryMission, s);
  expect(s.over).toBe(ME);
});

test('it is lost on the second Monday', () => {
  const s = begin(pantryMission);
  setClock(s, 7);
  runScript(pantryMission, s);
  expect(s.over).toBe(FOE);
});
