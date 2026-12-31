// The link to a room: made for friends, and read when they open it.
import { describe, expect, test } from 'vitest';
import { codeInLink, lettersOfCode, linkToRoom } from '../../../src/main/room-link.ts';

test('the link is the address of the page with the code after it', () => {
  const page = { origin: 'https://game.example', pathname: '/play/' };

  expect(linkToRoom(page, 'QRST')).toBe('https://game.example/play/#QRST');
});

test('the code in a link that was made here is found again', () => {
  const link = new URL(linkToRoom({ origin: 'https://game.example', pathname: '/' }, 'QRST'));

  expect(codeInLink(link.hash)).toBe('QRST');
});

describe('the code in a link', () => {
  test.each([
    { name: 'as it was sent', hash: '#ABCD', code: 'ABCD' },
    { name: 'in small letters', hash: '#abcd', code: 'ABCD' },
    { name: 'missing', hash: '', code: null },
    { name: 'empty', hash: '#', code: null },
    { name: 'too short', hash: '#ABC', code: null },
    { name: 'too long', hash: '#ABCDE', code: null },
    { name: 'with an I, which no code has', hash: '#ABCI', code: null },
    { name: 'with an O, which no code has', hash: '#OBCD', code: null },
    { name: 'with a digit', hash: '#ABC1', code: null },
    { name: 'with something after it', hash: '#ABCD?from=chat', code: null },
    { name: 'that is something else', hash: '#<b>', code: null },
  ])('$name: $code', ({ hash, code }) => {
    expect(codeInLink(hash)).toBe(code);
  });
});

test.each([
  ['abcd', 'ABCD'],
  ['a b-c1d', 'ABCD'],
  ['12!', ''],
])('typing "%s" gives "%s"', (typed, code) => {
  expect(lettersOfCode(typed)).toBe(code);
});
