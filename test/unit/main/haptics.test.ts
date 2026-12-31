// Buzzing: only in a war, not with reduced motion, and never two at once.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { buzz } from '../../../src/main/haptics.ts';
import { session, view } from '../../../src/main/state.ts';

const vibrate = vi.fn<(pattern: number | number[]) => boolean>();
/** The page's clock, in milliseconds. It goes on from test to test, as the time of the last buzz is remembered. */
let now = 0;

beforeEach(() => {
  now += 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('navigator', { vibrate });
  session.demo = false;
  view.calm = false;
});
afterEach(() => {
  vibrate.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('passes on what the hand should feel', () => {
  buzz([10, 40, 10]);
  expect(vibrate.mock.calls).toEqual([[[10, 40, 10]]]);
});

test.each([
  { gap: 44, felt: 1 },
  { gap: 45, felt: 2 },
])('two buzzes $gap milliseconds apart: $felt', ({ gap, felt }) => {
  buzz(5);
  now += gap;
  buzz(6);
  expect(vibrate).toHaveBeenCalledTimes(felt);
});

test('one that was left out does not put off the next', () => {
  buzz(5);
  now += 30;
  buzz(6);
  now += 30;
  buzz(7);
  expect(vibrate.mock.calls).toEqual([[5], [7]]);
});

test('is quiet behind the menu and with reduced motion', () => {
  session.demo = true;
  buzz(5);
  session.demo = false;
  view.calm = true;
  buzz(5);
  expect(vibrate).not.toHaveBeenCalled();
});

test('a phone that refuses does no harm', () => {
  vibrate.mockImplementation(() => {
    throw new Error('not allowed');
  });
  expect(() => buzz(5)).not.toThrow();
});
