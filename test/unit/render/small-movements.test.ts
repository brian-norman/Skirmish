// The sums behind little movements, and when each began (src/render/maths.ts, src/render/motion.ts).
import { beforeEach, describe, expect, test } from 'vitest';
import { chanceAt, overshoot } from '../../../src/render/maths.ts';
import { ageOf, beats, forgetPastMoves, hop, lunges, motion, rattles } from '../../../src/render/motion.ts';
import type { Troop } from '../../../src/sim/types.ts';

beforeEach(() => {
  motion.firstSeen = new WeakMap();
  motion.hopAt = new WeakMap();
  for (const list of [lunges, rattles, beats]) list.clear();
});

describe('overshoot', () => {
  test('begins at nothing and ends exactly at its goal', () => {
    expect(overshoot(0)).toBeCloseTo(0, 12);
    expect(overshoot(1)).toBe(1);
  });

  test('goes a little past the goal on the way, and not far', () => {
    const highest = Math.max(...Array.from({ length: 101 }, (_, i) => overshoot(i / 100)));

    expect(highest).toBeGreaterThan(1.05);
    expect(highest).toBeLessThan(1.15);
  });
});

describe('chanceAt', () => {
  const chances = Array.from({ length: 2000 }, (_, i) => chanceAt(i % 50, Math.floor(i / 50)));

  test('gives the same place the same number', () => {
    expect(chanceAt(12.5, -7)).toBe(chanceAt(12.5, -7));
    expect(chanceAt(12.5, -7)).not.toBe(chanceAt(-7, 12.5));
  });

  test('stays from 0 up to 1', () => {
    expect(chances.every((chance) => chance >= 0 && chance < 1)).toBe(true);
  });

  test('spreads evenly over that', () => {
    for (let tenth = 0; tenth < 10; tenth++) {
      const count = chances.filter((chance) => Math.floor(chance * 10) === tenth).length;
      expect(count, `numbers from 0.${tenth}`).toBeGreaterThan(100);
      expect(count, `numbers from 0.${tenth}`).toBeLessThan(300);
    }
  });
});

describe('ageOf', () => {
  test('is nothing at first sight, and then the time since', () => {
    const thing = {};

    expect([ageOf(thing, 5), ageOf(thing, 5.5), ageOf(thing, 8)]).toEqual([0, 0.5, 3]);
  });

  test('goes by the object, not by what is in it', () => {
    ageOf({ id: 1 }, 5);

    expect(ageOf({ id: 1 }, 9)).toBe(0);
  });
});

test('troops hop one after another, but none waits longer than 0.12 seconds', () => {
  const troops = Array.from({ length: 100 }, () => ({}) as Troop);

  hop(troops, 10);

  const at = troops.map((troop) => motion.hopAt.get(troop));
  expect(at.slice(0, 3)).toEqual([10, 10 + 0.003, 10 + 0.006]);
  expect(at.at(-1)).toBe(10.12);
});

test.each([
  { name: 'lunge', list: lunges, begun: [10, 1, 0], lasts: 0.26 },
  { name: 'rattle', list: rattles, begun: 10, lasts: 0.16 },
  { name: 'beat', list: beats, begun: 10, lasts: 0.3 },
])('a $name is forgotten once its $lasts seconds are over', ({ list, begun, lasts }) => {
  (list as Map<number, unknown>).set(7, begun);

  forgetPastMoves(10 + lasts - 0.01);
  expect(list.has(7)).toBe(true);
  forgetPastMoves(10 + lasts + 0.01);
  expect(list.has(7)).toBe(false);
});
