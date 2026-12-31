// Plays AI-only games headlessly, one process per player count.
//   node tools/lab/balance.js [games] [level]
import * as Sim from '../../src/sim.ts';
import * as AI from '../../src/ai.ts';
import cp from 'node:child_process';

const N = +process.argv[2] || 4;
const level = process.argv[3] || 'normal';
const only = +process.argv[4];
const CAP = 20;
if (!only) {
  for (const p of [2, 3, 4, 6, 8]) {
    cp.spawn(process.execPath, [import.meta.filename, N, level, p], { stdio: 'inherit' });
  }
} else {
  const days = [];
  const wins = {};
  let steps = 0;
  let peak = 0;
  let river = 0;
  const t0 = Date.now();
  for (let g = 0; g < N && Date.now() - t0 < 45000; g++) {
    const s = Sim.create({ players: only, seed: 1000 + g * 77, human: false });
    river += s.river.length > 0;
    while (s.over === null && s.day < CAP) {
      Sim.step(s, 1 / 30);
      AI.step(s, 1 / 30, level);
      s.ev.length = 0;
      steps++;
      peak = Math.max(peak, s.troops.length);
      if (s.troops.some((t) => !(t.x > 0 && t.y > 0))) throw new Error('bad position');
    }
    days.push(
      s.over === null
        ? `unfinished(${s.players.filter((p) => p.alive).length} left)`
        : (s.t / Sim.RULES.daySeconds).toFixed(1),
    );
    if (s.over !== null) wins[s.over] = (wins[s.over] || 0) + 1;
  }
  console.log(
    `${only} players | days ${days.join(' ')} | wins ${JSON.stringify(wins)} | rivers ${river}/${days.length} | peak troops ${peak} | ${((Date.now() - t0) / steps).toFixed(2)} ms/step`,
  );
}
