// Does one seat keep winning the same map? Each map is fought several times with other dice.
// node tools/lab/fair.ts [players] [shape|-] [climate|-] [maps] [wars on each] [level]
import cp from 'node:child_process';
import * as Sim from '../../src/sim.ts';
import * as AI from '../../src/ai.ts';

const [, , P = 4, shape = '-', climate = '-', M = 8, K = 8, level = 'normal', part] = process.argv;
if (part === undefined) {
  let left = 4;
  const all = [];
  for (let i = 0; i < 4; i++) {
    const c = cp.spawn(process.execPath, [import.meta.filename, P, shape, climate, M, K, level, i]);
    let o = '';
    c.stdout.on('data', (d) => (o += d));
    c.stderr.pipe(process.stderr);
    c.on('close', () => {
      all.push(...JSON.parse(o));
      if (!--left) rep(all);
    });
  }
} else {
  const out = [];
  for (let m = +part; m < +M; m += 4) {
    const r = [];
    for (let k = 0; k < +K; k++) {
      const o = { players: +P, seed: 4000 + m * 131, human: false };
      if (shape !== '-') o.shape = shape;
      if (climate !== '-') o.climate = climate;
      const s = Sim.create(o);
      s.rng = k * 104729 + m;
      let out = 0;
      while (s.over === null && s.day < 25) {
        Sim.step(s, 1 / 30);
        AI.step(s, 1 / 30, level);
        if (!out && s.players.some((p) => !p.alive)) out = s.t / 45;
        s.ev.length = 0;
      }
      r.push([s.over, s.t / 45, out]);
    }
    out.push(r);
  }
  console.log(JSON.stringify(out));
}
function rep(A) {
  let same = 0;
  let pairs = 0;
  let un = 0;
  const d = [];
  const f = [];
  for (const r of A) {
    const w = r.map((x) => x[0]);
    un += w.filter((x) => x === null).length;
    for (let i = 0; i < w.length; i++) {
      for (let j = 0; j < i; j++) {
        if (w[i] !== null && w[j] !== null) {
          pairs++;
          same += w[i] === w[j];
        }
      }
    }
    for (const x of r) {
      d.push(x[1]);
      f.push(x[2]);
    }
  }
  d.sort((a, b) => a - b);
  f.sort((a, b) => a - b);
  const q = (a, k) => a[Math.floor(a.length * k)].toFixed(1);
  console.log(
    [P + 'p', shape, climate, level].join(' '),
    '| same winner',
    ((same / pairs) * 100).toFixed(0) + '% (fair ' + (100 / P).toFixed(0) + ')',
    '| days',
    q(d, 0.25),
    q(d, 0.5),
    q(d, 0.75),
    '| first out',
    q(f, 0.5),
    '| unfinished',
    un + '/' + d.length,
  );
}
