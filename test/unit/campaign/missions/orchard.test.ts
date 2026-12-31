// The orchard wall: three camps of the Major's attack the twins at every noon.
import { describe, expect, test } from 'vitest';
import type { Point } from '../../../../src/sim/types.ts';
import { orchardMission } from '../../../../src/campaign/missions/orchard.ts';
import { buildingAt, FOE, handOver, heard, marchingTo, ME, setClock, STEP, troopsAt } from './by-hand.ts';

const CAMPS: Point[] = [
  [560, 620],
  [1120, 830],
  [1500, 330],
];
const MASON = 2;
const BEES = 3;
const MASON_HOUSE: Point = [380, 330];
const APIARY: Point = [1180, 440];

const begin = () => orchardMission.build(0, 1, 1);

test('the Major has three camps, and each twin a base', () => {
  const s = begin();

  expect(CAMPS.map((place) => buildingAt(s, place).o)).toEqual([FOE, FOE, FOE]);
  expect(buildingAt(s, MASON_HOUSE)).toMatchObject({ k: 'base', o: MASON });
  expect(buildingAt(s, APIARY)).toMatchObject({ k: 'base', o: BEES });
  expect(orchardMission.goal(s)).toEqual({
    text: 'Take the camps: 0 of 3',
    k: 0,
    foe: 1 - 30 / 40,
    foeText: 'Holding out: Mason 30, Bees 34',
  });
  expect(orchardMission.marks(s).filter((mark) => mark.r)).toHaveLength(3);
});

describe('the attack', () => {
  test('at nine every camp that is still the Major’s gets fresh troops', () => {
    const s = begin();
    handOver(s, ME, [CAMPS[0]]);
    const before = CAMPS.map((place) => troopsAt(s, FOE, place).length);
    setClock(s, 1, 9);

    orchardMission.step(s, STEP, 1);

    const after = CAMPS.map((place) => troopsAt(s, FOE, place).length);
    expect(after.map((count, i) => count - before[i])).toEqual([0, 10, 10]);
    expect(s.troops.some((troop) => troop.o === FOE && troop.moving)).toBe(false);
  });

  test('at noon they set off, each for the nearer twin', () => {
    const s = begin();
    setClock(s, 1, 9);
    orchardMission.step(s, STEP, 1);

    setClock(s, 1, 12);
    orchardMission.step(s, STEP, 1);

    expect(marchingTo(s, FOE, MASON_HOUSE)).toHaveLength(10);
    expect(marchingTo(s, FOE, APIARY)).toHaveLength(20);
  });
});

describe('the end', () => {
  test('the second camp makes the twins talk, and the third wins it', () => {
    const s = begin();
    handOver(s, ME, CAMPS.slice(0, 2));
    orchardMission.step(s, STEP, 1);
    expect(heard(s)).toContain('Beekeeper: “The bees heard my twin say thank you.”');
    expect(s.over).toBeNull();

    handOver(s, MASON, CAMPS.slice(2));
    orchardMission.step(s, STEP, 1);

    expect(s.over).toBe(ME);
  });

  test.each([
    { twin: MASON, name: 'The Mason' },
    { twin: BEES, name: 'The Beekeeper' },
  ])('it is lost with the home of $name', ({ twin, name }) => {
    const s = begin();
    s.players[twin].alive = false;

    orchardMission.step(s, STEP, 1);

    expect(s.over).toBe(FOE);
    expect(s.mission.why).toBe(`${name} has lost their home.`);
  });
});
