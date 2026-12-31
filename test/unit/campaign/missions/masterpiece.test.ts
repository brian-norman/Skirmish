// The masterpiece: every friend there is against the Duchess's palace, which has one weak joint.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import type { MissionWar, Point, Rubble } from '../../../../src/sim/types.ts';
import { isInWeakJoint, masterpieceMission } from '../../../../src/campaign/missions/masterpiece.ts';
import { buildingAt, clear, crowd, FOE, heard, marchingTo, ME, setClock, STEP, troopsAt } from './by-hand.ts';

const PALACE: Point = [1480, 540];
const PLAYER_BASE: Point = [240, 1080];
const MAJOR = 5;

const begin = () => masterpieceMission.build(0, 1, 1);

/** The place so far from the palace, in a direction in degrees: 180 is west, 90 south. */
const fromPalace = (degrees: number, distance: number): Point => [
  PALACE[0] + Math.cos((degrees * Math.PI) / 180) * distance,
  PALACE[1] + Math.sin((degrees * Math.PI) / 180) * distance,
];

const wallsInJoint = (s: MissionWar) =>
  s.walls.filter((wall) => wall.o === FOE && isInWeakJoint((wall.x1 + wall.x2) / 2, (wall.y1 + wall.y2) / 2));

test('the palace has two rings of walls, three castles and two barracks, and everyone but the Major has a base', () => {
  const s = begin();
  const hers = s.structs.filter((struct) => struct.o === FOE);

  expect(buildingAt(s, PALACE)).toMatchObject({ k: 'base', o: FOE });
  expect(hers.filter((struct) => struct.k === 'castle')).toHaveLength(3);
  expect(hers.filter((struct) => struct.k === 'barracks')).toHaveLength(4);
  expect(s.structs.filter((struct) => struct.k === 'base').map((struct) => struct.o)).toEqual([
    0, 1, 2, 3, 4, 6,
  ]);
  expect(masterpieceMission.goal(s)).toEqual({
    text: "Take the Duchess's palace",
    k: 0,
    foe: 0,
    foeText: 'The weak joint gives in 4 days',
  });
  expect(masterpieceMission.marks(s)).toEqual([{ at: PALACE, tag: 'Palace', roof: 52 }]);
});

describe('the weak joint', () => {
  test('is in the south west, in both rings of walls', () => {
    expect(isInWeakJoint(...fromPalace(158, 236))).toBe(true);
    expect(isInWeakJoint(...fromPalace(158, 70))).toBe(true);
  });

  test.each([
    { where: 'further south', place: fromPalace(140, 236) },
    { where: 'further west', place: fromPalace(178, 236) },
    { where: 'on the far side', place: fromPalace(-22, 236) },
    { where: 'outside the walls', place: fromPalace(158, 250) },
  ])('is not $where', ({ place }) => {
    expect(isInWeakJoint(...place)).toBe(false);
  });

  test('gives on Friday, and what is broken there is never mended', () => {
    const s = begin();
    const there = fromPalace(158, 236);
    const elsewhere: Rubble = [1700, 540, 1700, 580];
    s.players[FOE].rubble = [[...there, ...there], elsewhere];
    const walls = s.walls.length;
    const weak = wallsInJoint(s).length;
    setClock(s, 4);

    masterpieceMission.step(s, STEP, 1);

    expect(weak).toBeGreaterThan(0);
    expect(wallsInJoint(s)).toEqual([]);
    expect(s.walls).toHaveLength(walls - weak);
    expect(s.players[FOE].rubble).toEqual([elsewhere]);
    expect(s.ev.filter((event) => event.k === 'break')).toHaveLength(weak);
    expect(heard(s)).toContain('A gap opens in the palace walls');
    expect(masterpieceMission.goal(s).foeText).toBe('The gap is mended in 2 days');
  });
});

describe('the week', () => {
  test('a wagon comes every morning but the first, once', () => {
    const s = begin();
    setClock(s, 0, 6);
    masterpieceMission.step(s, STEP, 1);
    expect(s.drops).toEqual([]);

    setClock(s, 1, 6);
    masterpieceMission.step(s, STEP, 1);
    masterpieceMission.step(s, STEP, 1);

    expect(s.drops).toMatchObject([{ k: 'wagon', x: 860, y: 880 }]);
  });

  test('her guests arrive at dawn', () => {
    const s = begin();
    const before = Sim.troopCount(s, FOE);
    setClock(s, 1, 4);

    masterpieceMission.step(s, STEP, 1);

    expect(Sim.troopCount(s, FOE)).toBe(before + 16);
  });

  test('the Major turns up on Wednesday afternoon', () => {
    const s = begin();
    setClock(s, 2, 15);

    masterpieceMission.step(s, STEP, 1);

    expect(troopsAt(s, MAJOR, [110, 760])).toHaveLength(18);
    expect(heard(s)).toContain('Major: “Reinforcements! Is this the palace?”');
  });

  test('the Major waits outside at noon, and goes in beside the player', () => {
    const s = begin();
    crowd(s, MAJOR, 10, [110, 760]);
    setClock(s, 3, 12);
    masterpieceMission.step(s, STEP, 1);
    expect(marchingTo(s, MAJOR, [800, 860])).toHaveLength(10);

    for (const troop of s.troops) if (troop.o === MAJOR) troop.moving = false;
    crowd(s, ME, 9, [1100, 540]);
    masterpieceMission.step(s, STEP, 1);

    expect(marchingTo(s, MAJOR, PALACE)).toHaveLength(10);
  });

  test('from Thursday her guard marches on the player, more of them each day', () => {
    const s = begin();
    setClock(s, 3, 5);
    masterpieceMission.step(s, STEP, 1);
    expect(marchingTo(s, FOE, PLAYER_BASE)).toHaveLength(8);

    setClock(s, 4, 5);
    masterpieceMission.step(s, STEP, 1);

    expect(marchingTo(s, FOE, PLAYER_BASE)).toHaveLength(8 + 26);
  });

  test('the Duchess is pleased with walls that mend', () => {
    const s = begin();
    s.ev.push({ k: 'mend', o: FOE, n: 1 });

    masterpieceMission.step(s, STEP, 1);

    expect(heard(s)).toContain('Duchess: “The Mason builds so well. I must pay them.”');
  });
});

describe('the end', () => {
  test('it is won when the palace is taken, by the rules of any war', () => {
    const s = begin();
    clear(s, FOE, PALACE, 250);
    crowd(s, ME, 20, PALACE);
    Object.assign(buildingAt(s, PALACE), { capBy: ME, cap: 0.99 });

    for (let i = 0; i < 30; i++) Sim.step(s, STEP);

    expect(s.over).toBe(ME);
  });

  test('it is lost on Sunday', () => {
    const s = begin();
    setClock(s, 6);

    masterpieceMission.step(s, STEP, 1);

    expect(s.over).toBe(FOE);
    expect(s.mission.why).toMatch('Sunday');
  });
});
