// Can the campaign's missions be won, and lost? Bots of different skill play each one: node test/missions.js [wars] [mission or rival]
//   idle   touches nothing and must always lose
//   plain  takes what is free, then throws everyone at the goal
//   keen   also flanks, spends what mornings bring, and waits for a proper army
const Sim = require('../public/sim.js'), AI = require('../public/ai.js'), C = require('../public/campaign.js'), cp = require('child_process');
const N = +process.argv[2] || 8, job = process.argv[3]?.includes('/') && process.argv[3], only = process.argv[3], hyp = Math.hypot, H = 1 / 30;
const mine = s => s.troops.filter(t => t.o === 0), go = (s, ts, x, y) => ts.length && Sim.order(s, 0, ts.map(t => t.id), x, y);
const near = (s, o, x, y, r) => s.troops.filter(t => t.o === o && hyp(t.x - x, t.y - y) < r);
function put(s, k, x, y) { for (let r = 0; r < 260; r += 14) for (let a = 0; a < 6.3; a += 0.5) if (s.players[0].inv[k] > 0 && Sim.place(s, 0, k, x + Math.cos(a) * r, y + Math.sin(a) * r)) return; }
function bot(s, kind, L) {
  const p = s.players[0]; if (p.offer) Sim.choose(s, 0, Math.max(0, p.offer.indexOf(kind === 'keen' && s.day % 3 === 2 ? 'castle' : 'barracks')));
  if (kind === 'idle' || s.n % 60) return; const b = s.structs.find(q => q.k === 'base' && q.o === 0); if (!b) return;
  put(s, 'barracks', b.x + 170, b.y); const id = s.mission.id, free = mine(s).filter(t => !t.moving), all = mine(s).length, room = Sim.housing(s, 0);
  const post = s.structs.filter(q => q.o < 0).sort((u, v) => hyp(u.x - b.x, u.y - b.y) - hyp(v.x - b.x, v.y - b.y))[0]; // free posts first
  if (MAGPIE[id]) return MAGPIE[id](s, kind, free, b, post);
  if (post && !near(s, 0, post.x, post.y, 90).length && !mine(s).some(t => hyp(t.tx - post.x, t.ty - post.y) < 60)) { go(s, free.sort((u, v) => hyp(u.x - post.x, u.y - post.y) - hyp(v.x - post.x, v.y - post.y)).slice(0, 5), post.x, post.y); return; }
  const rest = free.filter(t => !s.structs.some(q => q.capBy === 0 && hyp(q.x - t.x, q.y - t.y) < 90)); let at, need = 12, from = null;
  if (id === 'hill') { at = [800, 550]; need = near(s, 1, ...at, 130).length * 1.5 + 6; from = [800, 330]; if (kind === 'keen' && near(s, 0, ...at, 90).length > 8) put(s, 'castle', ...at); }
  else if (id === 'bridge') { const own = q => s.structs.some(v => v.o === 0 && v.x === q[0]), n = [700, 525], f = [1015, 525]; at = own(n) ? f : n; if (kind === 'keen') at = own(f) ? n : f; need = kind === 'keen' ? 26 : 24; const held = own(n) ? n : own(f) ? f : null; if (held) { const g = near(s, 0, ...held, 100); for (const t of g.slice(0, 9)) { const i = rest.indexOf(t); if (i >= 0) rest.splice(i, 1); } } from = at === f ? [1040, 240] : null; }
  else { const q = s.structs.filter(v => v.o === 1 && v.k === 'barracks' && hyp(v.x - 1480, v.y - 540) > 300)[0]; at = q ? [q.x, q.y] : [1480, 540]; need = q ? 26 : kind === 'keen' ? Math.min(room * 0.92, 95) : 55; if (kind === 'keen' && !q) from = [1500, 940]; }
  const there = rest.filter(t => hyp(t.x - at[0], t.y - at[1]) < 60), crew = rest.filter(t => !there.includes(t));
  if (kind === 'keen' && from) { const set = crew.filter(t => hyp(t.x - from[0], t.y - from[1]) < 110); if (set.length < need) return void (crew.length + there.length >= need && go(s, crew.filter(t => !set.includes(t)), ...from)); if (p.inv.strike) Sim.place(s, 0, 'strike', at[0], at[1] + (id === 'keep' ? 60 : 0)); return void go(s, set, ...at); }
  if (crew.length >= (there.length > 8 ? 4 : need)) { if (p.inv.strike) Sim.place(s, 0, 'strike', ...at); go(s, crew, ...at); }
}
// Against the Magpie: be where the crates are, watch the doors, and do not leave home empty.
const by = (x, y) => (u, v) => hyp(u.x - x, u.y - y) - hyp(v.x - x, v.y - y);
const claim = (s, free, post) => { if (post && !near(s, 0, post.x, post.y, 90).length && !mine(s).some(t => hyp(t.tx - post.x, t.ty - post.y) < 60)) go(s, free.sort(by(post.x, post.y)).splice(0, 5), post.x, post.y); };
function fetch(s, kind, free, share) { // go for loose crates with enough to matter
  for (const d of [...s.drops].filter(d => !(d.own >= 0)).sort((u, v) => u.at - v.at)) { if (kind === 'plain' && s.t < d.at) continue; const here = mine(s).filter(t => hyp(t.tx - d.x, t.ty - d.y) < 70 || hyp(t.x - d.x, t.y - d.y) < 60).length, want = kind === 'keen' ? Math.max(9, near(s, 1, d.x, d.y, 200).length * 1.5 + 4) : 9; if (here < want) go(s, free.sort(by(d.x, d.y)).splice(0, Math.min(Math.ceil(want - here), Math.ceil(free.length * share))), d.x, d.y); }
}
const MAGPIE = {
  crates(s, kind, free, b, post) { if (kind === 'keen' && s.players[0].inv.strike) for (const d of s.drops) if (near(s, 1, d.x, d.y, 55).length > 5 && !near(s, 0, d.x, d.y, 62).length) Sim.place(s, 0, 'strike', d.x, d.y); fetch(s, kind, free, s.drops.length > 1 ? 0.6 : 1); if (!s.drops.length && free.length > 12) claim(s, free, post); },
  posts(s, kind, free, b) { const doors = [[490, 330], [1240, 390], [830, 1010]], guard = kind === 'keen' ? 8 : 12;
    for (const [x, y] of doors) { const own = s.structs.some(q => q.o === 0 && q.x === x && q.y === y), foes = near(s, 1, x, y, 170).length, here = mine(s).filter(t => hyp(t.tx - x, t.ty - y) < 80).length, want = kind === 'keen' && (foes || !own) ? Math.max(guard, foes * 1.6 + 4) : guard; if (here < want) go(s, free.filter(t => !doors.some(d => hyp(t.x - d[0], t.y - d[1]) < 100)).sort(by(x, y)).slice(0, Math.ceil(want - here)), x, y); } },
  hoard(s, kind, free, b, post) { claim(s, free, post); if (kind === 'keen') fetch(s, kind, free, 0.5); const home = free.filter(t => hyp(t.x - b.x, t.y - b.y) < 200).slice(0, kind === 'keen' ? 9 : 4), crew = free.filter(t => !home.includes(t) && !s.structs.some(q => q.capBy === 0 && hyp(q.x - t.x, q.y - t.y) < 90));
    const c = crew.length && s.drops.filter(d => d.own === 1).sort(by(crew.reduce((n, t) => n + t.x, 0) / crew.length, crew.reduce((n, t) => n + t.y, 0) / crew.length))[0]; if (!c) return; const at = crew.filter(t => hyp(t.x - c.x, t.y - c.y) < 66), foes = near(s, 1, c.x, c.y, 130).length;
    if (at.length > 3 && !foes) return; if (crew.length >= (kind === 'keen' ? foes * 1.6 + 10 : 20)) { if (kind === 'keen' && foes > 4) Sim.place(s, 0, 'strike', c.x, c.y); go(s, crew, c.x, c.y); } },
};
function war(id, level, kind, seed) {
  const s = C.build(id, { seed, level }), most = s.structs.length; let peak = 0;
  while (s.over === null && s.day < 30) { Sim.step(s, H); AI.step(s, H, level); C.step(s, H, level); bot(s, kind); s.ev.length = 0; peak = Math.max(peak, Sim.troopCount(s, 1)); if (s.troops.some(t => !(t.x > 0 && t.y > 0))) throw new Error('bad position'); }
  return { win: s.over === 0, day: s.t / 45, peak, stuck: s.over === null, got: s.players.map(p => p.opened || 0), sack: s.mission.sack, stash: s.drops.filter(d => d.own === 1).length };
}
if (job) { const [id, level, kind] = job.split('/'), r = []; for (let i = 0; i < N; i++) r.push(war(id, level, kind, 11 + i * 37)); console.log(JSON.stringify({ job, r })); }
else {
  const jobs = [], list = C.MISSIONS.filter(m => !only || m.id === only || m.rival === only); for (const m of list) for (const l of ['easy', 'normal', 'hard']) for (const k of ['idle', 'plain', 'keen']) if (k !== 'idle' || l !== 'hard') jobs.push([m.id, l, k].join('/'));
  const res = {}, all = jobs.length, run = () => { const j = jobs.shift(); if (!j) return; const c = cp.spawn(process.execPath, [__filename, N, j]); let o = ''; c.stdout.on('data', d => o += d); c.stderr.pipe(process.stderr); c.on('close', () => { res[j] = JSON.parse(o).r; if (Object.keys(res).length === all) report(res, list); run(); }); }; for (let i = 0; i < Math.max(4, require('os').cpus().length); i++) run();
}
function report(res, list) {
  const say = (ok, t) => { console.log(ok ? 'ok  ' : 'FAIL', t); if (!ok) process.exitCode = 1; };
  for (const m of list) { console.log(m.id); for (const j of Object.keys(res).filter(j => j.startsWith(m.id)).sort()) { const r = res[j], d = r.map(x => x.day).sort((a, b) => a - b); console.log(`  ${j.slice(m.id.length + 1).padEnd(13)} won ${r.filter(x => x.win).length}/${r.length}  days ${d[0].toFixed(1)} / ${d[d.length >> 1].toFixed(1)} / ${d.at(-1).toFixed(1)}  rival's peak ${Math.max(...r.map(x => x.peak))}${m.id === 'crates' ? '  crates ' + r.map(x => x.got.join('-')).join(' ') : m.id === 'posts' ? '  sack ' + r.map(x => x.sack.toFixed(1)).join(' ') : m.id === 'hoard' ? '  left ' + r.map(x => x.stash).join(' ') : ''}${r.some(x => x.stuck) ? '  UNFINISHED ' + r.filter(x => x.stuck).length : ''}`); } }
  const won = (id, l, k) => res[`${id}/${l}/${k}`].filter(x => x.win).length / N;
  for (const m of list) { say(!won(m.id, 'easy', 'idle') && !won(m.id, 'normal', 'idle'), `${m.id}: doing nothing never wins`); say(won(m.id, 'normal', 'keen') >= 0.6, `${m.id}: good play wins on normal`); say(won(m.id, 'easy', 'plain') >= 0.6, `${m.id}: plain play wins on easy`); say(won(m.id, 'hard', 'keen') > 0, `${m.id}: hard is possible`); }
}
