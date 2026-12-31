// Every reason why something cannot be put somewhere, one at a time, and that a little further off it can.
import { describe, expect, test } from 'vitest';
import { blockedAt, offMap, structAt, wallBlockedAt } from '../../../src/sim/placement.ts';
import { NOBODY } from '../../../src/sim/rules.ts';
import { addStruct, addTroop, addWall } from '../../../src/sim/things.ts';
import type { Obstacle, Segment, State } from '../../../src/sim/types.ts';
import { BRIDGE, emptyWar, teamWar, withLake, withRiver } from './small-war.ts';

/** Player 0 builds, player 1 is a rival, player 2 a teammate. */
const aWar = () => teamWar(0, 1, 0);
const having = (add: (war: State) => unknown) => () => {
  const war = aWar();
  add(war);
  return war;
};
const lake = () => withLake(aWar());
const river = () => withRiver(aWar(), BRIDGE);
const forest = having((war) => (war.woods = [[500, 400, 60]]));
const structOf = (owner: number, kind: 'base' | 'barracks') =>
  having((war) => addStruct(war, kind, owner, 500, 400));
const wall = having((war) => addWall(war, 0, 480, 400, 520, 400));
const troopOf = (owner: number) => having((war) => addTroop(war, owner, 500, 400));

describe('a barracks', () => {
  test.each<[string, () => State, number, number, Obstacle]>([
    ['on open ground', aWar, 500, 400, ''],
    ['too near the left edge', aWar, 36, 400, 'Off the map'],
    ['just far enough from it', aWar, 37, 400, ''],
    ['too near the top edge', aWar, 500, 36, 'Off the map'],
    ['too near the right edge', aWar, 964, 400, 'Off the map'],
    ['too near the bottom edge', aWar, 500, 764, 'Off the map'],
    ['in the river', river, 500, 200, 'Water'],
    ['on its bank', river, 444, 200, 'Water'],
    ['just far enough from it', river, 443, 200, ''],
    ['on a bridge', river, 500, 400, 'Water'],
    ['in a lake', lake, 500, 400, 'Water'],
    ['on its shore', lake, 374, 400, 'Water'],
    ['just far enough from it', lake, 373, 400, ''],
    ['in a forest', forest, 500, 400, 'Trees are in the way'],
    ['at the edge of a forest', forest, 426, 400, 'Trees are in the way'],
    ['reaching a little into a forest', forest, 425, 400, ''],
    ['on another building', structOf(0, 'barracks'), 500, 400, 'Something is here'],
    ['too near another building', structOf(NOBODY, 'barracks'), 557, 400, 'Something is here'],
    ['just far enough from it', structOf(NOBODY, 'barracks'), 558, 400, ''],
    ['inside a rival gate', structOf(1, 'base'), 666, 400, 'Inside a rival gate'],
    ['just outside it', structOf(1, 'base'), 667, 400, ''],
    ['inside the gate of a teammate', structOf(2, 'base'), 600, 400, ''],
    ['on a wall', wall, 500, 429, 'A wall is here'],
    ['just far enough from it', wall, 500, 430, ''],
    ['on a rival troop', troopOf(1), 524, 400, 'Troops are here'],
    ['just far enough from it', troopOf(1), 525, 400, ''],
    ['on troops of the same side', troopOf(2), 500, 400, ''],
  ])('%s', (_, map, x, y, obstacle) => {
    expect(blockedAt(map(), 0, 'barracks', x, y)).toBe(obstacle);
  });
});

test.each<[string, () => State, number, number, Obstacle]>([
  ['on whatever is there', structOf(1, 'base'), 500, 400, ''],
  ['in the river', river, 500, 200, ''],
  ['in the corner of the map', aWar, 0, 0, ''],
  ['beyond the edge', aWar, -1, 400, 'Off the map'],
])('an airstrike can land %s', (_, map, x, y, obstacle) => {
  expect(blockedAt(map(), 0, 'strike', x, y)).toBe(obstacle);
});

describe('a piece of wall', () => {
  /** Forty long and level, with its left end here. */
  const from = (x: number, y: number): Segment => ({ x1: x, y1: y, x2: x + 40, y2: y });
  const upright = (x: number, y: number): Segment => ({ x1: x, y1: y, x2: x, y2: y + 40 });

  test.each<[string, () => State, Segment, Obstacle]>([
    ['on open ground', aWar, from(500, 400), ''],
    ['too near the left edge', aWar, from(5, 400), 'Off the map'],
    ['at the left edge', aWar, from(6, 400), ''],
    ['too near the right edge', aWar, from(955, 400), 'Off the map'],
    ['too near the bottom edge', aWar, from(500, 795), 'Off the map'],
    ['with an end in the river', river, from(430, 200), 'Water'],
    ['on the bank', river, from(428, 200), ''],
    ['with an end in a lake', lake, from(361, 400), 'Water'],
    ['on the shore', lake, from(359, 400), ''],
    ['in a forest', forest, from(480, 400), ''],
    ['too near a building', structOf(0, 'barracks'), from(480, 429), 'Something is here'],
    ['just far enough from it', structOf(0, 'barracks'), from(480, 430), ''],
    ['inside a rival gate', structOf(1, 'base'), from(480, 545), 'Inside a rival gate'],
    ['just outside it', structOf(1, 'base'), from(480, 546), ''],
    ['inside a gate of their own', structOf(0, 'base'), from(480, 532), ''],
    ['on another', wall, from(480, 400), 'A wall is here'],
    ['across another', wall, upright(500, 380), 'A wall is here'],
    ['close beside another', wall, from(480, 408), 'A wall is here'],
    ['a little further from it', wall, from(480, 409), ''],
    ['end to end with another', wall, from(520, 400), ''],
    ['at a corner with another', wall, upright(520, 400), ''],
    ['on a rival troop', troopOf(1), from(480, 400), ''],
  ])('%s', (_, map, line, obstacle) => {
    expect(wallBlockedAt(map(), 0, line)).toBe(obstacle);
  });

  test('that is about to be laid counts as well', () => {
    const war = aWar();

    expect(wallBlockedAt(war, 0, from(500, 400), [from(500, 405)])).toBe('A wall is here');
    expect(wallBlockedAt(war, 0, from(500, 400), [from(540, 400)])).toBe('');
  });
});

test.each([
  [0, 0, false],
  [1000, 800, false],
  [-1, 400, true],
  [500, -1, true],
  [1001, 400, true],
  [500, 801, true],
])('(%i, %i) is off the map: %s', (x, y, isOff) => {
  expect(offMap(emptyWar(), x, y)).toBe(isOff);
});

test('a building is found from a little beyond its rim', () => {
  const war = emptyWar();
  const barracks = addStruct(war, 'barracks', 0, 500, 400);

  expect(structAt(war, 532, 400)).toBe(barracks);
  expect(structAt(war, 533, 400)).toBeUndefined();
  expect(structAt(war, 522, 400, 0)).toBeUndefined();
});
