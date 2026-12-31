// How long does someone who never touches the controls last? node tools/lab/idle.js
import * as Sim from '../../src/sim.ts';
import * as AI from '../../src/ai.ts';
import cp from 'node:child_process';

const lv = process.argv[2];
if (!lv) {
  for (const l of ['easy', 'normal', 'hard']) {
    cp.spawn(process.execPath, [import.meta.filename, l], { stdio: 'inherit' });
  }
} else {
  const d = [];
  const t0 = Date.now();
  for (let g = 0; g < 8 && Date.now() - t0 < 40000; g++) {
    const s = Sim.create({ players: 4, seed: 300 + g * 31 });
    while (s.players[0].alive && s.over === null && s.day < 20) {
      Sim.step(s, 1 / 30);
      AI.step(s, 1 / 30, lv);
      s.ev.length = 0;
    }
    d.push((s.t / 45).toFixed(1));
  }
  console.log(lv, 'idle player falls on day', d.join(' '));
}
