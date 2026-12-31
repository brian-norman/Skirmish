// @ts-nocheck
// The clock of an online war (worker/war.ts) by itself, with made-up time.
import { expect, test } from 'vitest';
import { AWAY, KEEP, War } from '../../worker/war.ts';

const go = { seed: 1 };
const make = (o = {}, now = 0) => new War({ w: 'x', go, seats: ['a', 'b', 'c'], ...o }, 'a', now);
const cmds = (l) =>
  l
    .flatMap((m) => m.l || [])
    .map(([i, c]) => i + c[0])
    .join();

test('turns come one by one', () => {
  const w = make();
  const out = [];
  for (let t = 25; t <= 5000; t += 25) {
    if (t % 1000 === 0) w.heard.fill(t);
    out.push(...w.due(t));
  }
  expect
    .soft(out.length === 50 && out.every((m, i) => m.t === i + 1), 'fifty turns in five seconds, each once')
    .toBeTruthy();
});

test('commands count once and in order', () => {
  const w = make();
  w.command(1, 1, ['go']);
  w.command(1, 1, ['go']);
  w.command(1, 3, ['late']);
  w.command(1, 2, ['put']);
  w.command(2, 1, ['ai']);
  w.command(2, 1, ['me']);
  w.command(2, 1, 'x');
  expect
    .soft(cmds(w.due(200)), 'commands count once and in order, and nobody can hand over a seat by hand')
    .toBe('1go,1put');
});

test('who is away, who is back, and nobody there', () => {
  const w = make();
  const all = [];
  let t = 0;
  const until = (end, who) => {
    for (; t < end; t += 100) {
      for (const i of who) w.heard[i] = t;
      all.push(...(w.due(t) || []));
    }
  };
  until(AWAY - 500, [0, 1]);
  expect.soft(cmds(all), 'a short silence changes nothing').toBe('');
  until(AWAY + 1000, [0, 1]);
  expect
    .soft(
      cmds(all) === '2ai' && all.length >= (AWAY + 900) / 100 - 1,
      'after a long one the computer plays, and the clock never stopped',
    )
    .toBeTruthy();
  w.command(2, 1, ['go']);
  w.back(2);
  w.back(2);
  w.command(2, 1, ['put']);
  until(AWAY + 1500, [0, 1, 2]);
  expect.soft(cmds(all), 'until they are back').toBe('2ai,2me,2put');
  const n = w.turn;
  until(t + AWAY + 200, []);
  expect
    .soft(
      w.due(t) === null && w.gone.size === 0,
      'with nobody there it waits, and hands no more seats to the computer',
    )
    .toBeTruthy();
  w.wake(t);
  w.heard[0] = t;
  expect.soft(w.due(t + 100)[0].t === w.turn && w.turn > n, 'and goes on from there').toBeTruthy();
});

test('a hold-up of its own', () => {
  const w = make();
  w.due(100);
  const l = w.due(9000);
  expect.soft(l.length, 'after a hold-up of its own it does not rush').toBe(1);
});

test('a war that was opened again', () => {
  const w = make({
    turn: 100,
    low: 40,
    eras: [['one', 0]],
    log: [
      [50, 0, ['go']],
      [90, 1, ['put']],
    ],
  });
  const e = w.eras.at(-1)[0];
  w.due(1);
  for (let t = 100; t <= 3000; t += 100) w.due(t);
  expect
    .soft(
      w.fits('one', 95) &&
        w.fits('one', 100) &&
        !w.fits('one', 101) &&
        w.fits(e, 110) &&
        !w.fits(e, w.turn + 1) &&
        !w.fits('one', 39) &&
        !w.fits('other', 95),
      'a war that was opened again knows who can go on from where',
    )
    .toBeTruthy();
  expect.soft(w.since(60).log.length, 'and sends just what was missed').toBe(1);
});

test('the past is forgotten when it gets long', () => {
  const w = make();
  let t = 0;
  for (let i = 1; i < 2500; i++) {
    t += 100;
    w.heard.fill(t);
    w.command(0, i, ['go', 'y'.repeat(2500)]);
    w.due(t);
  }
  expect
    .soft(
      w.logLength <= KEEP &&
        w.low > 0 &&
        w.log[0][0] > w.low &&
        !w.fits(w.eras[0][0], w.low - 1) &&
        w.fits(w.eras[0][0], w.low),
      `the past is forgotten when it gets long (${(w.logLength / 1e6).toFixed(1)} MB kept)`,
    )
    .toBeTruthy();
});

test('fingerprints are compared, and the most votes win', () => {
  const w = make({ turn: 500 });
  expect
    .soft(
      !w.mark(0, 440, 7, 3) && !w.mark(1, 440, 7, 3) && !w.mark(2, 440, 7, 3),
      'equal fingerprints are fine',
    )
    .toBeTruthy();
  w.mark(0, 480, 1, 3);
  w.mark(1, 480, 2, 3);
  const bad = w.mark(2, 480, 2, 3);
  expect.soft(bad.off.join() === '0' && bad.good === 1, 'most votes decide who is out of step').toBeTruthy();
  w.mark(1, 440, 2, 2);
  const two = w.mark(0, 440, 1, 2);
  expect.soft(two.off.join() === '1' && two.good === 0, 'between two, the first seat is right').toBeTruthy();
});

test('a broken war is not opened', () => {
  const o = { w: 'x', go, seats: ['a', 'b'] };
  const bad = [
    { seats: ['b'] },
    { turn: -1 },
    { done: [1] },
    { gone: [2] },
    { log: [[1, 0, ['go']]] },
    {
      turn: 5,
      log: [
        [3, 0, ['go']],
        [2, 0, ['go']],
      ],
    },
    { turn: 5, log: [[3, 7, ['go']]] },
    { turn: 5, eras: [['e', 9]] },
    { go: 0 },
  ];
  expect
    .soft(
      War.good(o, 'a') &&
        War.good({ ...o, turn: 5, done: [1, 0], gone: [1], log: [[3, 0, ['go']]], eras: [['e', 2]] }, 'a') &&
        bad.every((b) => !War.good({ ...o, ...b }, 'a')) &&
        !War.good(null, 'a'),
      'a broken war is not opened',
    )
    .toBeTruthy();
});
