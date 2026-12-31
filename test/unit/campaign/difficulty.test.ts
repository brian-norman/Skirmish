// How wins and losses move the difficulty, and what it does to a mission.
import { describe, expect, test } from 'vitest';
import { find } from '../../../src/campaign.ts';
import { form, PUSH_PER_FORM } from '../../../src/campaign/difficulty.ts';
import { build } from '../../../src/campaign/play.ts';

describe('form', () => {
  test.each([
    { now: undefined, won: true, then: 0.5 },
    { now: undefined, won: false, then: -1 },
    { now: 0.5, won: true, then: 1 },
    { now: -1, won: true, then: -0.5 },
    { now: 1.5, won: true, then: 1.5 },
    { now: 1.5, won: false, then: 0.5 },
    { now: -2.5, won: false, then: -3 },
    { now: -3, won: false, then: -3 },
  ])('goes from $now to $then when won is $won', ({ now, won, then }) => {
    expect(form(now, won)).toBe(then);
  });
});

describe('push', () => {
  test('is the own one of the mission before anything is won or lost', () => {
    expect(build('hill').mission.push).toBe(find('hill')?.push);
  });

  test('is less after losses, by the same share for each', () => {
    const usual = find('hill')?.push ?? 0;

    expect(build('hill', { form: -3 }).mission.push).toBeCloseTo(usual * (1 - 3 * PUSH_PER_FORM));
  });

  test('can be given instead', () => {
    expect(build('hill', { form: -3, push: 2 }).mission.push).toBe(2);
  });
});
