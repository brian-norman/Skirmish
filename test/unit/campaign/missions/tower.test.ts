// The high ground, again: the player holds a hilltop while the Mason builds, and the Major charges it.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import type { Point } from '../../../../src/sim/types.ts';
import { towerMission } from '../../../../src/campaign/missions/tower.ts';
import {
  clear,
  crowd,
  DAY,
  FOE,
  heard,
  marchingTo,
  ME,
  NOBODY,
  setClock,
  STEP,
  troopsAt,
} from './by-hand.ts';

const TOP: Point = [800, 550];
const MASON = 2;

const begin = () => towerMission.build(0, 1, 1);

/** The Major has been driven off, and the player stands there instead. */
function heldTop() {
  const s = begin();
  clear(s, FOE, TOP);
  crowd(s, ME, 10, TOP);
  return s;
}

describe('the map', () => {
  test('the Major is on the top already, and the player has a castle to put there', () => {
    const s = begin();

    expect(troopsAt(s, FOE, TOP)).toHaveLength(12);
    expect(Sim.troopCount(s, ME)).toBe(22);
    expect(s.players[ME].inv.castle).toBe(1);
    expect(s.structs.filter((struct) => struct.o === NOBODY)).toHaveLength(2);
  });

  test('the top is ringed until somebody of ours has held it', () => {
    const s = heldTop();
    expect(towerMission.marks(s)).toEqual([{ at: TOP, r: 92 }]);

    towerMission.step(s, STEP, 1);

    expect(towerMission.marks(s)).toEqual([]);
  });
});

describe('holding the top', () => {
  test('a day alone up there is a day of building', () => {
    const s = heldTop();

    towerMission.step(s, DAY, 1);

    expect(s.mission.held).toBe(1);
    expect(towerMission.goal(s)).toMatchObject({
      text: 'Guard the builders: 1.0 of 3 days',
      k: 1 / 3,
      foe: 0,
    });
  });

  test('the Major pulls it down while alone there', () => {
    const s = begin();

    towerMission.step(s, DAY, 1);

    expect(s.mission).toMatchObject({ held: 0, built: 1 });
  });

  test('nothing happens while both are there', () => {
    const s = begin();
    crowd(s, ME, 1, TOP);

    towerMission.step(s, DAY, 1);

    expect(s.mission).toMatchObject({ held: 0, built: 0, zone: { who: NOBODY, mixed: true } });
  });

  test('builders come up once it is safe', () => {
    const s = heldTop();
    s.mission.held = 0.5;

    towerMission.step(s, STEP, 1);

    expect(marchingTo(s, MASON, TOP)).toHaveLength(6);
  });
});

test('a column forms up two hours before its time, and charges at four', () => {
  const s = begin();
  setClock(s, 0, 14.5);
  towerMission.step(s, STEP, 1);
  expect(troopsAt(s, FOE, [1480, 560])).toHaveLength(10);
  expect(marchingTo(s, FOE, TOP)).toHaveLength(0);

  setClock(s, 0, 16);
  towerMission.step(s, STEP, 1);

  expect(marchingTo(s, FOE, TOP)).toHaveLength(10);
  expect(heard(s)).toContain('The Major charges the hill');
});

describe('the end', () => {
  test('after three days the tower stands, and is the Mason’s', () => {
    const s = heldTop();
    s.mission.held = 3;

    towerMission.step(s, STEP, 1);

    expect(s.over).toBe(ME);
    expect(s.structs.at(-1)).toMatchObject({ k: 'castle', o: MASON, x: TOP[0], y: TOP[1] });
  });

  test('it is lost once the Major has had two and a half', () => {
    const s = begin();
    s.mission.built = 2.5;

    towerMission.step(s, STEP, 1);

    expect(s.over).toBe(FOE);
    expect(s.mission.why).toMatch('pulled the tower down');
  });
});
