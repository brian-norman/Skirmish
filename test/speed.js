// How long does a step of the simulation take? node test/speed.js [commit to compare with, e.g. origin/main]
// The same wars for everyone, with the computers of today. With a commit: its sim.js against this one. Times are the best of three rounds, as other programs only ever make it slower.
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  cp = require('child_process'),
  PUB = path.join(__dirname, '../public'),
  H = 1 / 30;
if (process.argv[2] === 'time') {
  // the most crowded moments of a few wars, stepped over and over from the same start
  const Sim = require(path.join(process.argv[3], 'sim.js')),
    AI = require(path.join(process.argv[3], 'ai.js')),
    out = {};
  for (const n of [2, 4, 8]) {
    let best = [1e9, 1e9],
      troops = 0;
    const starts = [0, 1].map((g) =>
      JSON.parse(fs.readFileSync(path.join(process.argv[4], `${n}-${g}.json`), 'utf8')),
    );
    for (let round = 0; round < 3; round++) {
      let sim = 0n,
        ai = 0n,
        k = 0;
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
  const ref = process.argv[2],
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'speed-')),
    Sim = require('../public/sim.js'),
    AI = require('../public/ai.js');
  for (const [n, days] of [
    [2, 3],
    [4, 5],
    [8, 5],
  ])
    for (const g of [0, 1]) {
      const s = Sim.create({ players: n, seed: 500 + g * 31, human: false });
      while (s.over === null && s.day < days) {
        Sim.step(s, H);
        AI.step(s, H, 'normal');
        s.ev.length = 0;
      }
      fs.writeFileSync(path.join(tmp, `${n}-${g}.json`), JSON.stringify(s));
    }
  const time = (dir) =>
      JSON.parse(cp.execFileSync(process.execPath, [__filename, 'time', dir, tmp], { encoding: 'utf8' })),
    now = time(PUB);
  let was = null;
  if (ref) {
    const dir = path.join(tmp, 'old');
    fs.mkdirSync(dir);
    fs.writeFileSync(
      path.join(dir, 'sim.js'),
      cp.execFileSync('git', ['show', `${ref}:public/sim.js`], { cwd: __dirname, maxBuffer: 1e8 }),
    );
    fs.copyFileSync(path.join(PUB, 'ai.js'), path.join(dir, 'ai.js'));
    was = time(dir);
  }
  console.log(
    `microseconds a step (one is due every 33,333 at normal speed)${ref ? `, and ${ref} from the same start` : ''}`,
  );
  for (const n in now)
    console.log(
      `  ${n} players, from ${now[n][2]} troops: ${now[n][0].toFixed(0)} for the rules, ${now[n][1].toFixed(0)} for the computers${was ? `   rules before: ${was[n][0].toFixed(0)}, so ${(was[n][0] / now[n][0]).toFixed(2)}× as fast` : ''}`,
    );
  fs.rmSync(tmp, { recursive: true });
}
