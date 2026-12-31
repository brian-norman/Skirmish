// The river: how far it is, where one has to wade, and how often a walk crosses it.
import { describe, expect, test } from 'vitest';
import { inWater, onBridge, riverCrossings, riverDist } from '../../../src/sim/ground/river.ts';
import { BRIDGE, emptyWar, HEIGHT, WIDTH, withRiver } from './small-war.ts';

test('without a river nobody wades', () => {
  const war = emptyWar();

  expect(riverDist(war, 500, 400)).toBe(1e9);
  expect(inWater(war, 500, 400)).toBe(false);
  expect(riverCrossings(war, 0, 400, WIDTH, 400)).toBe(0);
});

describe('whoever stands', () => {
  test.each([
    ['in the middle of the river', 500, 200, true],
    ['at its bank', 469, 200, true],
    ['on the bank', 467, 200, false],
    ['far from it', 100, 200, false],
    ['on the bridge', 500, 400, false],
    ['beside the bridge', 500, 425, true],
    ['in the river beyond the map', 500, -10, true],
  ])('%s', (_, x, y, wades) => {
    const war = withRiver(emptyWar(), BRIDGE);

    expect(inWater(war, x, y)).toBe(wades);
    expect(inWater(war, x, y), 'asked again').toBe(wades);
  });

  test('anywhere wades just where the distance says', () => {
    const war = withRiver(emptyWar());
    war.river = [
      [300, 0],
      [600, 350],
      [450, 800],
    ];
    for (let x = 2; x < WIDTH; x += 5) {
      for (let y = 2; y < HEIGHT; y += 11) expect(inWater(war, x, y)).toBe(riverDist(war, x, y) < 32);
    }
  });
});

test.each([
  ['in the middle', 500, 400, true],
  ['at its end', 546, 400, true],
  ['past its end', 547, 400, false],
  ['at its side', 500, 424, true],
  ['past its side', 500, 425, false],
])('on a bridge: %s', (_, x, y, isOn) => {
  expect(onBridge(withRiver(emptyWar(), BRIDGE), x, y)).toBe(isOn);
});

test('a bridge can lie at a slant', () => {
  const war = withRiver(emptyWar(), [500, 400, 0.6, 0.8]);

  expect(onBridge(war, 500 + 0.6 * 45, 400 + 0.8 * 45)).toBe(true);
  expect(onBridge(war, 500 + 0.8 * 45, 400 - 0.6 * 45)).toBe(false);
});

test.each([
  ['along it', [300, 100, 300, 700], 0],
  ['over it', [300, 100, 700, 100], 1],
  ['into it, up to the middle', [300, 100, 499, 100], 0],
] as const)('a walk %s crosses the river so often', (_, [x1, y1, x2, y2], crossings) => {
  expect(riverCrossings(withRiver(emptyWar()), x1, y1, x2, y2)).toBe(crossings);
});

test('a walk across a bend crosses the river twice', () => {
  const war = emptyWar();
  war.river = [
    [500, 0],
    [700, 400],
    [500, 800],
  ];

  expect(riverCrossings(war, 600, 0, 600, 800)).toBe(2);
});
