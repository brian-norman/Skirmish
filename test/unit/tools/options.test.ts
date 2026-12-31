// Settings on the command line of an instrument (tools/lab/options.ts).
import { describe, expect, test } from 'vitest';
import { listOf, setDeep, takeOption, valueAt } from '../../../tools/lab/options.ts';

test('an option is taken out of the arguments, with its value', () => {
  const args = ['2', '--vs', 'now', '--maps', '14'];

  expect.soft(takeOption(args, 'vs', 'origin/main')).toBe('now');
  expect.soft(takeOption(args, 'level', 'hard'), 'one that is not there').toBe('hard');
  expect.soft(args).toEqual(['2', '--maps', '14']);
});

test('a list may be empty', () => {
  expect.soft(listOf('2,4')).toEqual(['2', '4']);
  expect.soft(listOf('')).toEqual([]);
});

describe('a setting deep inside', () => {
  test('is changed', () => {
    const levels = { hard: { want: { castle: 1 } } };

    expect.soft(setDeep(levels, 'hard.want.castle', 2)).toBe(true);
    expect.soft(valueAt(levels, ['hard', 'want', 'castle'])).toBe(2);
  });

  test.each(['hard.want.tower', 'hard.need.castle', 'silly', 'hard.want.castle.high'])(
    'is refused when there is no such thing: %s',
    (name) => {
      const levels = { hard: { want: { castle: 1 } } };

      expect.soft(setDeep(levels, name, 2)).toBe(false);
      expect.soft(levels).toEqual({ hard: { want: { castle: 1 } } });
    },
  );
});
