'use strict';
// Where to look, for somebody who watches a war: a screen that joined a room to watch, or a player who is out.
// To be there before something happens it looks ahead. The scout is a copy of the war that runs a few seconds in front, a bit in every
// frame, with nobody giving new orders: troops on the march arrive, dials fill and bombs land as they will unless somebody steps in.
// From what the scout met, what just happened and who is marching where come scenes, places worth a look, and the camera goes to the best.
// It only reads the war. What it notices for the commentators (booth.js) goes in `beats`.
(root => {
const Sim = typeof module !== 'undefined' ? require('./sim.js') : root.Sim, AI = typeof module !== 'undefined' ? require('./ai.js') : root.AI, { RULES, ally } = Sim;
const AHEAD = 10, REST = 1.2, STEP = 1 / 30, CELL = 110, THINK = 0.25; // seconds the scout looks ahead, its rest between two trips, a step of the war, the squares events are counted in, and between two decisions
const LEAST = 3.5, GRAB = 1.2, BORED = 11; // how long a shot is held at least, unless something great is about to happen elsewhere, and when it begins to bore
const hyp = (x, y) => Math.sqrt(x * x + y * y), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), smooth = k => k * k * (3 - 2 * k);

// ---- the scout ------------------------------------------------------------------
const LAND = new Set(['river', 'woods', 'hills', 'bridges', 'coast', 'lakes']); // never changes, so the copy shares it, and with it all that sim.js has worked out about it
function copy(to, s) { for (const k in s) to[k] = LAND.has(k) ? s[k] : k === 'ev' ? [] : JSON.parse(JSON.stringify(s[k])); return to; }
const KEEP = new Set(['duel', 'die', 'break', 'take', 'out', 'over', 'boom', 'open', 'haul', 'turn', 'fire', 'wreck']);
function scout(D, s, o) {
  if (s.over !== null) { D.ahead = []; return; }
  if (!D.trip) { if (o.now - D.back < REST) return; D.copy = copy(D.copy || {}, s); D.trip = []; D.left = AHEAD / STEP; }
  const c = D.copy, until = performance.now() + (o.ms ?? 3); let n = o.steps ?? 40;
  while (D.left > 0 && c.over === null && n-- > 0 && performance.now() < until) {
    Sim.step(c, STEP); AI.step(c, STEP, o.level || 'normal'); D.left--; for (const p of c.players) if (p.offer) Sim.choose(c, p.id, 0);
    for (const e of c.ev) if (KEEP.has(e.k)) D.trip.push({ ...e, at: c.t }); c.ev.length = 0;
  }
  if (D.left <= 0 || c.over !== null) { D.ahead = D.trip; D.trip = null; D.back = o.now; }
}

// ---- who may not be shown ----------------------------------------------------------
// Troops in a forest that no rival can see. On a screen in the room they stay hidden, or a glance at it would give an ambush away.
function lurkers(s) {
  const out = new Set(); for (const t of s.troops) { if (t.land !== Sim.WOOD) continue; const R = RULES.wood.spot;
    if (!s.troops.some(u => { const x = u.x - t.x, y = u.y - t.y; return x < R && x > -R && y < R && y > -R && x * x + y * y < R * R && !ally(s, u.o, t.o); }) && !s.structs.some(b => b.o >= 0 && !ally(s, b.o, t.o) && hyp(b.x - t.x, b.y - t.y) < RULES[b.k].attackRadius + 40)) out.add(t.id); }
  return out;
}

// ---- scenes ----------------------------------------------------------------------
// What an event is worth. Small ones add up slowly, so that a great melee does not outshine the fall of a player; big ones count in full.
const SMALL = { duel: 0.6, die: 1.2, hit: 0.1, break: 1.5, turn: 1.5, build: 0.4, fire: 1.5, dent: 0.4 };
const big = e => e.k === 'out' ? 150 : e.k === 'over' ? 170 : e.k === 'boom' ? 28 : e.k === 'wreck' ? 24 : e.k === 'tank' ? 10 : e.k === 'aim' ? 14 : e.k === 'haul' ? 9 : e.k === 'drop' ? e.kind === 'siege' ? 14 : 4 : e.k === 'open' ? { siege: 34, wagon: 18 }[e.kind] || 11 : e.k === 'take' ? e.b === 'base' ? 55 : e.was < 0 ? 5 : 15 : e.k === 'stand' ? 14 : 0;
const sides = e => e.k === 'duel' ? [e.a[0], e.b[0]] : e.k === 'out' ? [e.by, e.who] : e.k === 'take' ? [e.o, e.was] : e.k === 'wreck' ? [e.o, e.by] : e.k === 'fire' ? [e.o, e.foe] : [e.o, e.from ?? -1];
const homes = (s, o) => s.structs.reduce((n, b) => n + (b.k === 'base' && b.o === o), 0);
function scenes(D, s, lurk) {
  const cells = new Map(), put = (x, y, small, large, who, r = 0) => { if (!Number.isFinite(x)) return; const k = Math.floor(x / CELL) * 1000 + Math.floor(y / CELL); let c = cells.get(k); if (!c) cells.set(k, c = { i: Math.floor(x / CELL), j: Math.floor(y / CELL), small: 0, large: 0, w: 0, x: 0, y: 0, r: 0, who: new Map() });
    const w = small + large; c.small += small; c.large += large; c.w += w; c.x += x * w; c.y += y * w; c.r = Math.max(c.r, r); for (const o of who) if (o >= 0) c.who.set(o, (c.who.get(o) || 0) + w); };
  const add = (e, k) => put(e.x, e.y, (SMALL[e.k] || 0) * k, big(e) * k, sides(e));
  for (const e of D.past) add(e, Math.exp(-(s.t - e.at) / (big(e) > 25 ? 2.4 : 1.4)));
  for (const e of D.ahead) { const h = e.at - s.t; if (h < 0) continue; if (h > 1 && e.k === 'duel' && (lurk.has(e.a[3]) || lurk.has(e.b[3]))) continue; add(e, h < 4 ? 1 : 1 - (h - 4) / (AHEAD - 4) * 0.6); }
  for (const b of s.structs) if (b.capBy >= 0) put(b.x, b.y, 0, b.k === 'base' && b.o >= 0 ? (18 + 30 * b.cap) * (homes(s, b.o) === 1 ? 1.8 : 1) : (b.o < 0 ? 2 : 6) * b.cap, [b.capBy, b.o], RULES[b.k].attackRadius);
  for (const d of s.drops) if (s.t >= d.at - 3) put(d.x, d.y, d.mixed ? 8 : 1, (d.capBy >= 0 ? 6 * d.cap : 2) * (d.k === 'siege' ? 3 : 1), [d.capBy], 70);
  for (const m of marches(s, lurk)) { const k = 1 / (1 + m.eta / 7); put(m.x, m.y, m.n * 1.1 * k, 0, [m.a, m.b], Math.min(330, m.far * 0.6 + 60)); }
  // From the best square outwards: what lies around it belongs to the same scene
  const score = c => 8 * Math.sqrt(c.small) + c.large, all = [...cells.values()].sort((a, b) => score(b) - score(a)), used = new Set(), out = [];
  for (const c of all) { if (used.has(c) || out.length >= 8) continue; const S = { small: 0, large: 0, w: 0, x: 0, y: 0, r: 0, who: new Map() }, near = all.filter(q => !used.has(q) && Math.abs(q.i - c.i) < 3 && Math.abs(q.j - c.j) < 3 && (q === c || score(q) > score(c) * 0.06));
    for (const q of near) { used.add(q); S.small += q.small; S.large += q.large; S.w += q.w; S.x += q.x; S.y += q.y; S.r = Math.max(S.r, q.r); for (const [o, n] of q.who) S.who.set(o, (S.who.get(o) || 0) + n); }
    if (!S.w) continue; const x = S.x / S.w, y = S.y / S.w, spread = Math.sqrt(near.reduce((n, q) => n + q.w * ((q.x / (q.w || 1) - x) ** 2 + (q.y / (q.w || 1) - y) ** 2), 0) / S.w);
    const who = [...S.who].sort((a, b) => b[1] - a[1]).map(([o]) => o), people = who.slice(0, 2).filter(o => !s.players[o].ai).length; // what people do is more fun to see than what computers do
    out.push({ x, y, r: Math.max(S.r, spread * 1.8 + 120), who, score: score(S) * (people > 1 ? 1.35 : people ? 1.15 : 1), large: S.large }); }
  return out.sort((a, b) => b.score - a.score);
}
// Armies on their way to somebody else's ground: who, how many, to whom, and in how many seconds
function marches(s, lurk) {
  const bands = new Map(); for (const t of s.troops) { if (!t.moving || lurk.has(t.id)) continue; const k = t.o * 1e6 + Math.floor(t.tx / 170) * 1000 + Math.floor(t.ty / 170); let b = bands.get(k); if (!b) bands.set(k, b = { a: t.o, n: 0, x: 0, y: 0, tx: 0, ty: 0 }); b.n++; b.x += t.x; b.y += t.y; b.tx += t.tx; b.ty += t.ty; }
  const out = []; for (const m of bands.values()) { if (m.n < 8) continue; for (const k of ['x', 'y', 'tx', 'ty']) m[k] /= m.n; const far = hyp(m.tx - m.x, m.ty - m.y), eta = far / RULES.troop.speed; if (eta > 16) continue;
    let near = null, d = 190; for (const b of s.structs) { const q = hyp(b.x - m.tx, b.y - m.ty) - (b.k === 'base' ? 60 : 0); if (b.o >= 0 && !ally(s, b.o, m.a) && q < d) { d = q; near = b; } } if (!near) continue;
    out.push({ ...m, b: near.o, at: near, far, eta, x: m.x + (near.x - m.x) * 0.55, y: m.y + (near.y - m.y) * 0.55 }); }
  return out.sort((a, b) => b.n - a.n);
}

// ---- the camera --------------------------------------------------------------------
// o: { W, H, top, foot: pixels that the page covers above and below, now: seconds, level, calm, secret, ms: how long it may think in a frame }
const room = o => ({ w: o.W, h: Math.max(120, o.H - (o.top || 0) - (o.foot || 0)) });
const whole = (s, o) => { const { w, h } = room(o); return Math.min(w / (s.w + 60), h / (s.h + 60)); };
// Never closer than this, so that there is always some country round a fight, nor further than the whole map
function frame(s, o, x, y, r) { const { w, h } = room(o), lo = whole(s, o), near = Math.max(lo, Math.min(1.6, Math.min(w, h) / 480)), z = clamp(Math.min(w, h * 1.4) / (2.3 * r + 160), lo, near), mx = w / 2 / z, my = h / 2 / z;
  x = mx * 2 >= s.w + 60 ? s.w / 2 : clamp(x, mx - 30, s.w + 30 - mx); y = my * 2 >= s.h + 60 ? s.h / 2 : clamp(y, my - 30, s.h + 30 - my); return { x, y, z }; }
const lens = (o, q) => ({ x: q.x, y: q.y + ((o.foot || 0) - (o.top || 0)) / 2 / q.z, z: q.z }); // the middle of what can be seen is not the middle of the screen
const calmShot = (D, s, o) => { // nothing much happens: the whole map, and in between a look at somebody's army
  D.turn = (D.turn || 0) + 1; const alive = s.players.filter(p => p.alive); if (D.turn % 2 || !alive.length) return { kind: 'all', x: s.w / 2, y: s.h / 2, r: Math.max(s.w, s.h), score: 0, who: [] };
  const p = alive[(D.turn / 2) % alive.length], b = s.structs.find(b => b.k === 'base' && b.o === p.id); return b ? { kind: 'home', x: b.x, y: b.y, r: 260, score: 0, who: [p.id] } : { kind: 'all', x: s.w / 2, y: s.h / 2, r: Math.max(s.w, s.h), score: 0, who: [] }; };
function cut(D, S, o, cam) { const same = D.shot && hyp(S.x - D.shot.x, S.y - D.shot.y) < 60; D.shot = { ...S, since: o.now, seen: same ? D.shot.seen : o.now }; if (!same) { D.cuts++; D.fly = { from: { ...cam }, at: 0 }; } }
function decide(D, s, o, cam) {
  const all = scenes(D, s, D.lurk), S = D.shot, held = S ? o.now - S.since : 99, best = all[0]; D.scenes = all;
  if (D.wide > o.now) { if (S?.kind !== 'all') cut(D, { kind: 'all', x: s.w / 2, y: s.h / 2, r: Math.max(s.w, s.h), score: 0, who: [] }, o, cam); return; }
  const now = S && S.kind === 'act' && all.filter(q => hyp(q.x - S.x, q.y - S.y) < Math.max(190, S.r)).sort((a, b) => b.score - a.score)[0];
  if (now) Object.assign(S, { tx: now.x, ty: now.y, tr: now.r, who: now.who, score: now.score, large: now.large }); else if (S?.kind === 'act') S.score *= 0.6;
  const worth = S ? S.score * (held > BORED ? Math.max(0.45, 1 - (held - BORED) / 18) : 1) : 0;
  if (best && best !== now && best.score > 16 && (!S || S.kind !== 'act' && held > GRAB || held > LEAST && best.score > worth * 1.25 + 4 || held > GRAB && best.large > 60 && best.score > worth * 1.6 + 10)) return cut(D, { kind: 'act', ...best }, o, cam);
  if (!S || held > (S.kind === 'act' ? 2 : 9) && worth < 9 && !(best?.score > 16)) cut(D, calmShot(D, s, o), o, cam);
}
// One frame. Moves the camera `cam`, unless `hold`: somebody has moved the map themselves.
function direct(D, s, cam, o) {
  if (D.s !== s) Object.assign(D, make(), { s, wide: o.now + (s.t < 5 ? 4.5 : 0) }); // another war, or another copy of it
  for (const e of s.ev) if (e.x !== undefined && (SMALL[e.k] || big(e))) D.past.push({ ...e, at: s.t }); if (D.past.length) D.past = D.past.filter(e => s.t - e.at < 7).slice(-900);
  scout(D, s, o); listen(D, s, o);
  if (o.now >= D.next) { D.next = o.now + THINK; D.lurk = o.secret ? lurkers(s) : NONE; decide(D, s, o, cam); notice(D, s, o); }
  const S = D.shot; if (!S || o.hold) { D.held = true; return; } if (D.held) { D.held = false; D.fly = { from: { ...cam }, at: 0 }; }
  if (S.tx !== undefined) { const k = o.calm ? 0 : 1 - Math.exp(-o.dt * 1.1); S.x += (S.tx - S.x) * k; S.y += (S.ty - S.y) * k; S.r += (S.tr - S.r) * k * 0.6;
    if (o.calm && hyp(S.tx - S.x, S.ty - S.y) * cam.z > Math.min(o.W, o.H) * 0.3) { S.x = S.tx; S.y = S.ty; S.r = S.tr; } }
  const push = o.calm || S.kind === 'all' ? 1 : 1 + 0.1 * Math.min(1, (o.now - S.since) / 9), q = lens(o, frame(s, o, S.x, S.y, S.r / push)); // and slowly closer
  if (o.calm || !cam.z) return void Object.assign(cam, q);
  const F = D.fly; if (!F) { const k = 1 - Math.exp(-o.dt * 2.5); for (const c of ['x', 'y', 'z']) cam[c] += (q[c] - cam[c]) * k; return; }
  const far = hyp(q.x - F.from.x, q.y - F.from.y) * Math.min(q.z, F.from.z) / Math.min(o.W, o.H); F.at = Math.min(1, F.at + o.dt / clamp(0.8 + far * 0.45, 0.8, 1.7)); const k = smooth(F.at); // a long way is flown higher, so that one sees where one is going
  cam.x = F.from.x + (q.x - F.from.x) * k; cam.y = F.from.y + (q.y - F.from.y) * k; cam.z = Math.max(whole(s, o) * 0.9, Math.exp(Math.log(F.from.z) * (1 - k) + Math.log(q.z) * k) * (1 - Math.min(0.5, far * 0.16) * 4 * k * (1 - k))); if (F.at === 1) D.fly = null;
}

// ---- for the commentators ------------------------------------------------------------
// A beat: { k: what happens, a: who does it, b: to whom, n: how many, p: how much it matters, from 0 to 10 }
const NONE = new Set(), beat = (D, k, p, more) => { if (D.beats.length < 40) D.beats.push({ k, p, ...more }); };
const inSight = (D, o, x, y) => D.view && Math.abs(x - D.view.x) * D.view.z < o.W / 2 && Math.abs(y - D.view.y) * D.view.z < o.H / 2;
const once = (D, key, every, now) => { if (now - (D.said.get(key) ?? -1e9) < every) return false; D.said.set(key, now); return true; };
function listen(D, s, o) {
  const dead = s.ev.reduce((n, e) => n + (e.k === 'die'), 0);
  for (const e of s.ev) {
    if (e.k === 'out') { beat(D, e.gave ? 'gave' : 'out', 10, { a: e.by, b: e.who }); const left = s.players.filter(p => p.alive); if (s.over === null && new Set(left.map(p => p.team)).size === 2 && !s.teams) beat(D, 'two', 7, { a: left[0].id, b: left[1].id }); }
    else if (e.k === 'over') beat(D, 'win', 10, { a: e.who });
    else if (e.k === 'take' && e.b === 'base' && e.was >= 0) { if (s.players[e.was].alive) beat(D, 'base', 8, { a: e.o, b: e.was }); }
    else if (e.k === 'take') { if (e.prize) beat(D, 'prize', 5, { a: e.o, b: e.was, n: e.prize }); else if (inSight(D, o, e.x, e.y) && once(D, 'take', 9, o.now)) beat(D, e.was < 0 ? 'grey' : 'post', e.was < 0 ? 1 : 3, { a: e.o, b: e.was }); }
    else if (e.k === 'aim') beat(D, 'aim', 6, { a: e.o }); else if (e.k === 'boom') { if (dead > 3) beat(D, 'boom', 7, { a: e.o, n: dead }); }
    else if (e.k === 'tank') { if (once(D, 'tank', 20, o.now)) beat(D, 'tank', 4, { a: e.o }); } else if (e.k === 'wreck') beat(D, 'wreck', 6, { a: e.o, b: e.by });
    else if (e.k === 'fire') { if (e.n > 2 && inSight(D, o, e.u, e.v) && once(D, 'shell', 14, o.now)) beat(D, 'shell', 5, { a: e.o, n: e.n }); }
    else if (e.k === 'drop') { if (e.kind === 'siege') beat(D, 'siege', 6); else if (once(D, 'drop', 25, o.now)) beat(D, e.kind === 'wagon' ? 'wagon' : 'crate', 2); }
    else if (e.k === 'open') { if (e.kind === 'siege') beat(D, 'power', 7, { a: e.o }); else if (e.kind === 'turncoat' && e.n) beat(D, 'turncoat', 5, { a: e.o, b: e.from, n: e.n }); else if (e.kind === 'wagon') beat(D, 'home', 4, { a: e.o, n: e.n }); else if (inSight(D, o, e.x, e.y)) beat(D, 'open', 3, { a: e.o }); }
    else if (e.k === 'haul') { if (e.was >= 0 && !ally(s, e.was, e.o)) beat(D, 'robbed', 5, { a: e.o, b: e.was }); }
    else if (e.k === 'crown') { if (e.o >= 0 && once(D, 'crown' + e.o, 30, o.now)) beat(D, 'crown', 5, { a: e.o }); }
    else if (e.k === 'stand') { if (e.on) beat(D, 'stand', 6, { a: e.o }); }
    else if (e.k === 'final') beat(D, 'final', 7); else if (e.k === 'day') { beat(D, 'hi', 4); if (!s.players.some(p => p.alive && !p.ai)) continue; D.wide = Math.max(D.wide, o.now + 2.5); }
  }
  const h = s.t / RULES.daySeconds % 1 * 24; if (h >= RULES.evening && D.hour < RULES.evening) beat(D, 'night', 1); D.hour = h;
}
function notice(D, s, o) { // what is about to happen where the camera is
  for (const b of s.structs) { if (b.k !== 'base' || b.o < 0) { D.dial.delete(b.id); continue; } const was = D.dial.get(b.id); D.dial.set(b.id, { cap: b.capBy >= 0 ? b.cap : 0, o: b.o });
    if (was && was.o === b.o && was.cap > 0.4 && b.capBy < 0) beat(D, 'saved', 7, { a: b.o }); }
  if (s.over !== null) return; const S = D.shot, soon = D.ahead.filter(e => e.at > s.t && (e.k === 'out' || e.k === 'take' && e.b === 'base' && e.was >= 0) && inSight(D, o, e.x, e.y)), fall = soon.find(e => e.k === 'out') || soon[0];
  if (fall) { const [a, b] = sides(fall), last = fall.k === 'out'; if (a >= 0 && once(D, (last ? 'last' : 'gate') + b, 25, o.now)) return beat(D, last ? 'last' : 'gate', last ? 9 : 7, { a, b }); }
  const held = s.structs.find(b => b.k === 'base' && b.o >= 0 && b.capBy >= 0 && inSight(D, o, b.x, b.y)); if (held && once(D, 'gate' + held.o, 25, o.now)) return beat(D, 'gate', 6, { a: held.capBy, b: held.o });
  if (S?.kind !== 'act') return;
  const m = marches(s, D.lurk).find(m => m.n >= 14 && m.eta > 2 && inSight(D, o, m.x, m.y)); if (m && once(D, 'march' + m.a, 22, o.now)) return beat(D, 'march', 4, { a: m.a, b: m.b, n: m.n });
  const fights = D.past.filter(e => e.k === 'duel' && s.t - e.at < 1.6 && inSight(D, o, e.x, e.y)); if (fights.length > 14 && S.who.length > 1 && once(D, 'clash' + [S.who[0], S.who[1]].sort(), 24, o.now)) beat(D, 'clash', 4, { a: S.who[0], b: S.who[1] });
}
const make = () => ({ s: null, copy: null, trip: null, left: 0, back: -9, ahead: [], past: [], scenes: [], shot: null, fly: null, next: 0, wide: 0, held: false, lurk: NONE, beats: [], said: new Map(), dial: new Map(), hour: 0, cuts: 0, turn: 0, view: null });
const Director = { create: make, direct: (D, s, cam, o) => { D.view = cam; direct(D, s, cam, o); D.view = cam; }, lurkers, marches, AHEAD };
if (typeof module !== 'undefined') module.exports = Director; else root.Director = Director;
})(typeof self !== 'undefined' ? self : globalThis);
