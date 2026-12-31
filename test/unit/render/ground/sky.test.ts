// The light over a day of the war: how dark, how red, and when tiles are made ready for the night.
import { describe, expect, test } from 'vitest';
import { skyOf } from '../../../../src/render/ground/sky.ts';
import { RULES } from '../../../../src/sim.ts';
import { emptyWar } from '../../sim/small-war.ts';

/** The sky at an hour of a day, counted from 0. */
function skyAt(hour: number, day = 1) {
  const war = emptyWar();
  war.t = (day + hour / 24) * RULES.daySeconds;
  return skyOf(war);
}

describe('a day', () => {
  test.each([
    { hour: 0, night: 0.55, red: 1, when: 'midnight' },
    { hour: 1, night: 0.275, red: 0.75, when: 'the night giving way' },
    { hour: 2, night: 0, red: 0.5, when: 'the end of the night' },
    { hour: 4, night: 0, red: 0, when: 'the end of dawn' },
    { hour: 9, night: 0, red: 0, when: 'the morning' },
    { hour: 12, night: 0, red: 0, when: 'the beginning of dusk' },
    { hour: 13.5, night: 0, red: 0.5, when: 'the sky turning red' },
    { hour: 14, night: 0, red: 2 / 3, when: 'the last light' },
    { hour: 15, night: 0.5, red: 1, when: 'the reddest hour' },
    { hour: 16, night: 1, red: 0.5, when: 'the evening' },
    { hour: 17, night: 1, red: 0, when: 'the end of dusk' },
    { hour: 20, night: 1, red: 0, when: 'the middle of the night' },
    { hour: 23, night: 1, red: 0, when: 'an hour before midnight' },
    { hour: 23.5, night: 0.775, red: 0.5, when: 'just before midnight' },
  ])('at $hour, $when: night $night, red $red', ({ hour, night, red }) => {
    const sky = skyAt(hour);

    expect(sky.night).toBeCloseTo(night, 9);
    expect(sky.red).toBeCloseTo(red, 9);
  });

  test('is never darker or redder than all the way, nor does the light jump', () => {
    const minutes = Array.from({ length: 24 * 60 + 1 }, (_, minute) => skyAt(minute / 60));

    for (const { night, red } of minutes) {
      expect(night).toBeGreaterThanOrEqual(0);
      expect(night).toBeLessThanOrEqual(1);
      expect(red).toBeGreaterThanOrEqual(0);
      expect(red).toBeLessThanOrEqual(1);
    }
    for (let i = 1; i < minutes.length; i++) {
      expect(Math.abs(minutes[i].night - minutes[i - 1].night)).toBeLessThan(0.02);
      expect(Math.abs(minutes[i].red - minutes[i - 1].red)).toBeLessThan(0.02);
    }
  });
});

describe('the first day', () => {
  test.each([0, 0.5, 1, 1.99, 3, 3.99])('is in full light at %s', (hour) => {
    expect(skyAt(hour, 0)).toEqual({ night: 0, red: 0, soon: false });
  });

  test('ends like any other', () => {
    expect(skyAt(15, 0)).toEqual(skyAt(15, 0));
    expect(skyAt(15, 0).night).toBeCloseTo(skyAt(15, 3).night, 9);
    expect(skyAt(20, 0).night).toBe(1);
  });
});

describe('tiles are made ready for the night', () => {
  test.each([
    { hour: 9, soon: false },
    { hour: 12.99, soon: false },
    { hour: 13.01, soon: true },
    { hour: 13.99, soon: true },
    { hour: 14.01, soon: false },
    { hour: 20, soon: false },
    { hour: 3, soon: false },
  ])('at $hour: $soon', ({ hour, soon }) => {
    expect(skyAt(hour).soon).toBe(soon);
  });
});

test('the practice map has no night, but a mission does', () => {
  const war = emptyWar();
  war.t = (1 + 20 / 24) * RULES.daySeconds;
  war.scripted = true;

  expect(skyOf(war)).toEqual({ night: 0, red: 0, soon: false });
  expect(skyOf({ ...war, mission: { id: 'crates', said: [], n: 0, at: 0 } }).night).toBe(1);
});
