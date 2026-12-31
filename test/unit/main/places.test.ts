// Measuring places.
import { expect, test } from 'vitest';
import { distance, roundToTenth } from '../../../src/main/places.ts';

test.each([
  { value: 12.34, rounded: 12.3 },
  { value: 12.35, rounded: 12.4 },
  { value: -0.26, rounded: -0.3 },
  { value: 1234.5, rounded: 1234.5 },
  { value: 0.1 + 0.2, rounded: 0.3 },
])('$value in tenths is $rounded', ({ value, rounded }) => {
  expect(roundToTenth(value)).toBe(rounded);
});

test('the distance is the same both ways', () => {
  expect(distance([1, 2], [4, 6])).toBe(5);
  expect(distance([4, 6], [1, 2])).toBe(5);
});
