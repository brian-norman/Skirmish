// What a room makes of the text that a page sends (worker/messages.ts).
import { describe, expect, test } from 'vitest';
import type { Message } from '../../../worker/messages.ts';
import {
  isHello,
  isLetter,
  isPresence,
  isSecret,
  isTooLong,
  isWarOrder,
  parseMessage,
  personIdOf,
} from '../../../worker/messages.ts';

describe('length', () => {
  test.each([
    { name: 'a message of 4296 letters', text: 'x'.repeat(4296), tooLong: false },
    { name: 'a message of 4297 letters', text: 'x'.repeat(4297), tooLong: true },
    { name: 'a war of 262144 letters', text: '{"open"'.padEnd(262144), tooLong: false },
    { name: 'a war of 262145 letters', text: '{"open"'.padEnd(262145), tooLong: true },
    { name: 'a long war that does not say so at once', text: '{ "open"'.padEnd(5000), tooLong: true },
  ])('$name is too long: $tooLong', ({ text, tooLong }) => {
    expect(isTooLong(text)).toBe(tooLong);
  });
});

test.each(['', 'nonsense', 'null', '5', '"text"', 'true'])('%j is no message', (text) => {
  expect(parseMessage(text)).toBeNull();
});

test('any object is a message', () => {
  expect(parseMessage('{"a":7}')).toEqual({ a: 7 });
});

describe('what kind of message it is', () => {
  // In the order in which the room asks.
  const kindOf = (message: Message) => {
    if (isHello(message)) return 'hello';
    if (isLetter(message)) return 'letter';
    if (isWarOrder(message)) return 'war';
    return isPresence(message.p) ? 'presence' : 'nothing';
  };

  test.each<{ message: Message; kind: string }>([
    { message: { hello: 'secret', tab: 't', n: 1, p: {} }, kind: 'hello' },
    { message: { hello: 5, p: {} }, kind: 'presence' },
    { message: { to: 'somebody', m: 'hi' }, kind: 'letter' },
    { message: { to: 'somebody', m: { no: 'text' } }, kind: 'nothing' },
    { message: { open: {} }, kind: 'war' },
    { message: { sync: {} }, kind: 'war' },
    { message: { c: [1, ['go']] }, kind: 'war' },
    { message: { a: 0 }, kind: 'war' },
    { message: { a: null, p: {} }, kind: 'war' },
    { message: { p: { name: 'Ana' } }, kind: 'presence' },
    { message: { over: 1, me: 1 }, kind: 'nothing' },
    { message: {}, kind: 'nothing' },
  ])('$message: $kind', ({ message, kind }) => {
    expect(kindOf(message)).toBe(kind);
  });
});

describe('a presence', () => {
  // {"name":""} takes eleven bytes itself.
  test.each([
    { name: 'an empty object', value: {}, fine: true },
    { name: '4096 bytes', value: { name: 'x'.repeat(4085) }, fine: true },
    { name: '4097 bytes', value: { name: 'x'.repeat(4086) }, fine: false },
    { name: 'letters that take two bytes each', value: { name: 'é'.repeat(2100) }, fine: false },
    { name: 'a list', value: [], fine: false },
    { name: 'null', value: null, fine: false },
    { name: 'a text', value: 'x', fine: false },
  ])('can be $name: $fine', ({ value, fine }) => {
    expect(isPresence(value)).toBe(fine);
  });
});

describe('a person', () => {
  test.each([
    { secret: 'a'.repeat(20), fine: true },
    { secret: 'a1'.repeat(20), fine: true },
    { secret: 'a'.repeat(19), fine: false },
    { secret: 'a'.repeat(41), fine: false },
    { secret: 'A'.repeat(20), fine: false },
    { secret: `${'a'.repeat(20)}\n`, fine: false },
  ])('$secret can be a secret: $fine', ({ secret, fine }) => {
    expect(isSecret(secret)).toBe(fine);
  });

  test('has the start of the SHA-256 of their secret as their id', async () => {
    expect(await personIdOf('abc')).toBe('ba7816bf8f01cfea');
  });
});
