// Walking the Major home: the Major goes from place to place, and only while the road ahead is clear.
import { describe, expect, test } from 'vitest';
import type { MissionWar, Point } from '../../../../src/sim/types.ts';
import { medalMission } from '../../../../src/campaign/missions/medal.ts';
import { clear, FOE, handOver, heard, marchingTo, ME, setClock, STEP, troopsAt } from './by-hand.ts';

const MAJOR = 3;
const FIRST_STOP: Point = [1500, 330];
const SECOND_STOP: Point = [1230, 420];
const ROADBLOCKS: Point[] = [
  [1250, 350],
  [970, 230],
  [720, 450],
];
const HOME: Point = [240, 850];

const begin = () => medalMission.build(0, 1, 1);

const squad = (s: MissionWar) => s.troops.filter((troop) => troop.o === MAJOR);

function putSquad(s: MissionWar, [x, y]: Point) {
  for (const troop of squad(s)) Object.assign(troop, { x, y });
}

/** The Major stands at the first stop, and the first roadblock is ahead. */
function atFirstStop() {
  const s = begin();
  putSquad(s, FIRST_STOP);
  return s;
}

test('the Major is far from home with twenty troops, and three roadblocks are in between', () => {
  const s = begin();

  expect(troopsAt(s, MAJOR, [1690, 200])).toHaveLength(20);
  expect(s.players[MAJOR].ai).toBe(false);
  expect(ROADBLOCKS.map((place) => troopsAt(s, FOE, place).length)).toEqual([12, 10, 8]);
  expect(medalMission.goal(s)).toMatchObject({
    text: 'Walk the Major home',
    foeText: '20 troops left with the Major',
  });
});

describe('the walk', () => {
  test('begins at once, as nobody is at the first stop', () => {
    const s = begin();
    s.n = 0;

    medalMission.step(s, STEP, 1);

    expect(marchingTo(s, MAJOR, FIRST_STOP)).toHaveLength(20);
    expect(medalMission.marks(s)).toEqual([
      { at: s.mission.at, r: 50 },
      { at: FIRST_STOP, r: 30 },
    ]);
  });

  test('halts while the road ahead is blocked', () => {
    const s = atFirstStop();

    medalMission.step(s, STEP, 1);

    expect(squad(s).some((troop) => troop.moving)).toBe(false);
    expect(medalMission.goal(s).text).toBe('Clear the road for the Major');
    expect(heard(s)).toContain('Major: “I am not hiding. This is tactics.”');
  });

  test('goes on once the roadblock is taken and its troops are gone', () => {
    const s = atFirstStop();
    clear(s, FOE, SECOND_STOP, 200);
    handOver(s, ME, [ROADBLOCKS[0]]);

    medalMission.step(s, STEP, 1);

    expect(marchingTo(s, MAJOR, SECOND_STOP)).toHaveLength(20);
    expect(medalMission.goal(s).text).toBe('Walk the Major home');
  });
});

test('hunters set out on the third morning, for where the Major is', () => {
  const s = begin();
  setClock(s, 2, 10);

  medalMission.step(s, STEP, 1);

  expect(marchingTo(s, FOE, s.mission.at!)).toHaveLength(5);
  expect(heard(s)).toContain('The Duchess sends someone after the Major');
});

describe('the end', () => {
  test('it is won when the Major is at the player’s base', () => {
    const s = begin();
    s.mission.leg = 5;
    putSquad(s, HOME);

    medalMission.step(s, STEP, 1);

    expect(s.over).toBe(ME);
  });

  test('it is lost with the last of the squad', () => {
    const s = begin();
    s.troops = s.troops.filter((troop) => troop.o !== MAJOR);

    medalMission.step(s, STEP, 1);

    expect(s.over).toBe(FOE);
    expect(s.mission.why).toMatch('arrested');
  });
});
