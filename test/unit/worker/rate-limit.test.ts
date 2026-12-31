// How much one connection may send (worker/rate-limit.ts), with made-up time.
import { expect, test } from 'vitest';
import type { Allowance } from '../../../worker/rate-limit.ts';
import { countMessage, fullAllowance } from '../../../worker/rate-limit.ts';

/** What becomes of so many messages at once. */
const sendAt = (allowance: Allowance, now: number, count: number) =>
  Array.from({ length: count }, () => countMessage(allowance, now));
const accepted = (verdicts: string[]) => verdicts.filter((verdict) => verdict === 'accept').length;

test('eighty may come at once', () => {
  const verdicts = sendAt(fullAllowance(0), 0, 100);

  expect(accepted(verdicts)).toBe(80);
  expect(verdicts.at(-1)).toBe('refuse');
});

test('and then forty a second', () => {
  const allowance = fullAllowance(0);
  sendAt(allowance, 0, 80);

  expect(accepted(sendAt(allowance, 500, 100))).toBe(20);
  expect(accepted(sendAt(allowance, 1500, 100))).toBe(40);
});

test('a long pause saves up no more than eighty', () => {
  const allowance = fullAllowance(0);
  sendAt(allowance, 0, 80);

  expect(accepted(sendAt(allowance, 60_000, 200))).toBe(80);
});

test('more than four hundred too many are a flood', () => {
  const verdicts = sendAt(fullAllowance(0), 0, 80 + 401);

  expect(verdicts.indexOf('flood')).toBe(480);
});
