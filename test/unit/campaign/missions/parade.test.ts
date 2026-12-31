// The parade: six columns march from east to west, over the bridges.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import type { Point } from '../../../../src/sim/types.ts';
import { northShare, paradeMission } from '../../../../src/campaign/missions/parade.ts';
import { crowd, FOE, heard, marchingTo, ME, setClock, STEP } from './by-hand.ts';

const EXIT: Point = [20, 540];
const NORTH_BRIDGE: Point = [1130, 250];

const begin = () => paradeMission.build(0, 1, 1);

/** The column at this place in the list, 0 being the first, sets off now. */
function columnSetsOff(index: number) {
  const s = begin();
  s.mission.sent = index;
  s.mission.band = crowd(s, FOE, 20, [1660, 540]).map((troop) => troop.id);
  setClock(s, 9);
  paradeMission.step(s, STEP, 1);
  return s;
}

/** The last column has been sent, and these are all that are left of it. */
function lastColumn(place: Point, count: number) {
  const s = begin();
  s.mission.sent = 6;
  s.mission.march = crowd(s, FOE, count, place).map((troop) => troop.id);
  return s;
}

describe('how much of a column takes the north bridge', () => {
  test.each([
    { push: 1.4, share: 0.4, why: 'never more than this' },
    { push: 1, share: 0.22, why: 'less when the mission is easier' },
    { push: 0.5, share: 0.1, why: 'never less than this' },
  ])('$share at a push of $push: $why', ({ push, share }) => {
    expect(northShare(push)).toBeCloseTo(share);
  });
});

test('at first the two bridges are ringed, for ten seconds', () => {
  const s = begin();

  expect(Sim.troopCount(s, ME)).toBe(28);
  expect(paradeMission.goal(s)).toMatchObject({ text: 'Stop the parade: column 1 of 6', k: 0, foe: 0 });
  expect(paradeMission.marks(s)).toEqual([
    { at: [1257, 540], r: 66 },
    { at: [1262, 250], r: 66 },
  ]);
  s.t = 10;
  expect(paradeMission.marks(s)).toEqual([]);
});

describe('columns', () => {
  test('the first takes the big bridge, all of it', () => {
    const s = columnSetsOff(0);

    expect(marchingTo(s, FOE, EXIT)).toHaveLength(20);
    expect(heard(s)).toContain('Column 1 of 6 sets off');
    expect(heard(s)).toContain('Major: “Left! Left! The other left!”');
  });

  test('from the third on, a part goes north', () => {
    const s = columnSetsOff(2);

    expect(marchingTo(s, FOE, EXIT)).toHaveLength(16);
    expect(marchingTo(s, FOE, NORTH_BRIDGE)).toHaveLength(4);
    expect(heard(s)).toContain('Now they use the north bridge too');
  });

  test('the Major rides with the last', () => {
    const s = columnSetsOff(5);

    expect(heard(s)).toContain('Major: “I ride with this one! Where is my horse?”');
    expect(paradeMission.goal(s).text).toBe('Stop the parade: column 6 of 6');
  });

  test('whoever stops on the way is sent on', () => {
    const s = lastColumn([1130, 250], 5);

    paradeMission.step(s, STEP, 1);

    expect(marchingTo(s, FOE, EXIT)).toHaveLength(5);
  });
});

describe('the end', () => {
  test('whoever reaches the edge is off the map, and counted', () => {
    const s = lastColumn([30, 540], 10);
    const before = Sim.troopCount(s, FOE);

    paradeMission.step(s, STEP, 1);

    expect(Sim.troopCount(s, FOE)).toBe(before - 10);
    expect(paradeMission.goal(s).foeText).toBe('10 of 40 got through');
  });

  test('forty through is too many', () => {
    const s = lastColumn([30, 540], 1);
    s.mission.through = 39;

    paradeMission.step(s, STEP, 1);

    expect(s.over).toBe(FOE);
  });

  test('it is won when nobody of the last column is left', () => {
    const s = lastColumn([1130, 250], 1);
    paradeMission.step(s, STEP, 1);
    expect(s.over).toBeNull();

    s.troops = s.troops.filter((troop) => !s.mission.march.includes(troop.id));
    s.n = 0;
    paradeMission.step(s, STEP, 1);

    expect(s.over).toBe(ME);
  });
});
