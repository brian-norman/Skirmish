// The finger that acts out the next move.
import { describe, expect, test } from 'vitest';
import { fingerAt } from '../../../src/main/finger.ts';
import type { FingerMove } from '../../../src/main/finger.ts';

const drag: FingerMove = { from: [100, 200], to: [300, 100], isLong: true };
const tap: FingerMove = { from: [100, 200], to: [100, 200], isLong: false };
/** The moment at which a share of a move has passed. One takes two and a half seconds. */
const at = (share: number) => share * 2.5;

describe('a drag', () => {
  test.each([
    ['up, above the beginning', 0, { isDown: false, x: 100, y: 210 }],
    ['down, at the beginning', 0.2, { isDown: true, x: 100, y: 200 }],
    ['halfway', 0.5, { isDown: true, x: 200, y: 150 }],
    ['down, at the end', 0.8, { isDown: true, x: 300, y: 100 }],
    ['up again, above the end', 0.9, { isDown: false, x: 300, y: 110 }],
  ])('%s', (_, share, finger) => {
    const { isDown, x, y } = fingerAt(drag, at(share), false);

    expect(isDown).toBe(finger.isDown);
    expect(x).toBeCloseTo(finger.x);
    expect(y).toBeCloseTo(finger.y);
  });
});

test('a tap is short', () => {
  expect(fingerAt(tap, at(0.3), false).isDown).toBe(true);
  expect(fingerAt(tap, at(0.5), false).isDown).toBe(false);
});

test('with reduced motion it stands still where the move begins', () => {
  const moments = [0, 0.7, 2.2].map((now) => fingerAt(drag, now, true));

  expect(moments).toEqual(Array(3).fill({ isDown: true, x: 100, y: 200 }));
});
