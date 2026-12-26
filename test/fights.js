// Does good play beat bigger numbers? Staged fights on open ground: node test/fights.js
const Sim = require('../public/sim.js'), N = +process.env.N || 160; for (const kv of (process.env.SET || '').split(',').filter(Boolean)) { const [k, v] = kv.split('='), [x, y] = k.split('.'); Sim.RULES[x][y] = +v; } // SET=charge.run=60,troop.turn=2
// groups: [owner, count, x, y, then] ; then = [x, y] to run at, or null to stand still
function fight(name, groups, want) {
  let won = 0, kept = 0;
  for (let g = 0; g < N; g++) {
    const s = Sim.create({ players: 2, seed: g * 7 + 1, human: false }), proto = s.troops[0]; s.nextDrop = 1e9; s.walls = []; s.structs = []; s.river = []; s.troops = [];
    for (const [o, n, x, y, to, face = 0] of groups) { const ids = []; for (let i = 0; i < n; i++) { const a = i * 2.39996, r = Math.sqrt(i * 58), X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r, t = { ...proto, id: s.next++, o, x: X, y: Y, px: X, py: Y, tx: X, ty: Y, a: face }; s.troops.push(t); ids.push(t.id); } if (to) Sim.order(s, o, ids, ...to); }
    for (let k = 0; k < 2400 && Sim.troopCount(s, 0) && Sim.troopCount(s, 1); k++) { Sim.step(s, 1 / 30); s.ev.length = 0; }
    const a = Sim.troopCount(s, 0), b = Sim.troopCount(s, 1); if (a && !b) { won++; kept += a; } else if (a && b) won += 0.5;
  }
  const pc = Math.round(won / N * 100), good = pc >= want[0] && pc <= want[1]; console.log(good ? 'ok  ' : 'FAIL', `${name}: ${pc}% (want ${want.join('-')}), keeps ${(kept / Math.max(1, won)).toFixed(1)}`); if (!good) process.exitCode = 1;
}
const C = [700, 550], W = Math.PI; // the defender stands at C and faces west
fight('20 walk up to 20, no run-up', [[0, 20, 610, 550, C], [1, 20, ...C, null, W]], [8, 45]);
fight('20 charge 20', [[0, 20, 450, 550, C], [1, 20, ...C, null, W]], [55, 80]);
fight('20 charge 20 from behind', [[0, 20, 950, 550, C], [1, 20, ...C, null, W]], [85, 100]);
fight('20 charge 26 from two sides', [[0, 10, 450, 550, C], [0, 10, 950, 550, C], [1, 26, ...C, null, W]], [60, 92]);
fight('24 charge 30 from two sides', [[0, 12, 700, 300, C], [0, 12, 700, 800, C], [1, 30, ...C, null, W]], [30, 70]);
fight('20 charge 30 head on', [[0, 20, 450, 550, C], [1, 30, ...C, null, W]], [3, 30]);
fight('two charges meet, 20 v 20', [[0, 20, 450, 550, C], [1, 20, 950, 550, C, W]], [40, 60]);
fight('20 stand against 40 charging', [[0, 20, ...C, null, W], [1, 40, 450, 550, C]], [0, 6]);

// Idle troops help nearby, go home afterwards, and do not wander off to things far away.
function idle(name, foes, at, check) {
  const s = Sim.create({ players: 2, seed: 7, human: false }); s.nextDrop = 1e9; s.river = []; const b = s.structs.find(q => q.o === 0); s.structs = s.structs.filter(q => q.k === 'base'); s.structs.find(q => q.o === 1).spawn = b.spawn = -1e6;
  const dir = b.x < s.w / 2 ? 1 : -1, post = { id: s.next++, k: 'barracks', o: 0, x: b.x + dir * 200, y: b.y, spawn: -1e6, capBy: -1, cap: 0 }; s.structs.push(post); const proto = s.troops[0]; s.troops = s.troops.filter(t => t.o === 0);
  for (let i = 0; i < foes; i++) { const x = b.x + dir * (at + 120) + (i % 4) * 13, y = b.y + (i >> 2) * 13; s.troops.push({ ...proto, id: s.next++, o: 1, x, y, px: x, py: y, tx: x, ty: y }); }
  Sim.order(s, 1, s.troops.filter(t => t.o === 1).map(t => t.id), b.x + dir * at, b.y); let far = 0;
  for (let k = 0; k < 1500; k++) { Sim.step(s, 1 / 30); s.ev.length = 0; for (const t of s.troops) if (t.o === 0) far = Math.max(far, Math.hypot(t.x - t.tx, t.y - t.ty)); }
  const good = check(s, post, far); console.log(good ? 'ok  ' : 'FAIL', `${name}: ours ${Sim.troopCount(s, 0)}, theirs ${Sim.troopCount(s, 1)}, went up to ${far.toFixed(0)} from their posts`); if (!good) process.exitCode = 1; }
const home = s => s.troops.every(t => t.o !== 0 || Math.hypot(t.x - t.tx, t.y - t.ty) < 20);
idle('five raid an outpost near the base', 5, 200, (s, post, far) => post.o === 0 && !Sim.troopCount(s, 1) && far > 60 && home(s));
idle('five stand about far away', 5, 620, (s, post, far) => Sim.troopCount(s, 1) === 5 && far < 60 && home(s));

// Every kind of crate does its job, and wars saved before crates existed still load.
const say = (good, name) => { console.log(good ? 'ok  ' : 'FAIL', name); if (!good) process.exitCode = 1; };
for (const k of ['reinforce', 'strike', 'rush', 'turncoat']) {
  const s = Sim.create({ players: 3, seed: 5, human: false }); s.nextDrop = 1e9; s.walls = []; s.river = []; const x = s.w / 2, y = s.h / 2; s.structs = s.structs.filter(b => b.k === 'base');
  s.drops.push({ id: s.next++, k, x, y, at: 0, capBy: -1, cap: 0 }); let i = 0; for (const t of s.troops) if (t.o === 0) { t.x = t.tx = x + (i % 4) * 12; t.y = t.ty = y + (i++ >> 2) * 12; }
  const was = [0, 1, 2].map(p => Sim.troopCount(s, p)), secs = Sim.RULES.supply.open + 0.3; let open = null; for (let n = 0; n < secs * 30; n++) { s.ev.length = 0; Sim.step(s, 1 / 30); open ||= s.ev.find(e => e.k === 'open'); }
  const got = Sim.troopCount(s, 0) - was[0]; say(open && open.o === 0 && !s.drops.length && (k === 'reinforce' ? got >= 10 : k === 'turncoat' ? got >= open.n && open.n > 3 : k === 'rush' ? s.players[0].rush > s.t : s.players[0].inv.strike === 1), `crate: ${k}`);
  if (k === 'strike') { const b = s.structs.find(q => q.o === 1), before = Sim.troopCount(s, 1); say(Sim.apply(s, 0, ['put', 'strike', b.x, b.y]) && !Sim.apply(s, 0, ['put', 'strike', b.x, b.y]), 'one airstrike can be used once'); for (let n = 0; n < 75; n++) Sim.step(s, 1 / 30); say(Sim.troopCount(s, 1) < before - 2, 'the airstrike lands'); }
}
{ const s = JSON.parse(JSON.stringify(Sim.create({ players: 4, seed: 3 }))); for (const k of ['drops', 'bombs', 'nextDrop', 'crates']) delete s[k]; for (const p of s.players) { delete p.inv.strike; delete p.rush; } for (const t of s.troops) delete t.run;
  Sim.fit(s); let dropped = false; for (let n = 0; n < 1500; n++) { Sim.step(s, 1 / 30); dropped ||= s.drops.length > 0; s.ev.length = 0; } say(dropped && s.troops.every(t => Number.isFinite(t.x + t.y)), 'a war saved before crates carries on'); }
