// The fights of the practice map are left to the dice, so play them often: each must end, however they fall.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../src/sim.ts';
import type { State } from '../../src/sim.ts';
import * as Lesson from '../../src/tutorial.ts';
import type { LessonView, Step, StepId } from '../../src/tutorial.ts';
import { SECOND, STEP } from '../support/staged-war.ts';

const TIMES = 60;
/** After this many steps a fight does not end any more. */
const LONGEST = 90 * SECOND;

/** What the page knows of a learner who does nothing, and has nobody picked up. */
const viewOf = (s: State): LessonView => ({
  s,
  sel: 0,
  busy: false,
  touch: false,
  foe: 'Yellow',
  wait: 0,
  now: 0,
  paused: false,
});

/** One step of the war, with the lesson looking after it. */
function goOn(s: State, stepIndex: number) {
  s.ev.length = 0;
  s.players[0].offer = null;
  Lesson.care(s, stepIndex);
  Sim.step(s, STEP);
}

/** The practice map as it is when a learner has passed over everything before this step. */
function comeTo(stepIndex: number, portrait: boolean, seed: number) {
  const s = Sim.fit(Lesson.build(portrait, [0, 1]));
  s.rng = seed;
  for (const before of Lesson.STEPS.slice(0, stepIndex)) {
    before.enter?.(s);
    before.skip?.(s);
  }
  for (let i = 0; i < SECOND; i++) goOn(s, stepIndex);
  return s;
}

/** Sends everybody once to where the card points. */
function followCard(s: State, step: Step) {
  const [mark] = step.mark!(viewOf(s));
  Sim.apply(s, 0, ['go', ...mark.at!, '*']); // these cards point at a place
}

/** How many steps of the war it takes until this step of the lesson is done, at most `LONGEST`. */
function playStep(id: StepId, portrait: boolean, seed: number) {
  const stepIndex = Lesson.STEPS.findIndex((step) => step.id === id);
  const step = Lesson.STEPS[stepIndex];
  const s = comeTo(stepIndex, portrait, seed);
  step.enter!(s);
  // Uphill it is the rivals who come.
  if (id !== 'uphill') followCard(s, step);

  const view = viewOf(s);
  let steps = 0;
  for (; steps < LONGEST && !step.done(view); steps++) {
    step.tick?.(s, view);
    goOn(s, stepIndex);
  }
  return steps;
}

describe.each([
  { screen: 'phone', portrait: true },
  { screen: 'desk', portrait: false },
])('on a $screen', ({ portrait }) => {
  test.each<StepId>(['charge', 'wood', 'uphill'])('%s always ends', (id) => {
    const seeds = Array.from({ length: TIMES }, (_, i) => i * 7919 + 1);

    const stuck = seeds.filter((seed) => playStep(id, portrait, seed) >= LONGEST);

    expect(stuck).toEqual([]);
  });
});
