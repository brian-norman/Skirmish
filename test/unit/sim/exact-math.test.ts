// Angles and lengths, at the places where the sums change from one case to the next. That they are close to the real ones everywhere is in exact.test.ts.
import { describe, expect, test } from 'vitest';
import { atan2, cos, lengthOf, roughAngle, sin, TAU } from '../../../src/sim/exact-math.ts';

const EIGHTH = TAU / 8;
const HALF_A_DEGREE = TAU / 720;

describe('sin and cos', () => {
  test.each([-9, -8, -7, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9])(
    'are right on both sides of %i eighths of a turn',
    (eighths) => {
      for (const angle of [eighths * EIGHTH - 1e-6, eighths * EIGHTH, eighths * EIGHTH + 1e-6]) {
        expect(sin(angle)).toBeCloseTo(Math.sin(angle), 9);
        expect(cos(angle)).toBeCloseTo(Math.cos(angle), 9);
      }
    },
  );

  test('sin of nothing is exactly nothing', () => {
    expect(sin(0)).toBe(0);
  });

  test('what is no number stays none', () => {
    expect(sin(NaN)).toBeNaN();
    expect(cos(Infinity)).toBeNaN();
  });
});

describe.each([
  ['atan2', atan2, 1e-7],
  ['roughAngle', roughAngle, HALF_A_DEGREE],
])('%s', (_, angleOf, error) => {
  test('is close enough all the way round', () => {
    for (let i = 0; i < 720; i++) {
      const y = Math.sin((i * TAU) / 720) * 7;
      const x = Math.cos((i * TAU) / 720) * 7;
      const difference = Math.abs(angleOf(y, x) - Math.atan2(y, x));
      expect(Math.min(difference, TAU - difference)).toBeLessThan(error);
    }
  });

  test.each([
    ['right', 0, 1, 0],
    ['down', 1, 0, Math.PI / 2],
    ['left', 0, -1, Math.PI],
    ['up', -1, 0, -Math.PI / 2],
    ['nowhere', 0, 0, 0],
  ])('is exact to the %s', (_direction, y, x, angle) => {
    expect(angleOf(y, x)).toBe(angle);
  });
});

test.each([
  [3, 4, 5],
  [-3, -4, 5],
  [0, 0, 0],
])('the way (%i, %i) is %i long', (x, y, length) => {
  expect(lengthOf(x, y)).toBe(length);
});
