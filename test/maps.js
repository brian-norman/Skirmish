// Every kind of map: sound ground, a way between everyone, and nobody in the water. node test/maps.js
const Sim = require('../public/sim.js'), AI = require('../public/ai.js'), { SHAPES, CLIMATES } = Sim, N = +process.env.N || 6, hyp = (x, y) => Math.sqrt(x * x + y * y);
const ok = (good, name) => { console.log(good ? 'ok  ' : 'FAIL', name); if (!good) process.exitCode = 1; };
const run = (s, secs, each) => { for (let i = 0; i < secs * 30 && s.over === null; i++) { Sim.step(s, 1 / 30); each?.(s); s.ev.length = 0; } };
const kinds = [...Object.keys(CLIMATES), 'mixed'];
for (const shape of Object.keys(SHAPES)) {
  let n = 0, posts = 0, cut = 0, tight = 0, wet = 0, far = 0, detour = 1, land = 0; const t0 = Date.now();
  for (const climate of kinds) for (let players = 2; players <= 8; players++) for (let k = 0; k < N; k++) {
    const s = Sim.create({ players, seed: k * 977 + players * 31 + 5, shape, climate }), B = s.structs.filter(b => b.k === 'base'); n++;
    if (s.structs.length < players * 2 + 1) posts++; if (s.troops.some(t => Sim.deep(s, t.x, t.y))) wet++;
    if ((s.coast.length || s.lakes.length) && B.some(b => Sim.shoreDist(s, b.x, b.y) < Sim.RULES.gate.radius + 24)) tight++;
    for (const b of s.structs) { const c = Sim.quickest(s, B[0].x, B[0].y, b.x, b.y).cost; if (!(c < 1e9)) cut++; }
    // The way to the nearest rival should be about as long for everyone.
    const near = B.map(b => Math.min(...B.filter(q => q !== b).map(q => Sim.quickest(s, b.x, b.y, q.x, q.y).cost))); far = Math.max(far, Math.max(...near) / Math.min(...near)); land += s.lakes.length;
    if (s.structs.some(b => s.structs.some(c => c !== b && hyp(b.x - c.x, b.y - c.y) < 100))) posts++;
  }
  ok(!posts && !cut && !tight && !wet, `${shape}: ${n} maps, ${posts} missing or crowded posts, ${cut} cut off, ${tight} gates too near the water, ${wet} with wet troops, ${(land / n).toFixed(1)} lakes each, ${((Date.now() - t0) / n).toFixed(1)} ms a map`);
  ok(far < 2.2, `${shape}: the longest way to a nearest rival is at most ${far.toFixed(2)} times the shortest`);
}
{ const a = Sim.create({ players: 6, seed: 77 }), b = Sim.create({ players: 6, seed: 77 }); ok(JSON.stringify(a) === JSON.stringify(b), 'the same seed gives the same map');
  const seen = new Set(); for (let i = 0; i < 200; i++) seen.add(Sim.create({ players: 4, seed: i * 7919 }).place.join()); ok(seen.size > 25, `${seen.size} different combinations of country in 200 wars`); }

// Orders to the far side of water: everyone arrives, and nobody gets wet.
for (const [shape, players] of [['mere', 2], ['mere', 6], ['narrows', 4], ['headlands', 7], ['bay', 5], ['sea', 2], ['sea', 6]]) { let there = 0, all = 0, swam = 0, slow = 0;
  for (let seed = 1; seed <= 4; seed++) { const s = Sim.create({ players, seed, shape, climate: 'lakes' }); s.nextDrop = 1e9; s.walls = []; s.troops = s.troops.filter(t => t.o === 0); const B = s.structs.filter(b => b.k === 'base'), to = B[Math.floor(players / 2)], me = B[0]; s.structs = [me]; me.spawn = -1e9;
    const best = Sim.quickest(s, me.x, me.y, to.x, to.y).cost / Sim.RULES.troop.speed; Sim.order(s, 0, s.troops.map(t => t.id), to.x, to.y); let took = 0;
    run(s, best * 1.5 + 10, s => { for (const t of s.troops) if (Sim.deep(s, t.x, t.y)) swam++; if (!took && s.troops.every(t => !t.moving)) took = s.t; }); all += s.troops.length; there += s.troops.filter(t => hyp(t.x - to.x, t.y - to.y) < 90).length; slow = Math.max(slow, (took || 1e3) / best); }
  ok(there === all && !swam && slow < 1.4, `${shape}, ${players} players: ${there} of ${all} walk to the far side, ${swam} steps in deep water, at worst ${slow.toFixed(2)} times the ideal time`); }
{ const s = Sim.create({ players: 2, seed: 3, shape: 'mere', climate: 'meadow' }), [x, y] = [s.w / 2, s.h / 2]; Sim.order(s, 0, s.troops.filter(t => t.o === 0).map(t => t.id), x, y); ok(s.troops.every(t => !Sim.deep(s, t.tx, t.ty)), 'sent into a lake, they stop at the shore');
  ok(Sim.blockedAt(s, 0, 'castle', x, y) === 'Water' && Sim.wallBlockedAt(s, 0, { x1: x, y1: y, x2: x + 40, y2: y }) === 'Water', 'nothing is built in a lake'); }
{ let bad = 0; for (let k = 0; k < 6; k++) { const s = Sim.create({ players: 3, seed: k + 60, human: false, shape: ['mere', 'narrows', 'sea'][k % 3], climate: 'lakes' }); run(s, 150, s => { AI.step(s, 1 / 30); for (const t of s.troops) if (Sim.deep(s, t.x, t.y) && !Sim.sailing(s, t)) bad++; }); } ok(!bad, `whole wars without a swimmer, but for those in boats (${bad})`); }

{ const old = JSON.parse(JSON.stringify(Sim.create({ players: 2, seed: 4, shape: 'plains' }))); delete old.coast; delete old.lakes; run(Sim.fit(old), 5); ok(old.troops.length > 0, 'a war saved before lakes carries on');
  const a = Sim.create({ players: 2, seed: 4, shape: 'mere' }), m = Sim.mark(a); a.lakes[0][0][0]++; ok(m !== Sim.mark(a), 'players whose shores differ notice'); }
