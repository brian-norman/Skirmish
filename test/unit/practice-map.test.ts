// @ts-nocheck
// The fights of the practice map are left to the dice, so play them often: each must end, however they fall.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../src/sim.ts';
import * as Lesson from '../../src/tutorial.ts';

describe.each([
  { screen: 'phone', portrait: true },
  { screen: 'desk', portrait: false },
])('on a $screen', ({ portrait }) => {
  test.each(['charge', 'wood', 'uphill'])('%s always ends', (id) => {
    let stuck = 0;
    let sum = 0;
    const N = 60;
    const i = Lesson.STEPS.findIndex((q) => q.id === id);
    const st = Lesson.STEPS[i];
    for (let k = 0; k < N; k++) {
      const s = Sim.fit(Lesson.build(portrait, [0, 1]));
      const e = { s, sel: 0 };
      const run = () => {
        s.ev.length = 0;
        s.players[0].offer = null;
        Lesson.care(s, i);
        Sim.step(s, 1 / 30);
      };
      s.rng = k * 7919 + 1;
      for (const q of Lesson.STEPS.slice(0, i)) {
        q.enter?.(s);
        q.skip?.(s);
      }
      for (let j = 0; j < 30; j++) run();
      st.enter(s);
      if (id !== 'uphill') Sim.apply(s, 0, ['go', ...st.mark(e)[0].at, '*']);
      let n = 0;
      for (; n < 90 * 30 && !st.done(e); n++) {
        st.tick?.(s, e);
        run();
      }
      stuck += n >= 90 * 30;
      sum += n / 30;
    }
    expect
      .soft(stuck, `${id} always ends: ${N - stuck} of ${N}, ${(sum / N).toFixed(0)} s on average`)
      .toBeFalsy();
  });
});
