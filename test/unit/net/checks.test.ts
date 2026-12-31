// Reading names and numbers that came from outside.
import { describe, expect, test } from 'vitest';
import { cleanName, isWholeNumber, wholeNumberOr } from '../../../src/net/checks.ts';

describe('names', () => {
  test.each([
    { name: 'spaces', value: '  Ana   Maria ', clean: 'Ana Maria' },
    { name: 'what cannot be seen', value: 'A\u0000n\u202ea', clean: 'A n a' },
    { name: 'too many letters', value: 'abcdefghijklmnopq', clean: 'abcdefghijklmn' },
    { name: 'nothing', value: undefined, clean: '' },
    { name: 'null', value: null, clean: '' },
    { name: 'a number', value: 7, clean: '7' },
  ])('$name', ({ value, clean }) => {
    expect(cleanName(value)).toBe(clean);
  });

  // It comes as JSON from another page. In the lobby of a host it stops everything: see lobby.test.ts.
  test.fails('something that cannot be made a text is no name', () => {
    expect(cleanName({ toString: 1 })).toBeTypeOf('string');
  });
});

test.each([
  { value: 0, is: true },
  { value: 7, is: true },
  { value: 8, is: false },
  { value: -1, is: false },
  { value: 1.5, is: false },
  { value: Number.NaN, is: false },
  { value: '1', is: false },
  { value: null, is: false },
])('$value from 0 to 7: $is', ({ value, is }) => {
  expect(isWholeNumber(value, 0, 7)).toBe(is);
  expect(wholeNumberOr(value, 0, 7, 'other')).toBe(is ? value : 'other');
});
