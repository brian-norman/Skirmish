// Numbers that stand in for "is it a good story?": node test/drama.js [level] [players]
const Sim = require('../public/sim.js'), AI = require('../public/ai.js'), [, , level = 'normal', P = 4, part] = process.argv;
const power = (s, p) => p.alive ? 8 * s.structs.filter(b => b.o === p.id).length + Sim.troopCount(s, p.id) : 0;
function war(seed, end) {
  const s = Sim.create({ players: +P, seed, human: false }), r = { drops: 0, fought: 0, opened: 0, byWeak: 0, booms: 0, killed: 0, swings: 0, extra: 0, duels: 0, lead: -1, changes: 0, led: [], worst: s.players.map(() => 1) }; const hot = new Set();
  while (s.over === null && s.day < 25 && Date.now() < end) {
    Sim.step(s, 1 / 30); AI.step(s, 1 / 30, level); let boom = false;
    for (const e of s.ev) { if (e.k === 'drop') r.drops++; if (e.k === 'duel') { r.duels++; r.extra += !!(e.a[2] || e.b[2]); } if (e.k === 'boom') { r.booms++; boom = true; } if (boom && e.k === 'die') r.killed++;
      if (e.k === 'open') { r.opened++; const n = s.players.map(p => power(s, p)), live = n.filter(x => x > 0).sort((a, b) => a - b); r.byWeak += n[e.o] <= live[(live.length - 1) >> 1]; } }
    s.ev.length = 0; for (const d of s.drops || []) if (d.mixed && !hot.has(d.id)) { hot.add(d.id); r.fought++; }
    if (s.n % 150 === 0) { const n = s.players.map(p => power(s, p)), all = n.reduce((a, b) => a + b, 0), top = Math.max(...n), m = n.indexOf(top); if (top > 1.15 * Math.max(...n.filter((_, i) => i !== m)) && m !== r.lead) { if (r.lead >= 0) r.changes++; r.lead = m; } n.forEach((x, i) => { if (s.t > 60) r.worst[i] = Math.min(r.worst[i], x / all * s.players.filter(p => p.alive).length); }); }
    if (s.n % 1350 === 0) r.led.push(r.lead);
  }
  return s.over === null ? null : { ...r, min: s.t / 60, late: r.led.length ? r.led.filter(m => m === s.over).length && (r.led.length - 1 - r.led.findLastIndex(m => m !== s.over)) / r.led.length : 1, came: r.worst[s.over] < 0.6 };
}
if (part === undefined) { const cp = require('child_process'), all = []; let left = 4; for (let i = 0; i < 4; i++) { const c = cp.spawn(process.execPath, [__filename, level, P, i]); let o = ''; c.stdout.on('data', d => o += d); c.stderr.pipe(process.stderr); c.on('close', () => { all.push(...JSON.parse(o || '[]')); if (!--left) report(all); }); } }
else { const out = [], end = Date.now() + 50000; for (let g = 0; Date.now() < end - 6000; g++) { const r = war(+part * 1000 + g * 31, end); if (r) out.push(r); } console.log(JSON.stringify(out)); }
function report(R) { const mid = k => { const a = R.map(r => r[k]).sort((x, y) => x - y); return a[a.length >> 1]; }, sum = k => R.reduce((n, r) => n + r[k], 0), pc = (a, b) => Math.round(100 * a / Math.max(1, b)) + '%';
  const q = R.map(r => r.min).sort((a, b) => a - b);
  console.log(`${level}, ${P} players, ${R.length} wars | minutes ${q[q.length >> 2]?.toFixed(1)} / ${mid('min')?.toFixed(1)} / ${q[q.length * 3 >> 2]?.toFixed(1)} | lead changes ${mid('changes')} | winner had been far behind ${pc(R.filter(r => r.came).length, R.length)} | share of war already decided ${pc(mid('late'), 1)}`);
  console.log(`  crates ${(sum('drops') / R.length).toFixed(0)} a war, fought over ${pc(sum('fought'), sum('drops'))}, opened ${pc(sum('opened'), sum('drops'))}, by a weaker half ${pc(sum('byWeak'), sum('opened'))} | airstrikes ${(sum('booms') / R.length).toFixed(1)} a war, kills each ${(sum('killed') / Math.max(1, sum('booms'))).toFixed(1)} | duels with extra dice ${pc(sum('extra'), sum('duels'))}`); }
