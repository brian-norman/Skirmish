// @ts-nocheck
// The first war, with its coach: somebody who does what the coach says should usually win, and somebody who does nothing should not.
// How it looks and feels is test/pages/first.test.ts.
import { expect, test } from 'vitest';
import * as Sim from '../../src/sim.ts';
import * as AI from '../../src/ai.ts';
import * as Coach from '../../src/coach.ts';

// Told to go for their base: does it fall within a minute if everybody is sent there, once?
function falls(s) {
  s = JSON.parse(JSON.stringify(s));
  const b = s.structs.find((b) => b.k === 'base' && b.o === 1);
  const end = s.t + 60;
  Sim.apply(s, 0, ['go', b.x, b.y, '*']);
  while (s.over === null && s.t < end) {
    s.ev.length = 0;
    Sim.step(s, 1 / 30);
    AI.step(s, 1 / 30, 'easy');
    Coach.step(s);
    if (s.players[0].offer) Sim.choose(s, 0, 0);
  }
  return s.over === 0;
}
function war(portrait, seed, act) {
  // act: do what the prompts say. Otherwise only the basics are skipped
  let s = Coach.build({ portrait, seed });
  let last = 0;
  let was = null;
  const said = new Set();
  const long = [];
  const tries = [];
  if (!act) Coach.skip(s);
  while (s.over === null && s.day < 14) {
    s.ev.length = 0;
    Sim.step(s, 1 / 30);
    AI.step(s, 1 / 30, 'easy');
    Coach.step(s);
    if (s.players[0].offer) Sim.choose(s, 0, seed % 2);
    if (s.n % 900 === 0) s = JSON.parse(JSON.stringify(s)); // a saved war goes on alike
    if (!act || s.n % 6) continue;
    const e = {
      s,
      sel: s.n > 60 ? 1 : 0,
      busy: false,
      looked: true,
      touch: portrait,
      wait: was === 'look' ? 11 : 0,
      foe: 'Yellow',
    };
    const c = Coach.next(s, e);
    if (c?.id === 'attack' && was !== 'attack') tries.push(falls(s));
    was = c?.id;
    if (!c) continue;
    if (c.next) {
      if (c.say(e).length > 135) long.push(c.say(e));
      Coach.skip(s);
      continue;
    }
    const m = c.mark?.(e)[0];
    said.add(c.id);
    for (const sel of [0, 1]) {
      const text = c.say({ ...e, sel });
      if (text.length > 135) long.push(text);
    }
    if (s.n - last < 45) continue;
    last = s.n; // a second and a half between orders
    if (c.tray === 'wall') {
      const [[a, b], [x, y]] = m.line;
      const at = (k) => [a + ((x - a) * k) / 3, b + ((y - b) * k) / 3];
      for (let i = 0; i < 3; i++) {
        Sim.placeWall(s, 0, { x1: at(i)[0], y1: at(i)[1], x2: at(i + 1)[0], y2: at(i + 1)[1] });
      }
    } else if (c.tray === 'strike') {
      const b = s.structs.find((b) => b.k === 'base' && b.o === 1);
      Sim.place(s, 0, 'strike', b.x, b.y);
    } else if (c.tray) Sim.place(s, 0, c.tray, ...m.at);
    else if (m?.at) Sim.apply(s, 0, ['go', ...m.at, '*']);
  }
  return { won: s.over === 0, lost: s.over === 1, min: s.t / 60, said, long, tries };
}
const N = 20;
test.each([
  { screen: 'desk', portrait: false },
  { screen: 'phone', portrait: true },
])('the coach is right, on a $screen', ({ portrait }) => {
  const R = Array.from({ length: N }, (_, i) => war(portrait, 77 * i + 5, true));
  const won = R.filter((r) => r.won).length;
  const min = R.reduce((n, r) => n + r.min, 0) / N;
  const I = Array.from({ length: 6 }, (_, i) => war(portrait, 31 * i + 7, false));
  expect
    .soft(
      won >= N * 0.6 && min < 7,
      `doing what the coach says usually wins: ${won} of ${N}, ${min.toFixed(1)} minutes`,
    )
    .toBeTruthy();
  expect
    .soft(
      I.some((r) => r.won),
      `doing nothing never does: ${I.filter((r) => r.lost).length} of 6 lost`,
    )
    .toBeFalsy();
  const tries = R.flatMap((r) => r.tries);
  const fell = tries.filter(Boolean).length;
  expect
    .soft(
      tries.length >= N / 2 && fell >= tries.length * 0.75,
      `their base falls when the coach says it will: ${fell} of ${tries.length}`,
    )
    .toBeTruthy();
  expect
    .soft(
      R.some((r) => r.long.length),
      'every prompt is short ' + (R.flatMap((r) => r.long)[0] || ''),
    )
    .toBeFalsy();
  const all = [...Coach.BASICS, ...Coach.CUES].map((c) => c.id);
  const miss = all.filter((id) => id !== 'gather' && !R.some((r) => r.said.has(id)));
  expect.soft(miss.length, 'every prompt comes up in some war ' + miss).toBeFalsy();
});
