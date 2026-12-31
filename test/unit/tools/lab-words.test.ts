// Numbers, ranges and verdicts as they stand in the tables of the lab (tools/lab/lab/words.ts), and one table made of them.
import { describe, expect, test } from 'vitest';
import {
  aimInWords,
  amount,
  change,
  changeInDigits,
  isClear,
  range,
  verdict,
} from '../../../tools/lab/lab/words.ts';
import { scorecard } from '../../../tools/lab/lab/scorecard.ts';
import { NO_LIMIT } from '../../../tools/lab/metrics/measures.ts';
import { madeUpWar, nothingDone, times } from './made-up-wars.ts';

describe('numbers', () => {
  test('have the digits and the sign of their unit', () => {
    expect.soft(amount(62.4, '%')).toBe('62%');
    expect.soft(amount(62.4, 's')).toBe('62 s');
    expect.soft(amount(1.234, 'x')).toBe('1.23×');
    expect.soft(amount(6.25, 'min')).toBe('6.3');
    expect.soft(amount(NaN, '%'), 'one that nobody could work out').toBe('-');
  });

  test('of a range have the unit once', () => {
    expect.soft(range([10, 30], '%')).toBe('10–30%');
    expect.soft(range([10, 30], 's')).toBe('10–30 s');
    expect.soft(range([0.8, 1.2], 'x')).toBe('0.80–1.20×');
  });

  test('of an aim leave out an end that does not matter', () => {
    expect.soft(aimInWords([0, 5], '%')).toBe('at most 5%');
    expect.soft(aimInWords([1.15, NO_LIMIT], 'x')).toBe('at least 1.15×');
    expect.soft(aimInWords([2.5, 5], 'min')).toBe('2.5–5.0');
  });

  test('of a change have a sign, with a real minus', () => {
    expect.soft(change(3, '%')).toBe('+3%');
    expect.soft(change(-3, '%')).toBe('−3%');
    expect.soft(change(0, '%')).toBe('0%');
    expect.soft(changeInDigits(-0.126, 2)).toBe('−0.13');
  });
});

describe('a verdict', () => {
  test.each([
    { value: 20, could: [15, 25] as const, is: 'ok', what: 'inside, whatever it really is' },
    { value: 20, could: [5, 25] as const, is: 'ok?', what: 'inside, but perhaps not really' },
    { value: 5, could: [1, 9] as const, is: 'MISS', what: 'outside, whatever it really is' },
    { value: 5, could: [1, 12] as const, is: 'MISS?', what: 'outside, but perhaps not really' },
  ])('$is: $what', ({ value, could, is }) => {
    expect(verdict(value, [...could], [10, 30]).trim()).toBe(is);
  });

  test('a change is clear when it could not be nothing', () => {
    expect.soft(isClear([1, 3])).toBe(true);
    expect.soft(isClear([-3, -1])).toBe(true);
    expect.soft(isClear([-1, 3])).toBe(false);
  });
});

test('a scorecard has its columns under each other', () => {
  const deeds = [nothingDone(), nothingDone({ abroad: 9 })];
  const wars = Array.from({ length: 12 }, (_, index) =>
    madeUpWar(times(36, [30 + index, 30]), { index, seed: index, winner: index % 2, deeds }),
  );

  const lines = scorecard(wars, 'normal').split('\n');

  const measures = lines.filter((line) => /^ (ok|MISS)/.test(line));
  expect.soft(lines[1]).toContain('2 players, normal');
  expect.soft(measures, 'all but the one for three players, and how even the seats are').toHaveLength(12);
  expect.soft(measures[0]).toMatch(/^ ok {4}Typical war +3\.0 +3\.0–3\.0 +2\.5–5\.0/);
  const names = measures.map((line) => line.search(/[A-Z][a-z]/));
  expect.soft(new Set(names), 'where their names begin').toEqual(new Set([names[0]]));
});
