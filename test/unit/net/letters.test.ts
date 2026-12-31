// A copy of the war on its way through the post: packed, in parts, and put together again.
import { describe, expect, test } from 'vitest';
import { pack, partLetters, readPart, readWant, unpack, wantLetter } from '../../../src/net/letters.ts';

/** Something long that does not zip well, with letters of every kind. */
const something = Array.from({ length: 4000 }, (_, i) => ({ n: (i * 48271) % 2147483647, word: `ä${i}ß☃` }));

describe.each([{ isZipped: true }, { isZipped: false }])('zipped: $isZipped', ({ isZipped }) => {
  test('a copy arrives as it was sent', async () => {
    const letters = partLetters(12, isZipped, await pack(something, isZipped));

    const parts = letters.map((letter) => readPart(letter)!);
    const packed = parts.map(({ data }) => data).join('');

    expect(letters.length).toBeGreaterThan(5);
    expect(parts.map(({ index }) => index)).toEqual(parts.map((_, i) => i));
    for (const part of parts) expect(part).toMatchObject({ request: 12, count: letters.length, isZipped });
    expect(await unpack(packed, isZipped)).toEqual(something);
  });
});

test('no letter is longer than the relay takes', async () => {
  const letters = partLetters(999_999_999, false, await pack(something, false));

  expect(Math.max(...letters.map((letter) => letter.length))).toBeLessThan(4000);
});

test('what unzips without end is given up', async () => {
  const bomb = await pack('0'.repeat(9e6), true);

  expect(bomb.length).toBeLessThan(20_000);
  await expect(unpack(bomb, true)).rejects.toThrow('too big');
});

test('what is no zip is not read', async () => {
  await expect(unpack(btoa('hello'), true)).rejects.toThrow();
});

test('a letter that asks for a copy is read as such', () => {
  expect(readWant(wantLetter(77))).toEqual({ request: 77, canUnzip: true });
  expect(readWant('want.5.0')).toEqual({ request: 5, canUnzip: false });
});

test.each(['', 'hello', 'want.5', 'want.5.2', 'want.x.1', ' want.5.1', 'want.5.1.'])(
  '"%s" does not ask for a copy',
  (text) => {
    expect(readWant(text)).toBeNull();
  },
);

test.each(['', 'want.5.1', '1.0.1.0.', '1.0.1.2.aa', '1.0.1.0.a b', '-1.0.1.0.aa', '1.0.1.aa'])(
  '"%s" is no part of a copy',
  (text) => {
    expect(readPart(text)).toBeNull();
  },
);
