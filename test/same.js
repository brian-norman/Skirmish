// Do these rules still play exactly the same wars as another commit? For changes to sim.js or ai.js that should only make them faster.
//   node test/same.js [commit, origin/main if left out] [wars of each kind, 2]
// Compares every event, the fingerprint of every second and the whole state every ten, in wars of 2 to 8, in teams, and in every mission.
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  cp = require('child_process'),
  farm = require('./farm.js'),
  { replay } = require('./replay.js'),
  FILES = ['sim.js', 'ai.js', 'campaign.js'];
if (farm.hand)
  farm.work(({ dir, ...o }) => {
    try {
      return play(dir, o);
    } catch (e) {
      return `broke: ${e.message}`;
    }
  });
else compare();
function play(dir, { n, id, ...war }) {
  const [Sim, AI, Campaign] = FILES.map((f) => require(path.join(dir, f))),
    { steps, hash } = replay({ Sim, AI, Campaign }, { ...war, players: n, mission: id });
  return `${steps} ${hash}`;
}
function compare() {
  const ref = process.argv[2] || 'origin/main',
    N = +process.argv[3] || 2,
    here = path.join(__dirname, '../public'),
    there = fs.mkdtempSync(path.join(os.tmpdir(), 'same-')),
    levels = ['normal', 'hard', 'easy'],
    jobs = [];
  for (const f of FILES)
    fs.writeFileSync(
      path.join(there, f),
      cp.execFileSync('git', ['show', `${ref}:public/${f}`], { cwd: __dirname, maxBuffer: 1e8 }),
    );
  for (let g = 0; g < N; g++) {
    for (const n of [8, 6, 4, 3, 2]) jobs.push({ n, seed: 900 + 77 * g + n, level: levels[(g + n) % 3] });
    jobs.push(
      { n: 6, seed: 40 + g, level: 'normal', teams: [0, 0, 1, 1, 2, 2] },
      { n: 4, seed: 60 + g, level: 'hard', teams: [0, 1, 0, 1] },
    );
  }
  for (const m of require('../public/campaign.js').MISSIONS)
    if (require(path.join(there, 'campaign.js')).find(m.id))
      jobs.push({ id: m.id, seed: 7, level: 'normal' }); // one that is new has nothing to be compared with
  const got = {},
    both = jobs.flatMap((o, i) => [
      { ...o, i, dir: there },
      { ...o, i, dir: here },
    ]);
  farm(__filename, both, (r, { i }) => {
    if (!got[i]) return void (got[i] = r);
    const o = jobs[i],
      ok = got[i] === r && !r.startsWith('broke');
    console.log(
      ok ? 'ok  ' : 'FAIL',
      `same: ${o.id || `${o.n} players${o.teams ? ' in teams' : ''}, seed ${o.seed}`}, ${o.level}: ${r.startsWith('broke') ? r : r.split(' ')[0] + ' steps'}`,
    );
    if (!ok) process.exitCode = 1;
  })
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    })
    .then(() => fs.rmSync(there, { recursive: true }));
}
