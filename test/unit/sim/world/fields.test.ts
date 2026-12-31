// The sums that a land built of parts is made of, at chosen points.
import { describe, expect, test } from 'vitest';
import { blank } from '../../../../src/sim/world/blank.ts';
import {
  cutField,
  islandField,
  joinFields,
  landStrip,
  noiseField,
  pointTowards,
} from '../../../../src/sim/world/fields.ts';

const aMap = () => blank({ players: 2, w: 1000, h: 800, seed: 3 });

describe('landStrip', () => {
  test.each([
    { name: 'on its line, its whole radius', x: 50, y: 0, expected: 30 },
    { name: 'on its shore, 0', x: 50, y: 30, expected: 0 },
    { name: 'beside it, below 0', x: 50, y: 40, expected: -10 },
    { name: 'past its end, below 0', x: 150, y: 0, expected: -20 },
  ])('$name', ({ x, y, expected }) => {
    expect(landStrip(x, y, [0, 0], [100, 0], 30)).toBe(expected);
  });

  test('is a circle when both ends are the same', () => {
    expect(landStrip(3, 4, [0, 0], [0, 0], 10)).toBe(5);
  });
});

describe('joinFields', () => {
  test('far from where two pieces meet, the higher one counts', () => {
    expect(joinFields(100, 0, 50)).toBe(100);
  });

  test('where they meet the corner is filled, by a quarter of the rounding at most', () => {
    expect(joinFields(10, 10, 40)).toBe(20);
  });

  test('two shores that meet become land', () => {
    expect(joinFields(-1, -1)).toBeGreaterThan(0);
  });

  test('it does not matter which piece comes first', () => {
    expect(joinFields(12, 30)).toBe(joinFields(30, 12));
  });
});

describe('cutField', () => {
  test('leaves land that is well within both', () => {
    expect(cutField(500, 100)).toBe(100);
  });

  test('takes away land that is not in the second', () => {
    expect(cutField(500, -100)).toBe(-100);
  });

  test('cuts the corner off where the two shores cross', () => {
    expect(cutField(0, 0, 40)).toBe(-10);
  });
});

describe('noiseField', () => {
  test('stays from -1 to 1, also beyond the map', () => {
    const noise = noiseField(aMap(), 90);

    const values = Array.from({ length: 400 }, (_, i) => noise(i * 4 - 300, i * 3 - 200));

    expect(Math.min(...values)).toBeGreaterThanOrEqual(-1);
    expect(Math.max(...values)).toBeLessThanOrEqual(1);
  });

  test('is smooth: a step of one map unit changes little', () => {
    const noise = noiseField(aMap(), 100);

    const changes = Array.from({ length: 900 }, (_, x) => Math.abs(noise(x + 1, 333) - noise(x, 333)));

    // From -1 to 1 within 100 units, at most one and a half times as steep as a straight line
    expect(Math.max(...changes)).toBeLessThanOrEqual((2 / 100) * 1.5 + 1e-9);
  });

  test('draws its numbers when it is made, and none when it is asked', () => {
    const s = aMap();
    const noise = noiseField(s, 100);
    const drawn = s.rng;

    noise(10, 10);

    expect(s.rng).toBe(drawn);
  });
});

describe('pointTowards', () => {
  test.each([
    { angle: 0, far: 0, expected: [500, 400] },
    { angle: 0, far: 1, expected: [1000, 400] },
    { angle: Math.PI / 2, far: 0.5, expected: [500, 600] },
    { angle: Math.PI, far: 1, expected: [0, 400] },
  ])('$far of the way at angle $angle', ({ angle, far, expected }) => {
    const [x, y] = pointTowards(aMap())(angle, far);

    expect(x).toBeCloseTo(expected[0], 6);
    expect(y).toBeCloseTo(expected[1], 6);
  });
});

describe('islandField', () => {
  test('is highest in the middle, half the height of the map', () => {
    expect(islandField(aMap(), 500, 400, 0.5)).toBe(400);
  });

  test.each([0, 0.55, 1])('leaves sea at the edge of the map (square %d)', (square) => {
    expect(islandField(aMap(), 20, 400, square)).toBeCloseTo(0, 9);
    expect(islandField(aMap(), 0, 400, square)).toBeLessThan(0);
  });

  test('has fuller corners when it is square', () => {
    const corner = [150, 130] as const;

    expect(islandField(aMap(), ...corner, 0)).toBeLessThan(0);
    expect(islandField(aMap(), ...corner, 1)).toBeGreaterThan(0);
  });
});
