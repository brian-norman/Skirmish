// Who wears which colour.
import { describe, expect, test } from 'vitest';
import { coloursFor } from '../../../src/main/player-colours.ts';

const COLOURS = 8;
const numbers = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, i) => first + i);

describe('the colours of a war', () => {
  test.each(numbers(0, COLOURS - 1))(
    'are all different when we wear %i, for any number of players',
    (own) => {
      for (const players of numbers(2, COLOURS)) {
        const colours = coloursFor([own], players, COLOURS);

        expect(colours).toHaveLength(players);
        expect(new Set(colours).size).toBe(players);
        expect(colours[0]).toBe(own);
      }
    },
  );

  test('are given out in order, without those that people have', () => {
    expect(coloursFor([5, 0, 2], 6, COLOURS)).toEqual([5, 0, 2, 1, 3, 4]);
  });

  test('are only those of the people when no computers play', () => {
    expect(coloursFor([7, 1], 2, COLOURS)).toEqual([7, 1]);
  });
});
