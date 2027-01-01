// Does good play beat bigger numbers? Staged fights on open ground: node test/fights.js
const Sim = require('../public/sim.js'), N = +process.env.N || 160; for (const kv of (process.env.SET || '').split(',').filter(Boolean)) { const [k, v] = kv.split('='), [x, y] = k.split('.'); Sim.RULES[x][y] = +v; } // SET=charge.run=60,troop.turn=2
const ok = (good, name) => { console.log(good ? 'ok  ' : 'FAIL', name); if (!good) process.exitCode = 1; };
const flat = s => { s.river = []; s.bridges = []; s.woods = []; s.hills = []; s.coast = []; s.lakes = []; };
// groups: [owner, count, x, y, then] ; then = [x, y] to run at, or null to stand still
function fight(name, groups, want, land = {}) {
  let won = 0, kept = 0;
  for (let g = 0; g < N; g++) {
    const s = Sim.create({ players: 2, seed: g * 7 + 1, human: false }), proto = s.troops[0]; s.nextDrop = 1e9; s.walls = []; s.structs = []; flat(s); Object.assign(s, land); if (land.rushing >= 0) s.players[land.rushing].rush = 1e9; s.troops = [];
    for (const [o, n, x, y, to, face = 0] of groups) { const ids = []; for (let i = 0; i < n; i++) { const a = i * 2.39996, r = Math.sqrt(i * 58), X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r, t = { ...proto, id: s.next++, o, x: X, y: Y, px: X, py: Y, tx: X, ty: Y, a: face }; s.troops.push(t); ids.push(t.id); } if (to) Sim.order(s, o, ids, ...to); }
    for (let k = 0; k < 2400 && Sim.troopCount(s, 0) && Sim.troopCount(s, 1); k++) { Sim.step(s, 1 / 30); s.ev.length = 0; }
    const a = Sim.troopCount(s, 0), b = Sim.troopCount(s, 1); if (a && !b) { won++; kept += a; } else if (a && b) won += 0.5;
  }
  const pc = Math.round(won / N * 100), good = pc >= want[0] && pc <= want[1]; ok(good, `${name}: ${pc}% (want ${want.join('-')}), keeps ${(kept / Math.max(1, won)).toFixed(1)}`);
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

// Double time turns a short dash into a charge.
fight('20 dash at 20 close by', [[0, 20, 550, 550, C], [1, 20, ...C, null, W]], [15, 50]);
fight('20 dash at 20 close by, in double time', [[0, 20, 550, 550, C], [1, 20, ...C, null, W]], [55, 85], { rushing: 0 });

// The lie of the land. The defender stands on a hill or in a forest, or the attacker comes out of one.
const on = [[...C, 95]];
fight('20 charge 20 up a hill', [[0, 20, 450, 550, C], [1, 20, ...C, null, W]], [12, 40], { hills: on });
fight('30 charge 20 up a hill', [[0, 30, 450, 550, C], [1, 20, ...C, null, W]], [55, 97], { hills: on });
fight('20 walk at 20 on a hill', [[0, 20, 625, 550, C], [1, 20, ...C, null, W]], [0, 12], { hills: on });
fight('20 stand on a hill, 26 climb it', [[0, 20, ...C], [1, 26, 950, 550, C, W]], [35, 65], { hills: on });
fight('20 charge 20 in a forest, as anywhere else', [[0, 20, 450, 550, C], [1, 20, ...C, null, W]], [50, 80], { woods: on });
fight('20 walk at 20 on open ground', [[0, 20, 625, 550, C], [1, 20, ...C, null, W]], [5, 40]);

// A river is a line worth holding: those waiting on the bank stay out of it, and whoever wades up to them has no extra die.
const river = { river: [[560, -100], [560, 500], [560, 1400]] }, bank = [608, 550];
fight('26 wade at 20 on the bank', [[0, 26, 380, 550, bank], [1, 20, ...bank, null, W]], [40, 85], river);
fight('26 cross a bridge to 20 on the bank', [[0, 26, 380, 550, bank], [1, 20, ...bank, null, W]], [85, 100], { ...river, bridges: [[560, 550, 1, 0]] });
{
  const scene = (theirs, to, post, seed = 7) => { const s = Sim.create({ players: 2, seed, human: false }), proto = s.troops[0]; flat(s); Object.assign(s, { nextDrop: 1e9, walls: [], structs: [], troops: [] }, river);
    if (post) s.structs.push({ id: s.next++, k: 'barracks', o: 1, x: post[0], y: post[1], spawn: -1e6, capBy: -1, cap: 0 });
    const put = (o, n, x, y) => Array.from({ length: n }, (_, i) => { const X = x + (i % 2) * 13, Y = y + (i >> 1) * 13, id = s.next++; s.troops.push({ ...proto, id, o, x: X, y: Y, px: X, py: Y, tx: X, ty: Y }); return id; });
    put(1, 12, 625, 510); const ids = put(0, 6, ...theirs); if (to) Sim.order(s, 0, ids, ...to);
    let wet = 0, dice = 0, coming = 0; for (let k = 0; k < 900; k++) { Sim.step(s, 1 / 30); if (s.troops.some(t => t.o === 0 && Sim.inWater(s, t.x, t.y) && t.moving)) coming++; wet = Math.max(wet, s.troops.filter(t => t.o === 1 && Sim.inWater(s, t.x, t.y)).length);
      for (const e of s.ev) if (e.k === 'duel') for (const [, , more, id] of [e.a, e.b]) { const t = s.troops.find(t => t.id === id); if (t && Sim.inWater(s, t.x, t.y)) dice = Math.max(dice, more); } s.ev.length = 0; } return { s, wet, dice, coming }; };
  const wade = scene([400, 520], [660, 540]); ok(wade.coming > 30 && wade.wet === 0, 'idle troops wait on the bank for rivals wading across'); ok(wade.dice === 0, 'nobody in the water rolls an extra die');
  const across = scene([505, 510]); ok(across.wet === 0 && Sim.troopCount(across.s, 0) === 6, 'and leave those on the other bank alone');
  let saved = 0; for (let g = 0; g < 40; g++) { const { s } = scene([565, 510], null, [630, 480], g * 7 + 1); saved += s.structs[0].o === 1 && !Sim.troopCount(s, 0); }
  ok(saved > 28, `but go in to save a building from rivals standing in the river (${saved} of 40)`); }

// Climbing is slow and coming down is fast, but only up and down the slope.
{ const H = Sim.RULES.hill, R = 95, walk = (x1, y1, x2, y2, hills) => { const s = Sim.create({ players: 2, seed: 7, human: false }), t = { ...s.troops[0], x: x1, y: y1, px: x1, py: y1, tx: x1, ty: y1, run: 0 }; flat(s); Object.assign(s, { nextDrop: 1e9, walls: [], structs: [], troops: [t], hills }); Sim.order(s, 0, [t.id], x2, y2);
    let n = 0; while (t.moving && n < 900) { Sim.step(s, 1 / 30); n++; } return { secs: n / 30 }; };
  const [x, y] = C, hill = [[x, y, R]], none = walk(x - R, y, x - R * 0.4, y, []).secs, up = walk(x - R, y, x - R * 0.4, y, hill).secs, down = walk(x - R * 0.4, y, x - R, y, hill).secs, near = (a, b) => Math.abs(a - b) < 0.1;
  ok(near(up, none / H.up) && near(down, none / H.down), `climbing takes ${up.toFixed(1)} s, coming down ${down.toFixed(1)}, the same way on the flat ${none.toFixed(1)}`);
  ok(near(walk(x - 20, y, x + 20, y, hill).secs, walk(x - 20, y, x + 20, y, []).secs), 'the top is level');
  const over = walk(x - R, y, x + R, y, hill).secs / walk(x - R, y, x + R, y, []).secs; ok(over < 1.15, `going over the top takes ${over.toFixed(2)} times as long as flat ground, so nobody needs to go round`); }

// An ambush needs no rule of its own: whoever lets a column pass a forest and then falls on it hits it from behind. And however many reasons there are for an extra die, it is one: a second reason wins ties.
{ const crowd = (s, proto, o, n, x, y) => Array.from({ length: n }, (_, i) => { const a = i * 2.39996, r = Math.sqrt(i * 58), X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r, id = s.next++; s.troops.push({ ...proto, id, o, x: X, y: Y, px: X, py: Y, tx: X, ty: Y, a: W / 2 }); return id; });
  let won = 0, most = 0; for (let g = 0; g < N; g++) {
    const s = Sim.create({ players: 2, seed: g * 7 + 1, human: false }), proto = s.troops[0]; flat(s); Object.assign(s, { nextDrop: 1e9, walls: [], structs: [], troops: [], woods: [[...C, 80]] });
    const us = crowd(s, proto, 0, 16, ...C), them = crowd(s, proto, 1, 20, 350, 680); Sim.order(s, 1, them, 1050, 680); let out = false;
    for (let k = 0; k < 2400 && Sim.troopCount(s, 0) && Sim.troopCount(s, 1); k++) { const f = s.troops.filter(t => t.o === 1), x = f.reduce((n, t) => n + t.x, 0) / f.length, y = f.reduce((n, t) => n + t.y, 0) / f.length; out ||= x > C[0];
      if (out && k % 20 === 0) Sim.order(s, 0, us, f.some(t => t.moving) ? x + 25 : x, y); Sim.step(s, 1 / 30); for (const e of s.ev) if (e.k === 'duel') most = Math.max(most, e.a[2], e.b[2]); s.ev.length = 0; }
    won += Sim.troopCount(s, 0) && !Sim.troopCount(s, 1) ? 1 : 0; }
  ok(won / N > 0.75, `16 in a forest fall on 20 walking past, and win ${Math.round(100 * won / N)}%`); ok(most === 1, 'extra dice do not add up'); }
{ const all = { a: [0, 0], b: [0, 0], c: [0, 0] }; // ties: how many, and how many went to whoever stands on the hill
  for (const [k, castles] of [['a', [1]], ['b', []], ['c', [0, 1]]]) for (let g = 0; g < 300; g++) { const s = Sim.create({ players: 2, seed: g * 7 + 1, human: false }), proto = s.troops[0]; flat(s); Object.assign(s, { nextDrop: 1e9, walls: [], hills: [[...C, 95]] });
    s.structs = castles.map(o => ({ id: s.next++, k: 'castle', o, x: C[0], y: C[1] + (o ? 60 : -60), spawn: 0, capBy: -1, cap: 0 })); s.troops = [[0, C[0] - 48, 0, 100], [1, C[0] - 30, W, 0]].map(([o, x, a, run]) => ({ ...proto, id: s.next++, o, x, y: C[1], px: x, py: C[1], tx: o ? x : C[0], ty: C[1], a, run, moving: !o })); // one ring apart
    while (!s.ev.some(e => e.k === 'duel') && s.t < 3) Sim.step(s, 1 / 30); const e = s.ev.find(e => e.k === 'duel'); if (!e || e.a[1] !== e.b[1]) continue; all[k][0]++; all[k][1] += e.trump && e.w >= 0 && (e.w ? e.b : e.a)[0] === 1; }
  ok(all.a[0] > 20 && all.a[1] === all.a[0], `a castle on a hill wins ties against a charge (${all.a.join(', ')})`); ok(all.b[0] > 20 && all.b[1] === 0, 'a hill alone does not'); ok(all.c[0] > 20 && all.c[1] === 0, 'and two reasons against two are even'); }

// Idle troops help nearby, go home afterwards, and do not wander off to things far away.
function idle(name, foes, at, check) {
  const s = Sim.create({ players: 2, seed: 7, human: false }); s.nextDrop = 1e9; flat(s); const b = s.structs.find(q => q.o === 0); s.structs = s.structs.filter(q => q.k === 'base'); s.structs.find(q => q.o === 1).spawn = b.spawn = -1e6;
  const dir = b.x < s.w / 2 ? 1 : -1, post = { id: s.next++, k: 'barracks', o: 0, x: b.x + dir * 200, y: b.y, spawn: -1e6, capBy: -1, cap: 0 }; s.structs.push(post); const proto = s.troops[0]; s.troops = s.troops.filter(t => t.o === 0);
  for (let i = 0; i < foes; i++) { const x = b.x + dir * (at + 120) + (i % 4) * 13, y = b.y + (i >> 2) * 13; s.troops.push({ ...proto, id: s.next++, o: 1, x, y, px: x, py: y, tx: x, ty: y }); }
  Sim.order(s, 1, s.troops.filter(t => t.o === 1).map(t => t.id), b.x + dir * at, b.y); let far = 0;
  for (let k = 0; k < 1500; k++) { Sim.step(s, 1 / 30); s.ev.length = 0; for (const t of s.troops) if (t.o === 0) far = Math.max(far, Math.hypot(t.x - t.tx, t.y - t.ty)); }
  const good = check(s, post, far); ok(good, `${name}: ours ${Sim.troopCount(s, 0)}, theirs ${Sim.troopCount(s, 1)}, went up to ${far.toFixed(0)} from their posts`); }
const home = s => s.troops.every(t => t.o !== 0 || Math.hypot(t.x - t.tx, t.y - t.ty) < 20);
idle('five raid an outpost near the base', 5, 200, (s, post, far) => post.o === 0 && !Sim.troopCount(s, 1) && far > 60 && home(s));
idle('five stand about far away', 5, 620, (s, post, far) => Sim.troopCount(s, 1) === 5 && far < 60 && home(s));

// Idle troops with nothing else to do pull down rival walls near their post, and only those.
{ const scene = (foe) => {
    const s = Sim.create({ players: 2, seed: 7, human: false }); s.nextDrop = 1e9; flat(s); s.structs = s.structs.filter(q => q.k === 'base'); for (const b of s.structs) b.spawn = -1e6; const x = s.w / 2, y = s.h / 2, proto = s.troops[0]; s.walls = []; s.troops = [];
    const put = (o, n, X, Y) => { for (let i = 0; i < n; i++) { const a = X + (i % 4) * 13, b = Y + (i >> 2) * 13; s.troops.push({ ...proto, id: s.next++, o, x: a, y: b, px: a, py: b, tx: a, ty: b }); } }; put(0, 8, x, y); if (foe) put(1, 6, x - 95, y - 5), s.troops.forEach(t => { if (t.o === 1) { t.x += 25; t.px = t.tx = t.x; } });
    s.players[1].inv.wall = s.players[0].inv.wall = 9; const w = (o, X) => Sim.placeWall(s, o, { x1: X, y1: y - 20, x2: X, y2: y + 20 }).id; return { s, near: w(1, x + 95), far: w(1, x + 320), own: w(0, x + 160), run(n, f) { for (let k = 0; k < n * 30; k++) { Sim.step(s, 1 / 30); s.ev.length = 0; f?.(); } } }; };
  const has = (s, id) => s.walls.some(w => w.id === id), a = scene(false); a.run(32); ok(!has(a.s, a.near) && has(a.s, a.far) && has(a.s, a.own), 'idle troops pull down the near rival wall, not the far one or their own');
  a.run(6); ok(home(a.s), 'and walk back afterwards');
  const b = scene(true); let early = false; b.run(3, () => { if (Sim.troopCount(b.s, 1)) early ||= b.s.walls.some(w => w.id === b.near && w.hp < Sim.RULES.wall.hp); }); ok(!early, 'rivals come first: no wall is touched while they are close');
  const c = scene(false); Sim.order(c.s, 0, c.s.troops.map(t => t.id), 300, 300); c.run(1); ok(c.s.troops.every(t => t.moving), 'an order overrides it'); }

// Every kind of crate does its job, and wars saved before crates existed still load.
for (const k of ['reinforce', 'strike', 'rush', 'turncoat']) {
  const s = Sim.create({ players: 3, seed: 5, human: false }); s.nextDrop = 1e9; s.walls = []; flat(s); const x = s.w / 2, y = s.h / 2; s.structs = s.structs.filter(b => b.k === 'base');
  s.drops.push({ id: s.next++, k, x, y, at: 0, capBy: -1, cap: 0 }); let i = 0; for (const t of s.troops) if (t.o === 0) { t.x = t.tx = x + (i % 4) * 12; t.y = t.ty = y + (i++ >> 2) * 12; }
  const was = [0, 1, 2].map(p => Sim.troopCount(s, p)), secs = Sim.RULES.supply.open + 0.3; let open = null; for (let n = 0; n < secs * 30; n++) { s.ev.length = 0; Sim.step(s, 1 / 30); open ||= s.ev.find(e => e.k === 'open'); }
  const got = Sim.troopCount(s, 0) - was[0]; ok(open && open.o === 0 && !s.drops.length && (k === 'reinforce' ? got >= 10 : k === 'turncoat' ? got >= open.n && open.n > 3 : k === 'rush' ? s.players[0].rush > s.t : s.players[0].inv.strike === 1), `crate: ${k}`);
  if (k === 'strike') { const b = s.structs.find(q => q.o === 1), before = Sim.troopCount(s, 1); ok(Sim.apply(s, 0, ['put', 'strike', b.x, b.y]) && !Sim.apply(s, 0, ['put', 'strike', b.x, b.y]), 'one airstrike can be used once'); for (let n = 0; n < 75; n++) Sim.step(s, 1 / 30); ok(Sim.troopCount(s, 1) < before - 2, 'the airstrike lands'); }
}
{ const s = JSON.parse(JSON.stringify(Sim.create({ players: 4, seed: 3 }))); for (const k of ['drops', 'bombs', 'nextDrop', 'crates']) delete s[k]; for (const p of s.players) { delete p.inv.strike; delete p.rush; } for (const t of s.troops) delete t.run;
  Sim.fit(s); let dropped = false; for (let n = 0; n < 1500; n++) { Sim.step(s, 1 / 30); dropped ||= s.drops.length > 0; s.ev.length = 0; } ok(dropped && s.troops.every(t => Number.isFinite(t.x + t.y)), 'a war saved before crates carries on'); }

// Forests hide people, bridges are dry, and old wars without either still load.
{ const s = Sim.create({ players: 2, seed: 7, human: false }), proto = s.troops[0]; flat(s); s.nextDrop = 1e9; s.walls = []; s.structs = []; s.troops = []; s.woods = [[600, 500, 60]];
  const put = (o, x, y) => { const t = { ...proto, id: s.next++, o, x, y, px: x, py: y, tx: x, ty: y, moving: false }; s.troops.push(t); return t; }, a = put(0, 600, 500), b = put(1, 600, 400); Sim.step(s, 1 / 30);
  ok(Sim.hidden(s, a, 1) && !Sim.hidden(s, a, 0) && !Sim.hidden(s, b, 0), 'a forest hides you from rivals only'); b.y = b.ty = 460; ok(!Sim.hidden(s, a, 1), 'until they are close');
  s.players[0].inv.barracks = 1; s.troops = []; ok(Sim.blockedAt(s, 0, 'barracks', 600, 500) && !Sim.blockedAt(s, 0, 'barracks', 600, 400), 'no building among the trees'); }
{ const cross = bridges => { const s = Sim.create({ players: 2, seed: 7, human: false }), proto = s.troops[0]; flat(s); s.nextDrop = 1e9; s.walls = []; s.structs = []; s.troops = []; s.river = [[700, -100], [700, 500], [700, 1400]]; s.bridges = bridges;
    for (let i = 0; i < 30; i++) { const x = 450 + (i % 6) * 13, y = 500 + (i / 6 | 0) * 13; s.troops.push({ ...proto, id: s.next++, o: 0, x, y, px: x, py: y, tx: x, ty: y }); }
    Sim.apply(s, 0, ['go', 950, 530, '*']); let secs = 0, wet = 0; while (s.troops.some(t => t.x < 760) && secs < 60) { Sim.step(s, 1 / 30); secs += 1 / 30; s.ev.length = 0; wet += s.troops.filter(t => Sim.inWater(s, t.x, t.y)).length / 30; } return { secs, wet: wet / 30 }; };
  const wade = cross([]), dry = cross([[700, 600, 1, 0]]), far = cross([[700, 1000, 1, 0]]); console.log(`     wading ${wade.secs.toFixed(1)} s, by bridge ${dry.secs.toFixed(1)} s with ${dry.wet.toFixed(1)} s each in the water`);
  ok(dry.secs < wade.secs + 1 && dry.wet < 0.5, 'troops take a nearby bridge'); ok(Math.abs(far.secs - wade.secs) < 0.5, 'and wade when it is too far'); }
{ const s = JSON.parse(JSON.stringify(Sim.create({ players: 4, seed: 3 }))); for (const k of ['woods', 'hills', 'bridges']) delete s[k]; for (const t of s.troops) { delete t.land; delete t.lurk; } Sim.fit(s); Sim.apply(s, 0, ['go', 900, 700, '*']); for (let n = 0; n < 900; n++) { Sim.step(s, 1 / 30); s.ev.length = 0; } ok(Number.isFinite(Sim.mark(s)) && s.troops.every(t => Number.isFinite(t.x + t.y)), 'a war saved before forests and hills carries on'); }

// Whoever mends (only ever in the campaign) gets broken walls back at dawn, unless a rival stands in the gap. Everyone else loses them for good.
{ const night = (mends, guard) => { const s = Sim.create({ players: 2, seed: 7, human: false }), proto = s.troops[0]; flat(s); s.nextDrop = 1e9; s.walls = []; s.structs = s.structs.filter(b => b.k === 'base'); for (const b of s.structs) b.spawn = -1e6; s.troops = []; s.mission = { id: 'x' }; s.players[1].mends = mends; s.players[1].inv.wall = 9; s.players[0].inv.strike = 1;
    const x = s.w / 2, y = s.h / 2, put = X => s.troops.push({ ...proto, id: s.next++, o: 0, x: X, y, px: X, py: y, tx: X, ty: y, moving: false }); Sim.placeWall(s, 1, { x1: x, y1: y - 20, x2: x, y2: y + 20 }); const far = Sim.placeWall(s, 1, { x1: x + 300, y1: y - 20, x2: x + 300, y2: y + 20 }); far.hp = 9;
    Sim.apply(s, 0, ['put', 'strike', x, y]); for (let n = 0; n < 90; n++) Sim.step(s, 1 / 30); const down = s.walls.length; s.t = 44.9; if (guard) put(x + 10); s.ev.length = 0; Sim.step(s, 0.2); Sim.step(s, 1 / 30); return { down, up: s.walls.length, hp: s.walls.find(w => w.id === far.id).hp, told: s.ev.some(e => e.k === 'mend'), rubble: s.players[1].rubble?.length || 0 }; };
  const a = night(true), b = night(true, true), c = night(false); ok(a.down === 1 && a.up === 2 && a.hp === 80 && a.told && !a.rubble, 'walls that mend are whole at dawn'); ok(b.up === 1 && b.rubble === 1, 'but not where a rival stands in the gap'); ok(c.up === 1 && c.hp === 9, 'and nobody else gets theirs back'); }

// Quick fingers open a crate in half the time. A hoard stays shut for its owner, never expires, and opens for a rival once the guards are gone.
{ const open = (o, how) => { const s = Sim.create({ players: 2, seed: 7, human: false }), proto = s.troops[0]; flat(s); s.nextDrop = 1e9; s.walls = []; for (const b of s.structs) b.spawn = -1e6; const x = s.w / 2, y = s.h / 2; s.troops = [{ ...proto, id: s.next++, o, x, y, px: x, py: y, tx: x, ty: y, moving: false }]; if (how === 'quick') s.players[o].quick = true;
    s.drops = [{ id: s.next++, k: 'strike', x, y, at: 0, capBy: -1, cap: 0, ...(how === 'own' ? { own: 1 } : {}) }]; for (let n = 1; n < 2400; n++) { Sim.step(s, 1 / 30); if (!s.drops.length) return n / 30; } return 0; };
  const slow = open(0), quick = open(0, 'quick'); ok(quick > 3 && Math.abs(slow / quick - 2) < 0.1, `quick fingers open a crate in ${quick.toFixed(1)} s, others in ${slow.toFixed(1)} s`); ok(open(1, 'own') === 0, 'a hoard stays shut for its owner, and stays'); ok(Math.abs(open(0, 'own') - slow) < 0.1, 'and opens for a rival'); }

// Perks: dealt once, on the first morning, the same for everyone, and only where they were asked for. Wagons only where there are any. What comes over the network is not trusted.
{ const at = (players, perks = true) => { const s = Sim.create({ players, seed: 7, human: false, perks }); s.t = 44.99; Sim.step(s, 1 / 30); return s; };
  let same = true, three = true, carts = 0; for (let seed = 1; seed <= 40; seed++) for (const n of [2, 4]) { const s = Sim.create({ players: n, seed, human: false, perks: true }); s.t = 44.99; Sim.step(s, 1 / 30); const all = s.players.map(p => p.perks); same &&= all.every(l => l.join() === all[0].join()); three &&= new Set(all[0]).size === Sim.RULES.perk.deal; if (all[0].includes('hauls')) { carts++; if (n < 4) three = false; } }
  ok(same && three && carts > 10, 'everyone is dealt the same three perks, with wagons only where there are any'); ok(at(4, false).players.every(p => !p.perks && !p.perk), 'and none in a war without them');
  const s = at(4), p = s.players[1], [a, b] = p.perks, m = Sim.mark(s); for (const bad of [-1, 3, 0.5, '0', '__proto__', null, undefined]) Sim.apply(s, 1, ['perk', bad]); ok(!p.perk && p.perks.length === 3, 'nonsense chooses nothing');
  Sim.apply(s, 1, ['perk', 0]); Sim.apply(s, 1, ['perk', 1]); ok(p.perk === a && p[a] === true && !p[b] && s.players[2].perks.length === 3, 'one perk each, and for good'); ok(Sim.mark(s) !== m, 'players who disagree about a perk notice');
  const c = Sim.fit(JSON.parse(JSON.stringify(s))); for (const q of [s, c]) for (let i = 0; i < 1500; i++) { Sim.step(q, 1 / 30); q.ev.length = 0; } ok(Sim.mark(c) === Sim.mark(s) && s.day === 2 && p.perks === null, 'a saved war keeps it, and the next morning deals none'); }

// The crown and the last stand.
{ const s = Sim.create({ players: 3, seed: 5, human: false }), proto = s.troops[0], C = Sim.RULES.crown, S = Sim.RULES.stand; s.nextDrop = 1e9; flat(s); for (const b of s.structs) b.spawn = -1e6;
  const base = o => s.structs.find(b => b.k === 'base' && b.o === o), add = (o, n, x, y) => { for (let i = 0; i < n; i++) { const X = x + (i % 8) * 13, Y = y + (i >> 3) * 13; s.troops.push({ ...proto, id: s.next++, o, x: X, y: Y, px: X, py: Y, tx: X, ty: Y, moving: false }); } }, seen = [], run = secs => { for (let n = 0; n < secs * 30; n++) { s.ev.length = 0; Sim.step(s, 1 / 30); seen.push(...s.ev.filter(e => /crown|stand|take/.test(e.k))); } };
  run(5); ok(s.crown === -1 && !s.players.some(p => p.stand), 'an even start has no crown and no last stand'); s.t = C.from; const b0 = base(0); add(0, 60, b0.x - 50, b0.y - 50); run(1.1);
  ok(s.crown === 0 && s.players[1].stand && s.players[2].stand && !s.players[0].stand, 'the strongest is crowned and the outnumbered make a last stand');
  const post = s.structs.find(b => b.k === 'barracks'); post.o = 0; s.troops = s.troops.filter(t => t.o !== 2 || Math.hypot(t.x - post.x, t.y - post.y) > 300); add(1, 5, post.x - 30, post.y + 30); const was = Sim.troopCount(s, 1); run(13);
  ok(post.o === 1 && Sim.troopCount(s, 1) === was + C.barracks, 'taking a building from the crown brings troops');
  const gate = () => s.walls.filter(w => w.o === 2).length, full = gate(); s.walls = s.walls.filter(w => w.o !== 2 || w.id % 2); const holed = gate(); Sim.mendGate(s, 2); ok(holed < full && gate() === full, 'its gate is mended whole'); 
  s.t = 3 * Sim.RULES.daySeconds + 5; s.day = 3; run(S.days * Sim.RULES.daySeconds); ok(!s.players[2].stand, 'a last stand runs out'); }

// A duel has a crown too, and whoever is behind in it trains faster, up to a limit. Neither goes for two left of three, two teams or the campaign.
{ const C = Sim.RULES.crown, most = Sim.RULES.behind.most, war = (extra, set, players = 2, teams = null) => { const s = Sim.create({ players, seed: 7, human: false, teams }), proto = s.troops[0]; flat(s); s.nextDrop = 1e9; s.t = C.from; for (const b of s.structs) b.spawn = 0; const b = s.structs.find(q => q.k === 'base' && q.o === 0);
    for (let i = 0; i < extra; i++) { const x = b.x + (i % 8) * 13 - 50, y = b.y + (i >> 3) * 13 - 50; s.troops.push({ ...proto, id: s.next++, o: 0, x, y, px: x, py: y, tx: x, ty: y, moving: false }); } set?.(s); for (let n = 0; n < 31; n++) Sim.step(s, 1 / 30); return s; }, spurs = s => s.players.map(p => p.spur).join();
  const even = war(0), near = war(2), far = war(30); ok(even.crown === -1 && spurs(even) === '1,1', 'an even duel has no crown and spurs nobody'); ok(near.crown === -1 && near.players[1].spur > 1 && near.players[1].spur < most, 'a little behind in a duel, you train a little faster');
  ok(far.crown === 0 && spurs(far) === `1,${most}`, 'the stronger of two is crowned, and the help has a limit'); { const s = far, b = s.structs.find(q => q.k === 'base' && q.o === 1), was = b.spawn; Sim.step(s, 1 / 30); ok(Math.abs((b.spawn - was) * 30 * Sim.RULES.base.spawnHours * Sim.HOUR - most) < 1e-6, `it trains ${most} times as fast`); }
  const none = s => s.crown === -1 && s.players.every(p => p.spur === 1); ok(none(war(30, s => { s.players[2].alive = false; }, 3)) && none(war(30, null, 4, [0, 0, 1, 1])) && none(war(30, s => { s.mission = { id: 'x' }; })), 'none of it with two left of three, two teams or in the campaign');
  const old = JSON.parse(JSON.stringify(far)); for (const p of old.players) delete p.spur; Sim.fit(old); ok(old.players.every(p => p.spur === 1), 'and an older save still loads'); }

// The hard computer builds under its castle, and leaves a few at an outpost while a third side could walk in. The campaign's rivals do neither.
{ const AI = require('../public/ai.js'), post = (players, level, seed, mind) => { const s = Sim.create({ players, seed, human: false, shape: 'plains', climate: 'meadow' }), b = s.structs.find(q => q.k === 'base' && q.o === 0), x = b.x + (b.x < s.w / 2 ? 230 : -230), y = b.y; flat(s); s.nextDrop = 1e9; for (const p of s.players) p.ai = p.id === 0; if (mind) { s.players[0].mind = mind; s.mission = { id: 'x' }; }
    s.structs = s.structs.filter(q => q.k === 'base'); s.structs.push({ id: s.next++, k: 'castle', o: 0, x, y, spawn: 0, capBy: -1, cap: 0 }); s.players[0].inv = { barracks: 1, castle: 0, wall: 0, strike: 0 }; for (let n = 0; n < 30 * 9; n++) { s.ev.length = 0; Sim.step(s, 1 / 30); AI.step(s, 1 / 30, level); }
    const k = s.structs.find(q => q.k === 'barracks' && q.o === 0); return { built: !!k, under: k && Math.hypot(k.x - x, k.y - y) < Sim.RULES.castle.aura, guards: s.troops.filter(t => t.o === 0 && Math.hypot(t.tx - x, t.ty - y) < 90).length }; }, all = (...a) => [1, 2, 3, 4, 5, 6, 7, 8].map(g => post(a[0], a[1], g, a[2]));
  const hard = all(3, 'hard'), duel = all(2, 'hard'), mason = all(3, 'hard', 'mason'), n = (r, f) => r.filter(f).length, few = AI.LEVELS.hard.keep;
  const often = level => { let k = 0; for (let g = 1; g <= 40; g++) k += !!post(3, level, g).under; return k; }, strict = often('hard'), loose = often('normal'); // now and then chance puts one elsewhere, so many wars
  ok(hard.every(r => r.built) && strict >= 32 && loose < strict * 0.8, `the hard computer builds under its castle (${strict} of 40, normal ${loose})`);
  ok(hard.every(r => r.guards >= few) && n(duel, r => r.guards >= few) < 8, `and guards its outposts (${n(hard, r => r.guards >= few)} of 8), but not in a duel (${n(duel, r => r.guards >= few)})`); ok(n(mason, r => r.under) < 8 && n(mason, r => r.guards >= few) < 8, 'the campaign keeps its own ways'); }

// It counts who is already on the way: a few raiders at an outpost do not empty the base, and a crate that more rivals are making for is left to them.
{ const AI = require('../public/ai.js'), scene = tally => { AI.MINDS.trial = { ...AI.LEVELS.hard, tally, guard: 0, keep: 0, temper: false }; const s = Sim.create({ players: 3, seed: 5, human: false, shape: 'plains', climate: 'meadow' }), proto = s.troops[0]; flat(s); s.nextDrop = 1e9; s.walls = []; s.troops = []; for (const p of s.players) { p.ai = p.id === 0; p.inv = { barracks: 0, castle: 0, wall: 0, strike: 0 }; } s.players[0].mind = 'trial'; const b = s.structs.find(q => q.k === 'base' && q.o === 0), dir = b.x < s.w / 2 ? 1 : -1;
    s.structs = [b]; b.spawn = -1e6; const put = (o, n, x, y) => { const ids = []; for (let i = 0; i < n; i++) { const X = x + (i % 6) * 13, Y = y + (i / 6 | 0) * 13; s.troops.push({ ...proto, id: s.next++, o, x: X, y: Y, px: X, py: Y, tx: X, ty: Y, moving: false }); ids.push(s.next - 1); } return ids; }; return { s, b, dir, put, go(secs) { for (let n = 0; n < 30 * secs; n++) { s.ev.length = 0; Sim.step(s, 1 / 30); AI.step(s, 1 / 30, 'hard'); } } }; };
  const sent = tally => { const { s, b, dir, put, go } = scene(tally), x = b.x + dir * 420; s.structs.push({ id: s.next++, k: 'barracks', o: 0, x, y: b.y, spawn: -1e6, capBy: -1, cap: 0 }); put(0, 40, b.x - 30, b.y - 40); put(1, 5, x + dir * 110, b.y); go(5); return s.troops.filter(t => t.o === 0 && t.moving && Math.hypot(t.tx - x, t.ty - b.y) < 40).length; };
  const a = sent(true), b = sent(false); ok(a >= 5 && a <= 12 && b > a * 1.5, `the hard computer sends ${a} against five raiders, not ${b}`);
  const crate = (tally, k = 'reinforce', n = 24) => { const { s, b, dir, put, go } = scene(tally), x = b.x + dir * 300; s.drops.push({ id: s.next++, k, x, y: b.y, at: 0, capBy: -1, cap: 0 }); put(0, k === 'siege' ? 30 : 12, b.x, b.y + 50); Sim.order(s, 1, put(1, n, x + dir * 260, b.y), x, b.y); go(2); return s.troops.some(t => t.o === 0 && t.moving && Math.hypot(t.tx - x, t.ty - b.y) < 40); };
  ok(!crate(true) && crate(false), 'and leaves a crate that a bigger crowd is making for');
  ok(!crate(true, 'siege', 40) && crate(false, 'siege', 40) && crate(true, 'siege', 8), 'it goes for a siege crate only with enough to take it'); delete AI.MINDS.trial; }

// Everyone is offered the same two things at dawn, the ones announced the day before. The dead get nothing, and choosing leaves the others' offers alone.
{ const dawn = s => { s.t = (s.day + 1) * Sim.RULES.daySeconds; s.ev.length = 0; Sim.step(s, 1 / 30); }, seen = {}; let same = true, told = true, own = true, dead = true, marked = true;
  for (let seed = 1; seed <= 40; seed++) { const s = Sim.create({ players: 4, seed, human: false }); s.nextDrop = 1e9; s.troops = []; s.players[3].alive = false; let next = null;
    for (let d = 0; d < 10; d++) { dawn(s); const [a, b, c, x] = s.players.map(p => p.offer), pair = a.join(); seen[pair] = (seen[pair] || 0) + 1;
      same &&= a.length === 2 && a[0] !== a[1] && b.join() === pair && c.join() === pair; told &&= !next || next === pair; dead &&= x === null; next = s.morrow.join();
      const m = Sim.mark(s), was = s.morrow; s.morrow = [...was].reverse(); marked &&= Sim.mark(s) !== m; s.morrow = was; Sim.choose(s, 0, 0); own &&= !s.players[0].offer && b.join() === pair && s.players[1].offer === b && s.morrow.join() === next; } }
  const n = Object.values(seen).reduce((a, b) => a + b), air = Object.entries(seen).reduce((t, [k, v]) => t + (/strike/.test(k) ? v : 0), 0) / n;
  ok(same, 'everyone alive is offered the same two things at dawn'); ok(told, 'and they are the two announced the day before'); ok(own && dead, 'each has their own copy, and the dead get none'); ok(marked, 'players who disagree about tomorrow notice'); ok(air > 0.17 && air < 0.33, `an airstrike is on offer ${Math.round(air * 100)}% of days`);
  const load = () => { const s = JSON.parse(JSON.stringify(Sim.create({ players: 4, seed: 3 }))); s.t = 50; s.day = 1; delete s.morrow; return Sim.fit(s); }, a = load(), b = load(); const blank = a.morrow === null; for (const s of [a, b]) { dawn(s); dawn(s); }
  ok(blank && a.players.every(p => p.offer.length === 2) && a.morrow.length === 2 && Sim.mark(a) === Sim.mark(b), 'a war saved before tomorrow was announced carries on');
  const c = JSON.parse(JSON.stringify(a)), next = a.morrow.join(); Sim.fit(c); dawn(c); ok(c.players[0].offer.join() === next, 'and a new save keeps what was announced'); }

// Before the endgame walls stand until somebody breaks them, wherever they are.
{ const D = Sim.RULES.daySeconds, W = Sim.RULES.wall, s = Sim.create({ players: 2, seed: 7, human: false }); flat(s); s.nextDrop = 1e9; s.troops = []; for (const b of s.structs) b.spawn = -1e6;
  Sim.addWall(s, 0, s.w / 2 - 20, s.h / 2, s.w / 2 + 20, s.h / 2); s.structs.find(q => q.k === 'base' && q.o === 1).o = 0; const was = s.walls.length; let broke = 0; // one in the open, some round a base of their own and some round a base that was taken
  for (let i = 0; i < 4; i++) { s.t = (s.day + 1) * D - 0.01; s.ev.length = 0; for (let k = 0; k < 6; k++) Sim.step(s, 1 / 30); broke += s.ev.filter(e => e.k === 'break').length; }
  ok(s.day === 4 && s.final === null && !broke && s.walls.length === was && s.walls.every(w => w.hp === W.hp), 'no wall wears before the endgame'); }
// The endgame: two sides left, faster takeovers, crumbling walls, a siege crate at every dawn, and giving up.
{ const F = Sim.RULES.final, D = Sim.RULES.daySeconds, proto = Sim.create({ players: 2, seed: 7 }).troops[0], stage = (players, day, teams) => { const s = Sim.create({ players, seed: 7, human: false, teams }); flat(s); s.nextDrop = 1e9; s.troops = []; s.day = day; s.t = day * D + 1; for (const b of s.structs) b.spawn = -1e6; return s; };
  const put = (s, o, n, x, y) => { for (let i = 0; i < n; i++) { const X = x + (i % 5) * 12, Y = y + (i / 5 | 0) * 12; s.troops.push({ ...proto, id: s.next++, o, x: X, y: Y, px: X, py: Y, tx: X, ty: Y, moving: false }); } }, run = (s, secs, each) => { const all = []; for (let i = 0; i < secs * 30 && s.over === null; i++) { s.ev.length = 0; Sim.step(s, 1 / 30); all.push(...s.ev); if (each?.()) break; } return all; };
  const early = stage(2, F.from - 1), three = stage(3, F.late - 1), two = stage(2, F.from), mission = stage(2, F.from + 3), sides = stage(4, F.from, [0, 0, 1, 1]); mission.mission = { id: 'x' }; for (const s of [early, three, mission, sides]) run(s, 2); const told = run(two, 2).filter(e => e.k === 'final').length;
  ok(early.final === null && three.final === null && mission.final === null, 'no endgame too early, with three sides left before their time, or in the campaign'); ok(two.final !== null && told === 1 && sides.final !== null, 'it begins once with two sides left, teams included');
  { const long = [3, 5, 8].map(n => { const s = stage(n, F.late), told = run(s, 2).filter(e => e.k === 'final').length; return told === 1 && s.final !== null && s.players.every(p => p.alive); }); ok(long.every(Boolean), 'a stand-off between more sides gets its endgame in time');
    let near = 0, all = 0; for (let seed = 1; seed <= 30; seed++) { const s = Sim.create({ players: 3 + seed % 2, seed, human: false }); s.final = s.t; s.siegeAt = s.t + F.first; run(s, F.first - F.fall + 2.5); const d = s.drops.find(d => d.k === 'siege'); if (!d) continue; const far = s.structs.filter(b => b.k === 'base').map(b => Sim.quickest(s, b.x, b.y, d.x, d.y).cost / Sim.RULES.troop.speed); all++; near += Math.max(...far) < 1e6 && Math.max(...far) - Math.min(...far) < 10; } ok(all === 30 && near >= 25, `its siege crate is about as far from all of them (within 10 s in ${near} of ${all} countries)`);
    const s = stage(4, F.late); run(s, 1.1); ok(Sim.apply(s, 2, ['yield']) === true && s.over === null && s.final !== null && s.players.filter(p => p.alive).length === 3, 'someone may give up in it, and the others fight on'); Sim.apply(s, 0, ['yield']); ok(s.players[2].place === 4 && s.players[0].place === 3 && !s.players[1].place, 'whoever falls first comes last'); }
  const take = (final, siege) => { const s = stage(2, 1), b = s.structs.find(q => q.k === 'base' && q.o === 1); if (final) { s.final = s.t; s.siegeAt = 1e9; } if (siege) s.players[0].siege = 1e9; s.walls = []; b.spawn = 0; put(s, 0, 40, b.x - 30, b.y - 40); let secs = 0, born = 0; for (const e of run(s, 30, () => { secs += 1 / 30; return b.o === 0; })) born += e.k === 'spawn' && e.id === b.id; return { secs, born }; }, slow = take(false), fast = take(true), power = take(true, true);
  ok(Math.abs(slow.secs / fast.secs - F.capture) < 0.1 && !slow.born && !fast.born, `a base falls in ${fast.secs.toFixed(1)} s instead of ${slow.secs.toFixed(1)}, and trains nobody meanwhile, in the endgame or before`); ok(Math.abs(power.secs - fast.secs) < 0.1, 'and no faster to siege power, or nobody could come home in time');
  { const s = stage(3, 1), b = s.structs.find(q => q.k === 'base' && q.o === 1); s.walls = []; put(s, 2, 40, b.x - 30, b.y - 40); run(s, 30, () => !s.players[1].alive); const q = stage(3, F.late); run(q, 1.1); Sim.apply(q, 0, ['yield']);
    ok(!s.players[1].alive && s.players[1].by === 2 && s.players[0].by === -1 && !q.players[0].alive && q.players[0].by === -1, 'whoever loses their last base knows who took it, and nobody did when they gave up'); }
  { const s = stage(2, F.from); run(s, 1.1); const inv = s.players[0].inv.wall, was = s.walls.length, dawn = () => { s.t = (s.day + 1) * D - 0.01; return run(s, 0.1); }; dawn(); const half = s.walls.length === was && s.walls.every(w => w.hp === Sim.RULES.wall.hp - F.wear), fell = dawn().filter(e => e.k === 'break').length; ok(half && fell === was && !s.walls.length && s.players[0].inv.wall === inv, 'walls crumble in two dawns, and nobody is given more'); }
  let fair = 0, n = 0, dry = true; for (let seed = 1; seed <= 40; seed++) { const s = Sim.create({ players: 2 + seed % 3, seed, human: false }); for (const p of s.players) if (p.id > 1) { p.alive = false; s.structs = s.structs.filter(b => b.o !== p.id); } s.day = F.from; s.t = s.day * D + 1; run(s, F.first - F.fall + 2.5); const d = s.drops.find(d => d.k === 'siege'); if (!d) { dry = false; continue; }
    const [a, b] = [0, 1].map(o => Math.min(...s.structs.filter(b => b.k === 'base' && b.o === o).map(b => Sim.quickest(s, b.x, b.y, d.x, d.y).cost))); n++; fair += Math.abs(a - b) / Math.max(a, b) < 0.15; dry &&= !Sim.deep(s, d.x, d.y) && b < 1e8 && a < 1e8; }
  ok(dry && fair >= n * 0.9, `a siege crate lands where both sides can reach it, about equally far in ${fair} of ${n} countries`);
  { const s = stage(2, F.from), told = run(s, 6).filter(e => e.k === 'drop'), d = s.drops[0]; ok(told.length === 1 && told[0].kind === 'siege' && d.at - s.t > F.fall - 3, 'it is announced well ahead'); put(s, 0, 5, d.x - 20, d.y - 10); s.t = d.at; const was = Sim.troopCount(s, 0), t0 = s.t, open = run(s, 30, () => !s.drops.length).find(e => e.k === 'open');
    ok(open?.o === 0 && Math.abs(s.t - t0 - F.open) < 0.2 && Sim.troopCount(s, 0) === was + F.troops && Sim.sieging(s, 0) && !Sim.sieging(s, 1), 'holding it brings troops and siege power');
    const at = []; s.troops = []; const rest = run(s, 3 * D, () => { for (const q of s.drops) if (!at.includes(q.at)) at.push(q.at); s.drops = s.drops.filter(q => s.t < q.at + 5); }); ok(at.length === 3 && at.every(t => t % D === 0), 'then one lands every dawn'); ok(rest.filter(e => e.k === 'spent').length === 1 && !Sim.sieging(s, 0), 'siege power runs out, and says so'); }
  { const hits = siege => { const s = stage(2, 1); s.walls = []; const w = Sim.addWall(s, 1, 700, 480, 700, 520); if (siege) s.players[0].siege = 1e9; put(s, 0, 1, 680, 500); Sim.order(s, 0, [s.troops[0].id], 760, 500); s.walls.push(...[440, 400, 520, 560].map(y => ({ ...w, id: s.next++, y1: y, y2: y + 40 }))); let secs = 0; run(s, 90, () => { secs += 1 / 30; return s.walls.length < 5; }); return secs; }, a = hits(false), b = hits(true); ok(a / b > 3 && a / b < 5, `siege power breaks a wall in ${b.toFixed(0)} s instead of ${a.toFixed(0)}`); }
  { const s = stage(2, F.from); ok(!Sim.apply(s, 0, ['yield']) && s.players[0].alive, 'nobody can concede before the endgame'); run(s, 1.1); s.ev.length = 0; ok(Sim.apply(s, 0, ['yield']) === true && s.over === 1 && s.ev.some(e => e.k === 'out' && e.gave && e.who === 0) && !Sim.apply(s, 1, ['yield']), 'conceding ends the war, once');
    const q = stage(4, F.from, [0, 0, 1, 1]); run(q, 1.1); put(q, 0, 5, 300, 300); Sim.apply(q, 0, ['yield']); ok(q.over === null && !q.players[0].alive && q.players[1].alive && !Sim.troopCount(q, 0) && !q.structs.some(b => b.o === 0), 'in a team the others fight on'); run(q, 5); Sim.apply(q, 1, ['yield']); ok(q.over !== null && Sim.ally(q, q.over, 2), 'until the last of them gives up'); }
  { const s = JSON.parse(JSON.stringify(stage(2, F.from + 4))); delete s.final; delete s.siegeAt; Sim.fit(s); const blank = s.final === null, a = Sim.mark(s); s.final = 1; ok(blank && Sim.mark(s) !== a, 'a war saved before the endgame existed still loads, and disagreeing about it is noticed'); s.final = null; run(s, 2); ok(s.final !== null, 'and gets its endgame'); } }

// Tanks: worth a crowd with company, lost without it. Troops look after them, and they look after troops.
{ const R = Sim.RULES.tank, stage = (seed = 7) => { const s = Sim.create({ players: 2, seed, human: false }); flat(s); Object.assign(s, { nextDrop: 1e9, walls: [], structs: [], troops: [] }); return s; };
  const put = (s, o, n, x, y, to) => { const ids = []; for (let i = 0; i < n; i++) { const a = i * 2.39996, r = Math.sqrt(i * 58); ids.push(Sim.addTroop(s, o, x + Math.cos(a) * r, y + Math.sin(a) * r).id); } if (to) Sim.order(s, o, ids, ...to); return ids; };
  const run = (s, secs, f) => { for (let i = 0; i < secs * 30; i++) { Sim.step(s, 1 / 30); if (f?.() === true) break; s.ev.length = 0; } };
  const wins = (tanks, mine, theirs) => { let won = 0; const n = Math.min(N, 80); for (let g = 0; g < n; g++) { const s = stage(g * 7 + 1); for (let i = 0; i < tanks; i++) Sim.addTank(s, 0, C[0] - 30, C[1] + i * 34); put(s, 0, mine, C[0] + 15, C[1]); put(s, 1, theirs, C[0] + 260, C[1], C); run(s, 80, () => !Sim.troopCount(s, 0) || !Sim.troopCount(s, 1)); won += Sim.troopCount(s, 0) > 0 && !Sim.troopCount(s, 1); } return Math.round(won / n * 100); };
  const few = wins(1, 0, 8), many = wins(1, 0, 22), with10 = wins(1, 10, 16), just10 = wins(0, 10, 16); ok(few > 70, `a tank alone holds off 8 (${few}%)`); ok(many < 15, `and is overwhelmed by 22 (${many}%)`); ok(with10 > just10 + 40, `10 troops against 16 win ${just10}%, and with a tank ${with10}%`);
  { const hurt = end => { let n = 0; for (let g = 0; g < 30; g++) { const s = stage(g + 1), t = Sim.addTank(s, 0, 600, 500); if (end) s.final = 0; s.nextDrop = 1e9; put(s, 1, 12, 610, 500); run(s, 3); n += R.hp - t.hp; } return n; }, a = hurt(false), b = hurt(true); ok(Math.abs(a - b) < a * 0.1, `a tank is as strong in the endgame (${a}, then ${b})`); }
  { let last = [0, 0, 0]; for (let g = 0; g < 40; g++) { const s = stage(g + 1); Sim.addTank(s, 0, 600, 500); Sim.addTank(s, 1, 700, 500); run(s, 60, () => s.troops.length < 2); last[s.troops.length ? s.troops[0].o : 2]++; } ok(last[0] === last[1], `two tanks alike are a match for each other, whoever has the first seat (${last.join(', ')})`); }
  { const s = Sim.create({ players: 2, seed: 9, human: false }), mine = s.structs.find(b => b.k === 'base' && b.o === 0), his = s.structs.find(b => b.k === 'base' && b.o === 1), go = b => Sim.apply(s, 0, ['put', 'tank', b.x, b.y]); s.players[0].inv.tank = 1;
    ok(!go({ x: mine.x + 200, y: mine.y }) && !go(his) && s.players[0].inv.tank === 1, 'a tank leaves only from a base of your own'); const t = go(mine) && s.troops.find(t => t.hp); ok(t && t.o === 0 && !go(mine), 'and only as many as you have'); run(s, 6); ok(Math.hypot(t.x - mine.x, t.y - mine.y) > 40, 'it rolls out by itself');
    const x = t.x, y = t.y; Sim.apply(s, 0, ['go', mine.x, mine.y + 100, Sim.pack(new Set([t.id]))]); run(s, 2); const d = Math.hypot(t.x - x, t.y - y); ok(d > 20 && d < 60, `and takes orders like a troop, slowly (${d.toFixed(0)} in two seconds)`); }
  { let there = 0, other = 0; for (let g = 0; g < 20; g++) { const s = stage(g + 1), t = Sim.addTank(s, 0, 800, 500); put(s, 0, 1, 600, 500); const ids = put(s, 0, 8, 700, 500); put(s, 1, 4, 822, 500); put(s, 1, 4, 578, 500); run(s, 1); for (const q of s.troops) if (ids.includes(q.id)) q.x > 715 ? there++ : q.x < 685 && other++; } ok(there > other * 2 && there > 60, `idle troops go to the aid of a tank first (${there} there, ${other} elsewhere)`); }
  { const s = stage(), t = Sim.addTank(s, 0, 600, 500); t.load = 0; put(s, 1, 1, 660, 500); put(s, 0, 1, 600, 610); put(s, 1, 1, 612, 610); let at = null; run(s, 3, () => { at = s.ev.find(e => e.k === 'fire'); return !!at; }); ok(at && at.v > 580, 'a tank fires first at whoever is fighting your troops, not at the nearest'); }
  { const s = stage(), t = Sim.addTank(s, 0, 600, 500), a = Sim.mark(s); t.hp--; ok(Sim.mark(s) !== a, 'players who disagree about a tank notice'); s.players[1].inv.strike = 1; const hp = t.hp; Sim.apply(s, 1, ['put', 'strike', 600, 500]); run(s, 4); ok(hp - t.hp === R.strike, 'an airstrike is half of a tank'); }
  { const s = stage(); s.structs = Sim.create({ players: 2, seed: 7, human: false }).structs; const t = Sim.addTank(s, 1, 700, 500); put(s, 1, 9, 760, 500); put(s, 0, 9, 700, 800); s.drops = [{ id: s.next++, k: 'turncoat', x: 700, y: 800, at: 0, capBy: -1, cap: 0 }]; let got = null; run(s, 12, () => { got ||= s.ev.find(e => e.k === 'open'); return !!got; }); ok(got?.n > 0 && t.o === 1, 'a tank never changes sides'); }
  { const s = JSON.parse(JSON.stringify(Sim.create({ players: 3, seed: 3, human: false }))); for (const p of s.players) delete p.inv.tank; Sim.fit(s); run(s, 3); ok(s.players.every(p => p.inv.tank === 0), 'a war saved before there were tanks still loads'); }
  { let n = 0; for (let g = 0; g < 20; g++) { const s = Sim.create({ players: 3, seed: g + 1 }); s.final = 0; for (let d = 0; d < 6; d++) { s.troops = s.troops.slice(0, 3); s.drops = []; s.t = (s.day + 1) * 45 - 0.01; Sim.step(s, 1 / 30); Sim.step(s, 1 / 30); n += !!s.morrow?.includes('tank'); for (const p of s.players) if (p.offer) Sim.choose(s, p.id, 0); } } ok(n > 10, `and they are still dealt in the endgame (${n} of 120 mornings)`); }
  { const days = o => { let n = 0, all = 0; for (let g = 0; g < 40; g++) { const s = Sim.create({ players: 3, seed: g + 1 }); Object.assign(s, o); for (let d = 0; d < 6; d++) { s.troops = s.troops.slice(0, 3); s.t = (s.day + 1) * 45 - 0.01; Sim.step(s, 1 / 30); Sim.step(s, 1 / 30); all++; n += !!s.players[0].offer?.includes('tank'); for (const p of s.players) if (p.offer) Sim.choose(s, p.id, 0); } } return n / all; }; const war = days({}), tale = days({ scripted: true }); ok(war > 0.15 && war < 0.33 && !tale, `a tank is on offer ${Math.round(war * 100)}% of days, and never in a story`); } }
