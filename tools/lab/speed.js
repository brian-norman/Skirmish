// How long does a step of the simulation take? node tools/lab/speed.js [commit to compare with, e.g. origin/main]
// The same wars for everyone, with the computers of today. With a commit: its sim.ts against this one. Times are the best of three rounds, as other programs only ever make it slower.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import cp from 'node:child_process';
import { NOW, load, passOn, put, sourcesOf } from './versions.js';

const H = 1 / 30;
if (process.argv[2] === 'time') {
  // the most crowded moments of a few wars, stepped over and over from the same start
  const Sim = load(process.argv[3], 'sim');
  const AI = load(process.argv[3], 'ai');
  const out = {};
  for (const n of [2, 4, 8]) {
    let best = [1e9, 1e9];
    let troops = 0;
    const starts = [0, 1].map((g) =>
      JSON.parse(fs.readFileSync(path.join(process.argv[4], `${n}-${g}.json`), 'utf8')),
    );
    for (let round = 0; round < 3; round++) {
      let sim = 0n;
      let ai = 0n;
      let k = 0;
      for (const start of starts) {
        const s = Sim.fit(JSON.parse(JSON.stringify(start)));
        troops = Math.max(troops, s.troops.length);
        for (let i = 0; i < 1500 && s.over === null; i++) {
          const a = process.hrtime.bigint();
          Sim.step(s, H);
          const b = process.hrtime.bigint();
          AI.step(s, H, 'hard');
          ai += process.hrtime.bigint() - b;
          sim += b - a;
          k++;
          s.ev.length = 0;
        }
      }
      best = [Math.min(best[0], Number(sim) / k / 1e3), Math.min(best[1], Number(ai) / k / 1e3)];
    }
    out[n] = [...best, troops];
  }
  process.stdout.write(JSON.stringify(out));
} else {
  const ref = process.argv[2];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'speed-'));
  const Sim = load(NOW, 'sim');
  const AI = load(NOW, 'ai');
  for (const [n, days] of [
    [2, 3],
    [4, 5],
    [8, 5],
  ]) {
    for (const g of [0, 1]) {
      const s = Sim.create({ players: n, seed: 500 + g * 31, human: false });
      while (s.over === null && s.day < days) {
        Sim.step(s, H);
        AI.step(s, H, 'normal');
        s.ev.length = 0;
      }
      fs.writeFileSync(path.join(tmp, `${n}-${g}.json`), JSON.stringify(s));
    }
  }
  const time = (dir) =>
    JSON.parse(
      cp.execFileSync(process.execPath, [import.meta.filename, 'time', dir, tmp], { encoding: 'utf8' }),
    );
  const now = time(NOW);
  let was = null;
  if (ref) {
    const dir = path.join(tmp, 'mixed');
    const old = path.join(tmp, 'old');
    const [sim] = sourcesOf(ref, ['sim']);
    put([sim], old);
    put(sourcesOf(null, ['ai']), dir);
    passOn(path.join(old, sim.file), path.join(dir, 'sim.ts'));
    was = time(dir);
  }
  console.log(
    `microseconds a step (one is due every 33,333 at normal speed)${ref ? `, and ${ref} from the same start` : ''}`,
  );
  for (const n in now) {
    console.log(
      `  ${n} players, from ${now[n][2]} troops: ${now[n][0].toFixed(0)} for the rules, ${now[n][1].toFixed(0)} for the computers${was ? `   rules before: ${was[n][0].toFixed(0)}, so ${(was[n][0] / now[n][0]).toFixed(2)}× as fast` : ''}`,
    );
  }
  fs.rmSync(tmp, { recursive: true });
}
