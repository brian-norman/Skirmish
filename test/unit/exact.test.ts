// @ts-nocheck
// The simulation must be repeatable to the last bit.
import { expect, test } from 'vitest';
import * as Sim from '../../src/sim.ts';
import * as AI from '../../src/ai.ts';

const aWar = () => Sim.create({ players: 3, seed: 5, human: false });

test('own sin, cos and atan2 are close to the real ones', () => {
  let e = 0;
  for (let i = 0; i < 2e5; i++) {
    const x = (Math.random() - 0.5) * 60;
    const y = (Math.random() - 0.5) * 60;
    e = Math.max(
      e,
      Math.abs(Sim.sin(x) - Math.sin(x)),
      Math.abs(Sim.cos(x) - Math.cos(x)),
      Math.abs(Sim.atan2(y, x) - Math.atan2(y, x)),
    );
  }
  expect(e, 'own sin/cos/atan2 largest error').toBeLessThanOrEqual(1e-7);
});

test('a list of troops can be packed and unpacked', () => {
  const ids = [3, 900, 17, 18, 4021];
  expect(Sim.unpack(Sim.pack(ids)).join()).toBe([...ids].sort((a, b) => a - b).join());
});

test('bad commands change nothing', () => {
  const s = aWar();
  const before = Sim.mark(s);
  for (const c of [
    null,
    5,
    [],
    ['go', NaN, 1, '*'],
    ['go', '1', 2, '*'],
    ['put', 'base', 500, 500],
    ['put', '__proto__', 1, 1],
    ['wall', [[0, 0, 900, 900]]],
    ['wall', 'x'],
    ['pick', 7],
    ['go', 1, 1, { a: 1 }],
    ['zap'],
  ]) {
    Sim.apply(s, 0, c);
  }
  Sim.apply(s, 99, ['go', 1, 1, '*']);
  expect(Sim.mark(s)).toBe(before);
});

test('nobody can be sent off the map', () => {
  const s = aWar();
  for (const [x, y] of [
    [-1, 300],
    [300, -1],
    [s.w + 1, 300],
    [300, s.h + 1],
  ]) {
    Sim.apply(s, 0, ['go', x, y, '*']);
  }
  expect(s.troops.filter((t) => t.moving)).toEqual([]);
});

test('nobody can concede before the endgame', () => {
  const s = aWar();
  expect(Sim.apply(s, 0, ['yield'])).toBeFalsy();
  expect(s.players[0].alive).toBeTruthy();
});

// Someone who drops out of an online war is handed the state as JSON, at any moment, and must then stay in step.
test.each([
  { players: 2, seed: 11 },
  { players: 3, seed: 5 },
  { players: 5, seed: 8 },
  { players: 8, seed: 42 },
])('a copied war stays the same: $players players', ({ players, seed }) => {
  const a = Sim.create({ players, seed, human: false });
  let b = null;
  if (players === 2) {
    // straight to the endgame
    a.day = Sim.RULES.final.from;
    a.t = a.day * 45 + 1;
  }
  const go = (s) => {
    s.ev.length = 0;
    Sim.step(s, 1 / 30);
    AI.step(s, 1 / 30, 'normal');
  };
  let parted = null;
  for (let i = 0; i < 30 * 110 && a.over === null && parted === null; i++) {
    if (i % 211 === 0) b = Sim.fit(JSON.parse(JSON.stringify({ ...a, ev: [] })));
    if (i % 50 === 0) {
      const c = ['go', a.w * (((i * 7) % 97) / 97), a.h * (((i * 3) % 89) / 89), '*'];
      Sim.apply(a, i % players, c);
      Sim.apply(b, i % players, c);
    }
    go(a);
    go(b);
    if (Sim.mark(a) !== Sim.mark(b)) parted = i;
  }
  expect(parted, 'the step at which the copy drifts').toBeNull();
});
