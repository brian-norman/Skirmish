// Long live the Duchess: the player takes her manors before Sunday, and she comes to take them back.
import { describe, expect, test } from 'vitest';
import type { Point } from '../../../../src/sim/types.ts';
import { crowningMission } from '../../../../src/campaign/missions/crowning.ts';
import { buildingAt, FOE, handOver, heard, isNear, marchingTo, ME, setClock, STEP } from './by-hand.ts';

/** From the player's base outwards. */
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
const DUCHESS_MEETS: Point = [1330, 560];

/** The player holds the first so many of the manors. */
function begin(held = 0) {
  const s = crowningMission.build(0, 1, 1);
  handOver(s, ME, MANORS.slice(0, held));
  return s;
}

describe('the map', () => {
  test('all nine manors are hers, and she wears the crown', () => {
    const s = begin();

    expect(MANORS.map((place) => buildingAt(s, place).o)).toEqual(MANORS.map(() => FOE));
    expect(s.crown).toBe(FOE);
    expect(crowningMission.goal(s)).toMatchObject({ text: 'Hold the manors: 0 of 6', k: 0, foe: 0 });
  });

  test('all but the first three have a wall', () => {
    const s = begin();

    const walled = MANORS.map((place) =>
      s.walls.some((wall) => isNear({ x: wall.x1, y: wall.y1 }, place, 90)),
    );

    expect(walled).toEqual([false, false, false, true, true, true, true, true, true]);
  });

  test('manors look like manors, and their names go as they are taken', () => {
    const s = begin(2);
    s.t = 10;

    expect(crowningMission.look?.(s, { ...buildingAt(s, MANORS[0]), own: undefined })).toBe('manor');
    expect(crowningMission.marks(s)).toHaveLength(7);
  });
});

describe('her marches', () => {
  test('in the morning she gathers for the manor nearest to her', () => {
    const s = begin(4);
    setClock(s, 1, 5);

    crowningMission.step(s, STEP, 1);

    expect(s.mission.off).toEqual([800, 590, 800, 590]);
    expect(marchingTo(s, FOE, DUCHESS_MEETS)).not.toHaveLength(0);
  });

  test('in the evening for the second nearest', () => {
    const s = begin(4);
    setClock(s, 1, 16);

    crowningMission.step(s, STEP, 1);

    expect(s.mission.eve?.off).toEqual([860, 900, 860, 900]);
  });

  test('without a manor to take back, she comes for the player from the third day on', () => {
    const s = begin();
    setClock(s, 1, 5);
    crowningMission.step(s, STEP, 1);
    expect(s.mission.off).toBeUndefined();

    setClock(s, 2, 5);
    crowningMission.step(s, STEP, 1);

    expect(s.mission.off).toEqual([230, 1010, 230, 1010]);
  });
});

describe('the end', () => {
  test('five manors make her wonder, and are not enough', () => {
    const s = begin(5);

    crowningMission.step(s, STEP, 1);

    expect(heard(s)).toContain('Duchess: “Who is going to clap? You used to, dear.”');
    expect(s.over).toBeNull();
  });

  test('six win it', () => {
    const s = begin(6);

    crowningMission.step(s, STEP, 1);

    expect(s.over).toBe(ME);
  });

  test('on Sunday she is crowned', () => {
    const s = begin(5);
    setClock(s, 6);

    crowningMission.step(s, STEP, 1);

    expect(s.over).toBe(FOE);
    expect(s.mission.why).toMatch('Sunday');
  });
});
