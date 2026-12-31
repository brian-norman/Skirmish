// Numbers in words, and the hours of the day.
import { describe, expect, test } from 'vitest';
import { beesAwake } from '../../../src/campaign/scripts/swarm.ts';
import { DAY, hourOf } from '../../../src/campaign/time.ts';
import { daysLeft, plural } from '../../../src/campaign/wording.ts';
import { smallMission, setClock } from './small-mission.ts';

test.each([
  [0, '0 crates'],
  [1, '1 crate'],
  [2, '2 crates'],
])('plural of %d', (count, words) => {
  expect(plural(count, 'crate')).toBe(words);
});

test.each([
  [0, 'less than a day'],
  [0.99, 'less than a day'],
  [1, '1 day'],
  [1.01, '2 days'],
  [3, '3 days'],
])('%d days left', (days, words) => {
  expect(daysLeft(days)).toBe(words);
});

describe('hourOf', () => {
  test.each([
    [0, 0],
    [DAY / 2, 12],
    [DAY * 0.75, 18],
    [DAY, 0],
    [DAY * 3.25, 6],
  ])('%d seconds into the war it is %d', (seconds, hour) => {
    const s = smallMission();
    s.t = seconds;

    expect(hourOf(s)).toBeCloseTo(hour);
  });
});

test.each([
  [0, true],
  [15.9, true],
  [16.1, false],
  [23.9, false],
])('at %d the bees are awake: %s', (hour, awake) => {
  const s = smallMission();
  setClock(s, 2, hour);

  expect(beesAwake(s)).toBe(awake);
});
