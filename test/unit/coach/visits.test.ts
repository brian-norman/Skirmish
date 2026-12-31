// The rival of the first war: asleep while you learn, and a visitor after that.
import { describe, expect, test } from 'vitest';
import * as Coach from '../../../src/coach.ts';
import { baseOf, FOE, ME } from '../../../src/coach/finding.ts';
import * as Sim from '../../../src/sim.ts';
import type { CoachedWar } from '../../../src/sim.ts';

const { daySeconds } = Sim.RULES;

/** At noon of a day, with so many rivals at home. */
function onDay(day: number, rivals: number): CoachedWar {
  const s = Coach.build({ again: true });
  const base = baseOf(s, FOE);
  Coach.step(s);
  s.troops = [];
  for (let i = 0; i < rivals; i++) Sim.addTroop(s, FOE, base.x + 60, base.y + i * 4);
  s.day = day;
  s.t = (day + 0.5) * daySeconds;
  return s;
}
const visitors = (s: CoachedWar) => s.troops.filter((troop) => troop.o === FOE && troop.moving);

test('a war without a coach is left alone', () => {
  const s = Sim.create({ players: 2, seed: 1 });
  const before = JSON.stringify(s);

  Coach.step(s);

  expect(JSON.stringify(s)).toBe(before);
});

test('while you learn the clock stops before the morning, and they sleep', () => {
  const s = Coach.build();
  s.t = daySeconds;

  Coach.step(s);

  expect(s.t).toBeLessThan(daySeconds * 0.6);
  expect(s.players[FOE].ai).toBe(false);
});

test('then they wake up, and the first crate is on its way', () => {
  const s = Coach.build({ again: true });
  s.t = 12;

  Coach.step(s);

  expect(s.players[FOE].ai).toBe(true);
  expect(s.nextDrop).toBe(12 + 70);
});

test('the first morning offers buildings, once', () => {
  const s = onDay(1, 0);
  s.players[ME].offer = ['wall', 'strike'];
  Coach.step(s);
  expect(s.players[ME].offer).toEqual(['barracks', 'castle']);

  s.players[ME].offer = ['wall', 'strike'];
  Coach.step(s);
  expect(s.players[ME].offer).toEqual(['wall', 'strike']);
});

describe('a visit', () => {
  test.each([
    { day: 1, rivals: 40, come: 0 },
    { day: 2, rivals: 40, come: 5 },
    { day: 3, rivals: 40, come: 8 },
    { day: 4, rivals: 40, come: 11 },
    { day: 4, rivals: 13, come: 7 },
    { day: 4, rivals: 10, come: 0 },
  ])('on day $day $come of $rivals come', ({ day, rivals, come }) => {
    const s = onDay(day, rivals);

    Coach.step(s);

    expect(visitors(s)).toHaveLength(come);
  });

  test('comes once a day', () => {
    const s = onDay(2, 40);
    Coach.step(s);
    for (const troop of s.troops) troop.moving = false;

    Coach.step(s);

    expect(visitors(s)).toHaveLength(0);
  });

  test('is off for the day when you are at their door', () => {
    const s = onDay(2, 40);
    const base = baseOf(s, FOE);
    Sim.addTroop(s, ME, base.x - 200, base.y);

    Coach.step(s);

    expect(visitors(s)).toHaveLength(0);
    expect(s.coach.visit).toBe(2);
  });
});
