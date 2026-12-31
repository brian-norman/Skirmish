// Is any seat favoured? Mirror duels, split over 4 processes: node tools/lab/bias.js
import * as Sim from '../../src/sim.ts';
import * as AI from '../../src/ai.ts';
import cp from 'node:child_process';

const part = process.argv[2];
if (part === undefined) {
  for (let i = 0; i < 4; i++) cp.spawn(process.execPath, [import.meta.filename, i], { stdio: 'inherit' });
} else {
  const w = [0, 0, 0];
  const t0 = Date.now();
  for (let g = 0; g < 25 && Date.now() - t0 < 50000; g++) {
    const s = Sim.create({ players: 2, seed: 5000 + g * 13 + part * 999, human: false });
    while (s.over === null && s.day < 15) {
      Sim.step(s, 1 / 30);
      AI.step(s, 1 / 30);
      s.ev.length = 0;
    }
    w[s.over === null ? 2 : s.over]++;
  }
  // even open-field fight, no AI
  const f = [0, 0];
  for (let g = 0; g < 60; g++) {
    const s = Sim.create({ players: 2, seed: g + part * 100, human: false });
    s.walls = [];
    s.structs = [];
    s.river = [];
    s.bridges = [];
    s.woods = [];
    s.hills = [];
    s.coast = [];
    s.lakes = [];
    s.troops.forEach((t, i) => {
      t.x = t.o ? 900 : 600;
      t.y = 500 + (i % 12) * 13;
    });
    for (const o of [0, 1]) {
      Sim.order(
        s,
        o,
        s.troops.filter((t) => t.o === o).map((t) => t.id),
        750,
        575,
      );
    }
    for (let k = 0; k < 1500; k++) {
      Sim.step(s, 1 / 30);
      s.ev.length = 0;
    }
    f[0] += Sim.troopCount(s, 0) > 0;
    f[1] += Sim.troopCount(s, 1) > 0;
  }
  console.log('AI duels 0/1/unfinished', w.join('/'), '| open field survivors', f.join('/'));
}
