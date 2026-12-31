// What is near and what is far, for the computer players.
import { describe, expect, test } from 'vitest';
import {
  distanceFromGoal,
  distanceToNearest,
  nearestCircle,
  nearestRivalBase,
  nearestTo,
} from '../../../src/ai/places.ts';
import * as Sim from '../../../src/sim.ts';
import type { Circle } from '../../../src/sim.ts';
import { building, duel, field, troops } from './table.ts';

const HERE = { x: 0, y: 0 };

describe('nearestTo', () => {
  test('gives the nearest, wherever it is in the list', () => {
    const near = { x: 3, y: 4 };
    expect(nearestTo([{ x: 60, y: 0 }, near, { x: 0, y: 7 }], HERE)).toBe(near);
  });

  test('gives the first of two that are equally near', () => {
    const first = { x: 5, y: 0 };
    expect(nearestTo([first, { x: 0, y: 5 }], HERE)).toBe(first);
  });

  test('gives null for an empty list', () => {
    expect(nearestTo([], HERE)).toBeNull();
  });
});

test.each([
  [
    'the nearest',
    [
      { x: 60, y: 0 },
      { x: 3, y: 4 },
    ],
    5,
  ],
  ['nothing at all', [], Infinity],
])('distanceToNearest measures the way to %s', (_, list, away) => {
  expect(distanceToNearest(list, HERE)).toBe(away);
});

describe('nearestCircle', () => {
  const near: Circle = [100, 0, 50];
  const far: Circle = [0, 300, 50];

  test('gives the circle nearest to any of the places, not the first of the list', () => {
    expect(nearestCircle([far, near], [HERE], 1000)).toBe(near);
    expect(
      nearestCircle(
        [near, far],
        [
          { x: 0, y: -900 },
          { x: 0, y: 290 },
        ],
        1000,
      ),
    ).toBe(far);
  });

  test('looks no further than it is told', () => {
    expect(nearestCircle([near], [HERE], 100)).toBeNull();
    expect(nearestCircle([near], [HERE], 101)).toBe(near);
  });
});

test('a troop that marches is measured by where it is going', () => {
  const s = duel();
  const [troop] = troops(s, 0, 1, 500, 500);

  Sim.order(s, 0, [troop.id], 900, 500);

  expect(distanceFromGoal(troop, { x: 900, y: 500 })).toBeLessThan(1);
});

test('the base of a teammate is no rival base, however near', () => {
  const s = field({ players: 3 });
  building(s, 'base', 0, 300, 300);
  const friend = building(s, 'base', 1, 500, 300);
  const rival = building(s, 'base', 2, 1700, 300);
  building(s, 'barracks', 2, 350, 300);
  s.players[1].team = s.players[0].team;

  expect(nearestRivalBase(s, s.players[0], friend)).toBe(rival);
});
