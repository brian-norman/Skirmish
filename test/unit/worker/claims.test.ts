// Who opens a war again that the relay forgot (worker/claims.ts). Connections are just names here.
import { expect, test } from 'vitest';
import { Claims } from '../../../worker/claims.ts';

const everyone = () => true;

function claimsOf(turns: Record<string, unknown>) {
  const claims = new Claims<string>();
  for (const [person, at] of Object.entries(turns)) claims.add(person, person, { w: 'the war', at });
  return claims;
}

test('whoever has the most opens it, from the turn that everyone has', () => {
  const claims = claimsOf({ ana: 40, ben: 70, cleo: 55 });

  expect(claims.takeOpener(everyone)).toEqual({ connection: 'ben', neededFrom: 40 });
});

test('should they not answer, the next is asked', () => {
  const claims = claimsOf({ ana: 40, ben: 70, cleo: 55 });
  claims.takeOpener(everyone);

  expect(claims.takeOpener(everyone)?.connection).toBe('cleo');
});

test('whoever is gone is not asked, and does not count for what is needed', () => {
  const claims = claimsOf({ ana: 40, ben: 70, cleo: 55 });

  expect(claims.takeOpener((person) => person === 'cleo')).toEqual({ connection: 'cleo', neededFrom: 55 });
  expect(claims.takeOpener(() => false)).toBeNull();
});

test('a turn that is no whole number counts as nothing', () => {
  const claims = claimsOf({ ana: '99', ben: 1 });

  expect(claims.takeOpener(everyone)).toEqual({ connection: 'ben', neededFrom: 0 });
});

test('taking all leaves none, and brings them in the order in which people asked', () => {
  const claims = claimsOf({ ana: 40, ben: 70 });

  const taken = claims.takeAll();

  expect(taken.map(([connection, claim]) => [connection, claim.at])).toEqual([
    ['ana', 40],
    ['ben', 70],
  ]);
  expect(claims.takeAll()).toEqual([]);
});

test('a claim is for one war', () => {
  const claims = claimsOf({ ana: 40 });

  expect(claims.includeWar('the war')).toBe(true);
  expect(claims.includeWar('another war')).toBe(false);
});

test.each([
  { expected: 1, enough: true },
  { expected: 2, enough: true },
  { expected: 3, enough: false },
  { expected: undefined, enough: false },
])('with two claims, are $expected enough: $enough', ({ expected, enough }) => {
  expect(claimsOf({ ana: 1, ben: 2 }).areAtLeast(expected)).toBe(enough);
});

// Known bug: `n` of a request is compared without a look, so some that are no number at all end the wait at once.
test.fails.each([{ expected: null }, { expected: '1' }, { expected: [] }, { expected: true }])(
  'KNOWN BUG: a request that expects $expected people does not end the wait',
  ({ expected }) => {
    expect(claimsOf({ ana: 1 }).areAtLeast(expected)).toBe(false);
  },
);

// Known bug: people are taken at their word, so one who makes a turn up writes the history of the war for everyone.
test.fails('KNOWN BUG: whoever claims a turn far beyond everyone else does not open the war', () => {
  const claims = claimsOf({ ana: 700, ben: 702, liar: 1e300 });

  expect(claims.takeOpener(everyone)?.connection).not.toBe('liar');
});

// Known bug: all claims are in one heap, whichever war they are for.
test.fails('KNOWN BUG: a claim for another war does not decide who opens this one', () => {
  const claims = claimsOf({ ana: 40, ben: 70 });
  claims.add('stranger', 'stranger', { w: 'another war', at: 5000 });

  expect(claims.takeOpener(everyone)?.connection).toBe('ben');
});
