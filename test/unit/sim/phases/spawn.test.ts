// Buildings training troops: how fast, for whom, and where they come out.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import { spawn } from '../../../../src/sim/phases/spawn.ts';
import { addTroops, eventsOf, openField, STEP } from './field.ts';

const { RULES, HOUR, NOBODY } = Sim;
const distance = (a: { x: number; y: number }, x: number, y: number) =>
  Math.sqrt((a.x - x) ** 2 + (a.y - y) ** 2);

describe('training', () => {
  test.each(['base', 'barracks'] as const)('a %s takes its hours for a troop', (kind) => {
    const s = openField();
    const struct = Sim.addStruct(s, kind, 0, 500, 500);

    spawn(s, RULES[kind].spawnHours * HOUR * 0.99);
    expect(s.troops).toEqual([]);
    spawn(s, RULES[kind].spawnHours * HOUR * 0.02);

    expect(s.troops).toMatchObject([{ o: 0, moving: false }]);
    expect(struct.spawn).toBeCloseTo(0.01);
    expect(eventsOf(s, 'spawn')).toEqual([{ k: 'spawn', id: struct.id }]);
  });

  test('a new troop comes out of the building, and has its post just outside', () => {
    const s = openField();
    Sim.addStruct(s, 'barracks', 0, 500, 500);

    spawn(s, RULES.barracks.spawnHours * HOUR * 1.01);

    const [troop] = s.troops;
    expect(distance(troop, 500, 500)).toBeLessThan(RULES.barracks.r);
    const fromBuilding = distance({ x: troop.tx, y: troop.ty }, 500, 500) - RULES.barracks.r;
    expect(fromBuilding).toBeGreaterThanOrEqual(14);
    expect(fromBuilding).toBeLessThan(32);
  });

  test.each([
    { why: 'a grey building', kind: 'barracks', owner: NOBODY, capBy: NOBODY },
    { why: 'a castle', kind: 'castle', owner: 0, capBy: NOBODY },
    { why: 'a building that rivals are taking', kind: 'barracks', owner: 0, capBy: 1 },
  ] as const)('$why trains nobody', ({ kind, owner, capBy }) => {
    const s = openField();
    const struct = Sim.addStruct(s, kind, owner, 500, 500);
    struct.capBy = capBy;

    spawn(s, STEP);

    expect(struct.spawn).toBe(0);
  });
});

describe('room', () => {
  test('stops all buildings of a player who has none left, and of nobody else', () => {
    const s = openField();
    const own = [Sim.addStruct(s, 'base', 0, 200, 500), Sim.addStruct(s, 'barracks', 0, 400, 500)];
    const rival = Sim.addStruct(s, 'base', 1, 900, 500);
    addTroops(s, 0, RULES.base.houses + RULES.barracks.houses, 300, 300);

    spawn(s, STEP);

    expect(own.map((struct) => struct.spawn)).toEqual([0, 0]);
    expect(rival.spawn).toBeGreaterThan(0);
  });

  test('for one more is given to one building only', () => {
    const s = openField();
    for (const x of [200, 400]) Sim.addStruct(s, 'base', 0, x, 500).spawn = 0.9999;
    addTroops(s, 0, 2 * RULES.base.houses - 1, 300, 300);

    spawn(s, STEP);

    expect(Sim.troopCount(s, 0)).toBe(2 * RULES.base.houses);
  });
});

describe('the pace', () => {
  test.each([
    ['whoever is behind in a duel', { spur: 1.15 }, 1.15],
    ['a campaign rival with a pace of their own', { pace: 0.5 }, 0.5],
    ['somebody with both', { pace: 0.5, spur: 1.15 }, 0.575],
  ])('of %s', (_, more, times) => {
    const s = openField();
    Object.assign(s.players[0], more);
    const quick = Sim.addStruct(s, 'barracks', 0, 300, 500);
    const usual = Sim.addStruct(s, 'barracks', 1, 900, 500);

    spawn(s, 1);

    expect(quick.spawn / usual.spawn).toBeCloseTo(times);
  });
});
