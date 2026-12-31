// Finding which walls are near, by squares.
import { describe, expect, test } from 'vitest';
import { addWall } from '../../../src/sim/things.ts';
import { wallGridOf, wallsNear } from '../../../src/sim/wall-grid.ts';
import { emptyWar } from './small-war.ts';

describe('a wall', () => {
  // It stands in square (2, 2), which goes from 120 to 180, and is 10 away from the one on its left.
  const wallAt130 = () => {
    const war = emptyWar();
    return { war, wall: addWall(war, 0, 130, 130, 165, 165) };
  };

  test.each([
    ['in its own square', 150, 150, true],
    ['in the square beside it', 110, 150, true],
    ['in the square above it', 150, 110, true],
    ['across the corner', 119, 119, true],
    ['in the square on the other side, which it comes close to', 181, 150, true],
    ['two squares away', 59, 150, false],
    ['far away', 700, 700, false],
  ])('is near: %s', (_, x, y, isNear) => {
    const { war, wall } = wallAt130();

    expect(wallsNear(war, x, y).includes(wall)).toBe(isNear);
  });

  test('can be found by its id', () => {
    const { war, wall } = wallAt130();

    expect(wallGridOf(war).byId.get(wall.id)).toBe(wall);
  });

  test('is listed once in each square, however many there are', () => {
    const { war, wall } = wallAt130();
    const other = addWall(war, 1, 140, 130, 175, 165);

    expect(wallsNear(war, 150, 150)).toEqual([wall, other]);
  });
});

test('all walls may be near a place off the map', () => {
  const war = emptyWar();
  addWall(war, 0, 100, 100, 140, 100);
  addWall(war, 0, 700, 700, 740, 700);

  expect(wallsNear(war, -1, 100)).toBe(war.walls);
  expect(wallsNear(war, 100, 5000)).toBe(war.walls);
});

test('new walls and a new list are noticed', () => {
  const war = emptyWar();
  addWall(war, 0, 100, 100, 140, 100);
  expect(wallsNear(war, 120, 100)).toHaveLength(1);

  addWall(war, 0, 100, 110, 140, 110);
  expect(wallsNear(war, 120, 100)).toHaveLength(2);

  war.walls = [];
  expect(wallsNear(war, 120, 100)).toHaveLength(0);
});
