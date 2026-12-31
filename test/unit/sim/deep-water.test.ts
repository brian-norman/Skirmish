// Lakes and the sea: what is under water, how far the shore is, and which walks stay dry.
import { describe, expect, test } from 'vitest';
import { ashore, deep, dryWay, shoreDist } from '../../../src/sim/ground/deep-water.ts';
import { inside } from '../../../src/sim/geometry.ts';
import type { State } from '../../../src/sim/types.ts';
import { emptyWar, HEIGHT, LAKE, WIDTH, withLake } from './small-war.ts';

/** Land from (100, 100) to (900, 700), and sea round it. */
function island() {
  const war = emptyWar();
  war.coast = [
    [100, 100],
    [900, 100],
    [900, 700],
    [100, 700],
  ];
  return war;
}

test('without water everything is dry, and no shore is near', () => {
  const war = emptyWar();

  expect(deep(war, 500, 400)).toBe(false);
  expect(dryWay(war, 0, 0, WIDTH, HEIGHT)).toBe(true);
  expect(shoreDist(war, 500, 400)).toBe(1e9);
  expect(ashore(war, 500, 400)).toEqual([500, 400]);
});

describe('deep water', () => {
  const CASES: [string, () => State, number, number, boolean][] = [
    ['in the middle of a lake', () => withLake(emptyWar()), 500, 400, true],
    ['just inside its shore', () => withLake(emptyWar()), 401, 400, true],
    ['just outside its shore', () => withLake(emptyWar()), 399, 400, false],
    ['far from it', () => withLake(emptyWar()), 100, 100, false],
    ['on an island', island, 500, 400, false],
    ['just off its coast', island, 99, 400, true],
    ['out at sea', island, 10, 10, true],
    ['beyond the edge of the map', island, -50, 400, true],
    ['in a lake on an island', () => withLake(island()), 500, 400, true],
    ['between lake and sea', () => withLake(island()), 300, 400, false],
  ];

  test.each(CASES)('%s', (_, country, x, y, isDeep) => {
    const war = country();

    expect(deep(war, x, y)).toBe(isDeep);
    expect(deep(war, x, y), 'asked again').toBe(isDeep);
  });

  test('is what the outline says, for every place of a map', () => {
    const war = withLake(emptyWar());
    for (let x = 3; x < WIDTH; x += 7) {
      for (let y = 3; y < HEIGHT; y += 7) expect(deep(war, x, y)).toBe(inside(LAKE, x, y));
    }
  });

  test('is noticed when the lakes are replaced', () => {
    const war = withLake(emptyWar());
    expect(deep(war, 500, 400)).toBe(true);

    war.lakes = [];

    expect(deep(war, 500, 400)).toBe(false);
  });
});

test.each([
  ['from land', 370, 400, 30],
  ['from the water', 410, 400, 10],
  ['from beyond a corner', 397, 296, 5],
])('how far the shore is, %s', (_, x, y, distance) => {
  expect(shoreDist(withLake(emptyWar()), x, y)).toBe(distance);
});

describe('a walk stays dry', () => {
  test.each([
    ['beside the lake', [300, 200], [700, 200], true],
    ['through the lake', [300, 400], [700, 400], false],
    ['across a corner of it', [380, 330], [430, 280], false],
    ['just past that corner', [380, 310], [410, 280], true],
    ['into the lake', [300, 400], [500, 400], false],
    ['a few steps, far from any shore', [100, 100], [110, 100], true],
    ['from beyond the edge of the map', [-20, 400], [700, 400], false],
  ] as const)('%s', (_, [x1, y1], [x2, y2], isDry) => {
    const war = withLake(emptyWar());

    expect(dryWay(war, x1, y1, x2, y2)).toBe(isDry);
    expect(dryWay(war, x2, y2, x1, y1)).toBe(isDry);
  });
});

describe('the nearest dry ground', () => {
  test('is where one is, on land', () => {
    expect(ashore(withLake(emptyWar()), 390, 400)).toEqual([390, 400]);
  });

  test('is the shore that is near, for whoever is in a lake', () => {
    const war = withLake(emptyWar());

    const [x, y] = ashore(war, 410, 400);

    expect(deep(war, x, y)).toBe(false);
    expect(x).toBeLessThanOrEqual(400);
    expect(Math.hypot(x - 410, y - 400)).toBeLessThan(20);
  });

  test('is nowhere when all is water', () => {
    const war = emptyWar();
    war.lakes = [
      [
        [-9e3, -9e3],
        [9e3, -9e3],
        [9e3, 9e3],
        [-9e3, 9e3],
      ],
    ];

    expect(ashore(war, 500, 400)).toEqual([500, 400]);
  });
});
