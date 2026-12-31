// What the Worker reads from an address and its headers (worker/requests.ts).
import { expect, test } from 'vitest';
import { connectionLimitKey, isFromOwnPage, reportLimitKey, roomCodeIn } from '../../../worker/requests.ts';

test.each([
  { path: '/relay/abcd', code: 'abcd' },
  { path: '/relay/zzzz', code: 'zzzz' },
  { path: '/relay/abci', code: undefined },
  { path: '/relay/oabc', code: undefined },
  { path: '/relay/ABCD', code: undefined },
  { path: '/relay/abc', code: undefined },
  { path: '/relay/abcde', code: undefined },
  { path: '/relay/abcd/', code: undefined },
  { path: '/abcd', code: undefined },
])('$path leads to the room $code', ({ path, code }) => {
  expect(roomCodeIn(path)).toBe(code);
});

test.each([
  { origin: 'https://game.example', own: true },
  { origin: 'http://game.example', own: false },
  { origin: 'https://other.example', own: false },
  { origin: undefined, own: false },
])('a request from $origin is from our own page: $own', ({ origin, own }) => {
  const headers = new Headers(origin === undefined ? {} : { origin });

  expect(isFromOwnPage(headers, new URL('https://game.example/relay/abcd'))).toBe(own);
});

test('connections and reports from one address are counted apart', () => {
  const headers = new Headers({ 'cf-connecting-ip': '192.0.2.1' });

  expect(connectionLimitKey(headers)).toBe('192.0.2.1');
  expect(reportLimitKey(headers)).toBe('stat 192.0.2.1');
});

test('without an address everybody counts as one', () => {
  expect(connectionLimitKey(new Headers())).toBe('local');
});
