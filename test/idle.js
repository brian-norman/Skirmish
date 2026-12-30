// How long does someone who never touches the controls last? node test/idle.js
const Sim = require('../public/sim.js'),
  AI = require('../public/ai.js'),
  lv = process.argv[2];
if (!lv)
  for (const l of ['easy', 'normal', 'hard'])
    require('child_process').spawn(process.execPath, [__filename, l], { stdio: 'inherit' });
else {
  const d = [],
    t0 = Date.now();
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
