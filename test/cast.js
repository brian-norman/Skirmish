// Is every temper (TEMPERS in ai.js) a real somebody? Each must win its share, and play so differently that a person could tell.
//   node test/cast.js [players, 4] [wars, 160] [level, normal] [raider.guard=0.5,warlord.likes.base=2, to try other numbers]
// Under each temper: how far it is from the average of all, in the usual gaps between equal computers (USUAL in metrics.js). Beyond 0.5 somebody would notice.
const os = require('os'), cp = require('child_process'), Sim = require('../public/sim.js'), AI = require('../public/ai.js'), P = require('./strategies.js'), M = require('./metrics.js'), H = 1 / 30;
const set = process.argv.find(a => a.includes('=')) || ''; for (const [k, v] of set.split(',').filter(Boolean).map(x => x.split('='))) { const q = k.split('.'), last = q.pop(), o = q.reduce((o, x) => o[x] ||= {}, AI.TEMPERS); o[last] = v === 'true' ? true : v === 'false' ? false : +v; }
if (process.argv[2] === 'play') {
  const [n, wars, level, from, by] = process.argv.slice(3, 8).map((v, i) => i === 2 ? v : +v), out = [];
  for (let g = from; g < wars; g += by) { const s = Sim.create({ players: n, seed: 4000 + g * 41, human: false }), eyes = P.watcher(Sim, s);
    while (s.over === null && s.day < 25) { Sim.step(s, H); AI.step(s, H, level); for (const e of s.ev) eyes.event(e); s.ev.length = 0; if (s.n % 150 === 0) eyes.look(); }
    eyes.done().forEach((did, i) => out.push({ who: s.players[i].temper, won: s.over === i, did })); }
  process.stdout.write(JSON.stringify(out));
} else {
  const n = +process.argv[2] || 4, wars = +process.argv[3] || 160, level = process.argv[4]?.includes('=') ? 'normal' : process.argv[4] || 'normal', by = os.availableParallelism();
  Promise.all(Array.from({ length: by }, (_, i) => new Promise((done, fail) => cp.execFile(process.execPath, [__filename, 'play', n, wars, level, i, by, set], { maxBuffer: 1e8 }, (e, out) => e ? fail(e) : done(JSON.parse(out)))))).then(parts => {
    const all = parts.flat(), ks = Object.keys(M.USUAL), z = (list, k) => (M.mean(list.map(r => r.did[k])) - M.mean(all.map(r => r.did[k]))) / M.USUAL[k];
    console.log(`${n} players, ${level}, ${wars} wars${set && ', ' + set}. An even share is 1.00×, the aim 0.6–1.5×${n < 3 ? ' (0.8–1.2 in a duel)' : ''}`);
    for (const who of Object.keys(AI.TEMPERS)) { const mine = all.filter(r => r.who === who); if (!mine.length) continue; const won = mine.filter(r => r.won).length, [lo, hi] = M.share(won, mine.length).map(v => v / 100 * n), want = n < 3 ? [0.8, 1.2] : [0.6, 1.5];
      const traits = ks.map(k => [k, z(mine, k)]).filter(t => Math.abs(t[1]) >= 0.25).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])), bad = hi < want[0] || lo > want[1] || !traits.some(t => Math.abs(t[1]) >= 0.5); if (bad) process.exitCode = 1;
      console.log(`${bad ? 'FAIL' : 'ok  '} ${who.padEnd(9)}${(won / mine.length * n).toFixed(2)}× (${lo.toFixed(2)}–${hi.toFixed(2)})   ${traits.map(([k, v]) => `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)} ${P.TRAITS[k]}`).join(', ') || 'nobody could tell it from the others'}`); }
  }).catch(e => { console.error(e.message); process.exitCode = 1; });
}
