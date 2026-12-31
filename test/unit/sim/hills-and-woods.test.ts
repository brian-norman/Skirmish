// Heights, slopes, and whom a forest hides.
import { describe, expect, test } from 'vitest';
import { groundGridOf, height, hidden, steepness, WOOD } from '../../../src/sim/ground/hills-and-woods.ts';
import { RULES } from '../../../src/sim/rules.ts';
import { addStruct, addTroop } from '../../../src/sim/things.ts';
import type { Circle } from '../../../src/sim/types.ts';
import { emptyWar, teamWar } from './small-war.ts';

/** A hill in the middle of the map. Its steps are at 100, 70 and 40 from there. */
const HILL: Circle = [500, 400, 100];
function hillWar(...hills: Circle[]) {
  const war = emptyWar();
  war.hills = hills;
  return war;
}

describe('how high a place is', () => {
  test.each([
    ['at the foot', 101, 0],
    ['on the first step', 99, 1],
    ['on the second', 69, 2],
    ['on the top', 39, 3],
    ['in the middle', 0, 3],
  ])('%s', (_, away, steps) => {
    expect(height(hillWar(HILL), 500 + away, 400)).toBe(steps);
  });

  test('is that of the highest hill, whichever comes first', () => {
    const low: Circle = [590, 400, 100];

    expect(height(hillWar(HILL, low), 505, 400)).toBe(3);
    expect(height(hillWar(low, HILL), 505, 400)).toBe(3);
  });
});

describe('how steep a step is', () => {
  test.each([
    ['straight up', 580, [-1, 0], 1],
    ['straight down', 580, [1, 0], -1],
    ['along the slope', 580, [0, 1], 0],
    ['on the level top', 530, [-1, 0], 0],
    ['on the flat', 700, [-1, 0], 0],
  ] as const)('%s', (_, x, [ux, uy], steep) => {
    expect(steepness(hillWar(HILL), x, 400, ux, uy)).toBeCloseTo(steep, 12);
  });
});

test('the squares say where a forest or a hill may be, and notice new ones', () => {
  const war = hillWar(HILL);
  const at = (x: number, y: number) => {
    const grid = groundGridOf(war);
    return grid.cells[Math.floor(x / 32) * grid.rows + Math.floor(y / 32)];
  };
  expect([at(500, 400), at(100, 100)]).toEqual([2, 0]);

  war.woods.push([500, 400, 50], [100, 100, 50]);

  expect([at(500, 400), at(100, 100), at(800, 700)]).toEqual([3, 1, 0]);
});

describe('a troop in a forest', () => {
  /** A troop of player 0 hides at (500, 400). Player 1 wants to see it, and is a teammate of player 2. */
  function hiding() {
    const war = teamWar(0, 1, 1);
    const troop = addTroop(war, 0, 500, 400);
    troop.land = WOOD;
    return { war, troop };
  }

  test('is hidden from rivals, and not from its own side', () => {
    const { war, troop } = hiding();

    expect(hidden(war, troop, 1)).toBe(true);
    expect(hidden(war, troop, 0)).toBe(false);
  });

  test('is not hidden once it has left', () => {
    const { war, troop } = hiding();
    troop.land = 0;

    expect(hidden(war, troop, 1)).toBe(false);
  });

  test.each([
    ['by a troop close by', 1, RULES.wood.spot - 1, false],
    ['by that of a teammate', 2, RULES.wood.spot - 1, false],
    ['not from further away', 1, RULES.wood.spot, true],
  ])('is seen %s', (_, watcher, away, isHidden) => {
    const { war, troop } = hiding();
    addTroop(war, watcher, 500 + away, 400);

    expect(hidden(war, troop, 1)).toBe(isHidden);
  });

  test.each([
    ['near one of theirs', 1, 110, false],
    ['near that of a teammate', 2, 110, false],
    ['further from it', 1, 115, true],
    ['near its own', 0, 60, true],
  ])('is seen from a building: %s', (_, owner, away, isHidden) => {
    const { war, troop } = hiding();
    addStruct(war, 'barracks', owner, 500 + away, 400);

    expect(hidden(war, troop, 1)).toBe(isHidden);
  });
});
