// The simulation must be repeatable to the last bit, for a copy of a war as much as for the war itself.
import { describe, expect, test } from 'vitest';
import * as AI from '../../src/ai.ts';
import * as Sim from '../../src/sim.ts';
import type { State } from '../../src/sim.ts';
import { savedAndLoaded, SECOND, STEP } from '../support/staged-war.ts';

// Where the sums change from one case to the next is in sim/exact-math.test.ts. Here are 200,000 other places each time.
describe('our own angles are close to the real ones', () => {
  const PLACES = 2e5;
  const anywhere = () => (Math.random() - 0.5) * 60;

  /** How far off a function is at worst. */
  function largestError(errorAt: (a: number, b: number) => number) {
    let largest = 0;
    for (let i = 0; i < PLACES; i++) largest = Math.max(largest, errorAt(anywhere(), anywhere()));
    return largest;
  }

  test.each<[string, (a: number, b: number) => number]>([
    ['sin', (angle) => Math.abs(Sim.sin(angle) - Math.sin(angle))],
    ['cos', (angle) => Math.abs(Sim.cos(angle) - Math.cos(angle))],
    ['atan2', (y, x) => Math.abs(Sim.atan2(y, x) - Math.atan2(y, x))],
  ])('%s', (_, errorAt) => {
    expect(largestError(errorAt)).toBeLessThanOrEqual(1e-7);
  });
});

// Someone who drops out of an online war is handed the state as JSON, at any moment, and must then stay in step.
describe('a copied war stays the same', () => {
  const STEPS_BETWEEN_COPIES = 211;
  const STEPS_BETWEEN_COMMANDS = 50;

  const goOn = (s: State) => {
    s.ev.length = 0;
    Sim.step(s, STEP);
    AI.step(s, STEP, 'normal');
  };
  const copyOf = (s: State) => Sim.fit(savedAndLoaded({ ...s, ev: [] }));

  /** Plays a war for nearly two minutes next to a copy that is made again and again. Returns the step at which they differ, or null. */
  function stepOfDrift(war: State) {
    let copy = copyOf(war);
    for (let i = 0; i < 110 * SECOND && war.over === null; i++) {
      if (i % STEPS_BETWEEN_COPIES === 0) copy = copyOf(war);
      if (i % STEPS_BETWEEN_COMMANDS === 0) {
        const goal = ['go', war.w * (((i * 7) % 97) / 97), war.h * (((i * 3) % 89) / 89), '*'];
        for (const s of [war, copy]) Sim.apply(s, i % war.players.length, goal);
      }
      goOn(war);
      goOn(copy);
      if (Sim.mark(war) !== Sim.mark(copy)) return i;
    }
    return null;
  }

  test.each([
    { players: 3, seed: 5 },
    { players: 5, seed: 8 },
    { players: 8, seed: 42 },
  ])('with $players players', ({ players, seed }) => {
    expect(stepOfDrift(Sim.create({ players, seed, human: false }))).toBeNull();
  });

  test('in the endgame of a duel', () => {
    const war = Sim.create({ players: 2, seed: 11, human: false });
    war.day = Sim.RULES.final.from;
    war.t = war.day * Sim.RULES.daySeconds + 1;

    expect(stepOfDrift(war)).toBeNull();
    expect(war.final).not.toBeNull();
  });
});
