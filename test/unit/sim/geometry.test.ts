// Lines, outlines and circles. `segDist` is in simulation.test.ts.
import { describe, expect, test } from 'vitest';
import {
  cross,
  inAnyCircle,
  inside,
  nearestPointOn,
  segmentGap,
  shortened,
  sideOfLine,
} from '../../../src/sim/geometry.ts';
import type { Circle, Outline, Segment } from '../../../src/sim/types.ts';

const line = (x1: number, y1: number, x2: number, y2: number): Segment => ({ x1, y1, x2, y2 });
const FLAT = line(0, 0, 10, 0);

test('the two sides of a line have different signs, and on it there is none', () => {
  expect(sideOfLine(0, 0, 10, 0, 5, 3)).toBeGreaterThan(0);
  expect(sideOfLine(0, 0, 10, 0, 5, -3)).toBeLessThan(0);
  expect(sideOfLine(0, 0, 10, 0, 25, 0)).toBe(0);
});

describe('whether two lines cross', () => {
  test.each([
    ['through the middle', line(5, -5, 5, 5), true],
    ['slanted', line(1, -1, 9, 1), true],
    ['beside it', line(15, -5, 15, 5), false],
    ['stopping short', line(5, 1, 5, 5), false],
    ['side by side', line(0, 1, 10, 1), false],
    ['touching with an end', line(5, 0, 5, 5), false],
    ['sharing an end', line(10, 0, 10, 5), false],
    ['one on the other', line(2, 0, 8, 0), false],
  ])('%s', (_, other, crosses) => {
    expect(cross(FLAT.x1, FLAT.y1, FLAT.x2, FLAT.y2, other)).toBe(crosses);
    expect(cross(other.x1, other.y1, other.x2, other.y2, FLAT)).toBe(crosses);
  });
});

describe('the gap between two lines', () => {
  test.each([
    ['crossing', line(5, -5, 5, 5), 0],
    ['side by side', line(0, 4, 10, 4), 4],
    ['an end over the middle', line(5, 2, 5, 9), 2],
    ['end to end', line(13, 4, 20, 4), 5],
  ])('%s', (_, other, gap) => {
    expect(segmentGap(FLAT, other)).toBe(gap);
    expect(segmentGap(other, FLAT)).toBe(gap);
  });
});

describe('a line made shorter', () => {
  test('loses as much at each end', () => {
    expect(shortened(line(0, 0, 30, 40), 5)).toEqual(line(3, 4, 27, 36));
  });

  test('stays as it is when it has no length', () => {
    expect(shortened(line(2, 3, 2, 3), 5)).toEqual(line(2, 3, 2, 3));
  });
});

test.each([
  ['beside it', 4, 7, [4, 0]],
  ['before its start', -5, 3, [0, 0]],
  ['past its end', 15, 3, [10, 0]],
])('the nearest point of a line, seen from %s', (_, x, y, nearest) => {
  expect(nearestPointOn(FLAT, x, y)).toEqual(nearest);
});

test('a line without length has one nearest point', () => {
  expect(nearestPointOn(line(2, 3, 2, 3), 50, 50)).toEqual([2, 3]);
});

describe('inside an outline', () => {
  // A square with a bay in its right side.
  const BAY: Outline = [
    [0, 0],
    [10, 0],
    [10, 4],
    [4, 5],
    [10, 6],
    [10, 10],
    [0, 10],
  ];

  test.each([
    ['in the land', 2, 5, true],
    ['above the bay', 8, 2, true],
    ['below the bay', 8, 8, true],
    ['in the bay', 8, 5, false],
    ['to the left', -1, 5, false],
    ['to the right', 11, 5, false],
    ['level with a corner', -1, 4, false],
  ])('%s', (_, x, y, isInside) => {
    expect(inside(BAY, x, y)).toBe(isInside);
    expect(inside(BAY.toReversed(), x, y)).toBe(isInside);
  });

  test('nothing is inside an empty one', () => {
    expect(inside([], 0, 0)).toBe(false);
  });
});

describe('in any circle', () => {
  const CIRCLES: Circle[] = [
    [0, 0, 5],
    [20, 0, 3],
  ];

  test.each([
    ['in the first', 3, 3, 0, true],
    ['in the second', 21, 1, 0, true],
    ['between them', 10, 0, 0, false],
    ['on the rim', 5, 0, 0, false],
    ['near enough', 10, 0, 8, true],
    ['not far enough in', 4, 0, -2, false],
  ])('%s', (_, x, y, pad, isIn) => {
    expect(inAnyCircle(CIRCLES, x, y, pad)).toBe(isIn);
  });
});
