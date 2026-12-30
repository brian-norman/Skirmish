// The simulation must be repeatable to the last bit. node test/exact.js
import * as Sim from '../src/sim.ts';
import * as AI from '../src/ai.ts';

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
console.log('own sin/cos/atan2 largest error', e);
if (e > 1e-7) process.exitCode = 1;
const ids = [3, 900, 17, 18, 4021];
if (Sim.unpack(Sim.pack(ids)).join() !== [...ids].sort((a, b) => a - b).join()) {
  console.log('FAIL pack');
  process.exitCode = 1;
}
const s = Sim.create({ players: 3, seed: 5, human: false });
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
console.log(
  Sim.mark(s) === before
    ? 'ok   bad commands change nothing'
    : ((process.exitCode = 1), 'FAIL bad command got through'),
);
for (const [x, y] of [
  [-1, 300],
  [300, -1],
  [s.w + 1, 300],
  [300, s.h + 1],
]) {
  Sim.apply(s, 0, ['go', x, y, '*']);
}
console.log(
  s.troops.some((t) => t.moving)
    ? ((process.exitCode = 1), 'FAIL troops sent off the map')
    : 'ok   nobody can be sent off the map',
);
// Someone who gives up before the endgame is ignored too
console.log(
  Sim.apply(s, 0, ['yield']) || !s.players[0].alive
    ? ((process.exitCode = 1), 'FAIL conceded too early')
    : 'ok   nobody can concede before the endgame',
);
// Someone who drops out of an online war is handed the state as JSON, at any moment, and must then stay in step.
{
  let bad = 0;
  let n = 0;
  for (const [players, seed] of [
    [2, 11],
    [3, 5],
    [5, 8],
    [8, 42],
  ]) {
    const a = Sim.create({ players, seed, human: false });
    let b = null;
    if (players === 2) {
      a.day = Sim.RULES.final.from;
      a.t = a.day * 45 + 1;
    }
    /* straight to the endgame */ const go = (s) => {
      s.ev.length = 0;
      Sim.step(s, 1 / 30);
      AI.step(s, 1 / 30, 'normal');
    };
    for (let i = 0; i < 30 * 110 && a.over === null; i++) {
      if (i % 211 === 0) b = Sim.fit(JSON.parse(JSON.stringify({ ...a, ev: [] })));
      if (i % 50 === 0) {
        const c = ['go', a.w * (((i * 7) % 97) / 97), a.h * (((i * 3) % 89) / 89), '*'];
        Sim.apply(a, i % players, c);
        Sim.apply(b, i % players, c);
      }
      go(a);
      go(b);
      n++;
      if (Sim.mark(a) !== Sim.mark(b)) {
        bad++;
        break;
      }
    }
  }
  console.log(
    bad
      ? ((process.exitCode = 1), 'FAIL a copied war drifts')
      : `ok   a copied war stays the same for ${n} steps`,
  );
}
