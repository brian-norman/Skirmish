// Do these rules still play exactly the same wars as another commit? For changes to sim.js or ai.js that should only make them faster.
//   node test/same.js [commit, origin/main if left out] [wars of each kind, 2]
// Compares every event, the fingerprint of every second and the whole state every ten, in wars of 2 to 8, in teams, and in every mission.
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), crypto = require('crypto'), farm = require('./farm.js'), H = 1 / 30, FILES = ['sim.js', 'ai.js', 'campaign.js'];
if (farm.hand) farm.work(({ dir, ...o }) => { try { return play(dir, o); } catch (e) { return `broke: ${e.message}`; } });
else compare();
function play(dir, o) {
  const [Sim, AI, C] = FILES.map(f => require(path.join(dir, f))), h = crypto.createHash('sha256');
  // Key by key in order, less what is empty: a field that is there from the start instead of from its first use is no difference.
  const norm = v => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).filter(k => x[k]).sort().map(k => [k, x[k]])) : x);
  const s = o.id ? C.build(o.id, { seed: o.seed, level: o.level }) : Sim.create({ players: o.n, seed: o.seed, human: false, teams: o.teams || null }); let r = o.seed; const luck = () => (r = r * 16807 % 2147483647) / 2147483647;
  while (s.over === null && s.n < (o.id ? 5000 : 30000)) {
    Sim.step(s, H); AI.step(s, H, o.level); if (o.id) { C.step(s, H, o.level); if (s.players[0].offer) Sim.choose(s, 0, 0); if (s.n % 90 === 0) { const b = s.structs[Math.floor(luck() * s.structs.length)]; Sim.order(s, 0, s.troops.filter(t => t.o === 0 && !t.moving && luck() < 0.7).map(t => t.id), b.x, b.y); } }
    for (const e of s.ev) h.update(JSON.stringify(e)); s.ev.length = 0; if (s.n % 30 === 0) h.update(String(Sim.mark(s))); if (s.n % 300 === 0) h.update(norm(s)); }
  h.update(norm(s)); return `${s.n} ${h.digest('hex')}`;
}
function compare() {
  const ref = process.argv[2] || 'origin/main', N = +process.argv[3] || 2, here = path.join(__dirname, '../public'), there = fs.mkdtempSync(path.join(os.tmpdir(), 'same-')), levels = ['normal', 'hard', 'easy'], jobs = [];
  for (const f of FILES) fs.writeFileSync(path.join(there, f), cp.execFileSync('git', ['show', `${ref}:public/${f}`], { cwd: __dirname, maxBuffer: 1e8 }));
  for (let g = 0; g < N; g++) { for (const n of [8, 6, 4, 3, 2]) jobs.push({ n, seed: 900 + 77 * g + n, level: levels[(g + n) % 3] }); jobs.push({ n: 6, seed: 40 + g, level: 'normal', teams: [0, 0, 1, 1, 2, 2] }, { n: 4, seed: 60 + g, level: 'hard', teams: [0, 1, 0, 1] }); }
  for (const m of require('../public/campaign.js').MISSIONS) if (require(path.join(there, 'campaign.js')).find(m.id)) jobs.push({ id: m.id, seed: 7, level: 'normal' }); // one that is new has nothing to be compared with
  const got = {}, both = jobs.flatMap((o, i) => [{ ...o, i, dir: there }, { ...o, i, dir: here }]);
  farm(__filename, both, (r, { i }) => { if (!got[i]) return void (got[i] = r); const o = jobs[i], ok = got[i] === r && !r.startsWith('broke'); console.log(ok ? 'ok  ' : 'FAIL', `same: ${o.id || `${o.n} players${o.teams ? ' in teams' : ''}, seed ${o.seed}`}, ${o.level}: ${r.startsWith('broke') ? r : r.split(' ')[0] + ' steps'}`); if (!ok) process.exitCode = 1; })
    .catch(e => { console.error(e.message); process.exitCode = 1; }).then(() => fs.rmSync(there, { recursive: true }));
}
