'use strict';
// Online play. Everyone runs the same exact simulation; only commands travel.
// One player leads: they put everyone's commands in order, ten turns a second, and nobody steps
// past a turn they have not received. All of it rides on presence (see relay-client.js).
// Presence always delivers the latest value but may skip
// older ones, so each message repeats whatever has not been confirmed yet.
// If the leader goes quiet, the player who has heard the most takes over.
// Whoever falls too far behind, or comes back after closing the page, asks the leader for the whole war as it
// stands (seek, feed, load) and has their colour again; until then the computer plays it.
(root => {
const STEPS = 3, TURN = 0.1, SEATS = 8, COLORS = 8, LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', CHOOSE = 15, MODES = ['free', 'sides', 'coop'];
const now = () => performance.now() / 1000, size = v => JSON.stringify(v).length;
const clean = v => String(v ?? '').replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, 14);
const int = (v, lo, hi, d) => Number.isInteger(v) && v >= lo && v <= hi ? v : d;

let R = null, status = 'idle', G = null, code = '', phase = 'idle', host = false, boss = null, order = [], opts = { bots: 1, level: 'normal', mode: 'free' }, mine = { name: '', color: 0 }, P = null, offAir = 0, joined = 0, seenBoss = 0;
let side = null, sat = new Map(); // the side I asked for, and as host, the side everyone is on
const cb = { change() {}, start() {}, lost() {}, back() {} };
const peers = () => G ? G.peers() : [], self = () => peers().find(p => p.sameTab)?.peer;
const say = o => G?.presence(o).catch(() => {});

async function open() {
  if (status === 'ready' || status === 'wait') return; status = 'wait'; cb.change();
  const slow = setTimeout(() => { if (status === 'wait') { status = 'none'; cb.change(); } }, 12000);
  let r = null; try { r = await root.Relay.find(); } catch {}
  if (!r) { clearTimeout(slow); status = 'none'; return cb.change(); }
  R = r; const dead = () => { clearTimeout(slow); status = 'none'; if (phase !== 'idle') quit('gone'); cb.change(); };
  R.onConnection(up => { if (up) { clearTimeout(slow); status = 'ready'; cb.change(); } }, dead);
}
function quit(why) { const was = phase, cold = P?.cold; if (cold) P.cold = null; close(); if (cold) cold.no(new Error(why)); else if (was === 'play' || was === 'lobby') cb.lost(why, was); }
let entry = 0;
function close() { entry++; post.length = 0; const g = G, cold = P?.cold; G = null; P = null; phase = 'idle'; host = false; boss = null; order = []; code = ''; told = ''; side = null; sat = new Map(); if (g) { g.presence({ bye: 1 }).catch(() => {}); setTimeout(() => g.leave().catch(() => {}), 400); } cold?.no(new Error('left')); }
async function enter(c, key) { const mineNow = ++entry, g = await R.join('skirmish-' + c.toLowerCase(), key); if (mineNow !== entry) { g.leave(); throw new Error(key ? 'left' : 'gone'); } G = g; code = c; joined = seenBoss = now(); G.onPost((from, m) => { if (G === g) mail(from, m); }); G.onPeers(hear, why => { if (G === g) quit(why === 'moved' ? why : 'gone'); }); }
const nap = ms => new Promise(r => setTimeout(r, ms));

async function create(me) {
  mine = me; if (!R) throw new Error('none');
  for (let i = 0; i < 6; i++) {
    const c = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => LETTERS[n % LETTERS.length]).join('');
    await enter(c); await nap(900); if (!G) throw new Error('gone');
    if (peers().some(p => !p.sameTab && !p.presence.bye)) { const g = G; G = null; g.leave().catch(() => {}); continue; } // somebody has this code
    host = true; boss = self(); phase = 'lobby'; lobby(); return code;
  }
  throw new Error('busy');
}
async function join(c, me) {
  mine = me; if (!R) throw new Error('none'); c = c.toUpperCase(); await enter(c); say({ name: clean(me.name), color: me.color });
  for (let i = 0; i < 30; i++) {
    await nap(150); if (!G) throw new Error('gone');
    const b = peers().find(p => p.presence.lead && !p.presence.bye); if (!b) continue;
    const why = b.presence.set?.closed ? 'started' : (b.presence.set?.seats?.length >= SEATS && !b.presence.set.seats.some(x => x[0] === self())) ? 'full' : b.presence.set ? '' : 'started';
    if (why) { close(); throw new Error(why); }
    host = false; boss = b.peer; phase = 'lobby'; seenBoss = now(); hear(); return c;
  }
  close(); throw new Error('nobody');
}
// ---- before the war: who is in, which colours, how many computers -----------------
// free: everyone for themselves. sides: people pick one of two teams, and computers fill up the smaller. coop: people against computers.
// The team of every player, people first and then computers, or null without teams. Every browser works this out from the same numbers.
function teams(v) {
  if (v.mode === 'coop') return [...v.seats.map(() => 0), ...Array(v.bots).fill(1)]; if (v.mode !== 'sides') return null;
  const t = v.seats.map(x => x[3]); for (let i = 0; i < v.bots; i++) { const ones = t.reduce((n, k) => n + k, 0); t.push(ones < t.length - ones ? 1 : 0); } return t;
}
const fair = v => { const t = teams(v); return !t || t.includes(0) && t.includes(1); }; // somebody to fight
function lobby() {
  const here = peers().filter(p => !p.presence.bye), me = self(); if (!me) return;
  order = order.filter(id => here.some(p => p.peer === id)); if (!order.includes(me)) order.unshift(me);
  for (const p of here) if (!order.includes(p.peer) && order.length < SEATS && p.presence.name !== undefined) order.push(p.peer);
  const used = new Set(), seats = order.map(id => {
    const d = id === me ? mine : here.find(p => p.peer === id).presence; let c = int(d.color, 0, COLORS - 1, 0); while (used.has(c)) c = (c + 1) % COLORS; used.add(c); return [id, c, clean(d.name) || 'Player ' + (order.indexOf(id) + 1), seatSide(id, id === me ? side : d.side)]; });
  for (const id of sat.keys()) if (!order.includes(id)) sat.delete(id);
  opts.bots = Math.min(SEATS - seats.length, Math.max(seats.length < 2 || opts.mode === 'coop' ? 1 : 0, opts.bots));
  const o = { lead: 1, name: clean(mine.name), color: mine.color, set: { seats, bots: opts.bots, level: opts.level, mode: opts.mode } }, j = JSON.stringify(o); if (j === told) return; told = j; say(o); view = { seats, ...opts }; cb.change();
}
// Whoever has not picked a side joins the smaller one, and stays there.
function seatSide(id, asked) { if (int(asked, 0, 1, -1) >= 0) sat.set(id, asked); else if (!sat.has(id)) { const ones = [...sat.values()].reduce((n, k) => n + k, 0); sat.set(id, ones < sat.size - ones ? 1 : 0); } return sat.get(id); }
let view = null, told = '';
function profile(me) { mine = me; if (phase !== 'lobby') return; host ? lobby() : say({ name: clean(me.name), color: me.color }); }
function take(k) { side = k; if (phase !== 'lobby') return; host ? lobby() : say({ side: k }); }
function setup(o) { Object.assign(opts, o); if (host && phase === 'lobby') lobby(); }
function start() {
  if (!host || phase !== 'lobby') return; lobby(); if (!fair(view)) return; const go = { seed: crypto.getRandomValues(new Uint32Array(1))[0] % 1e9, ...view };
  say({ set: { closed: 1 }, go }); play(go);
}
function good(go) { return go && Number.isInteger(go.seed) && Array.isArray(go.seats) && go.seats.length <= SEATS && int(go.bots, 0, SEATS - 1, -1) >= 0 && go.seats.length + go.bots >= 2 && go.seats.length + go.bots <= SEATS && Object.hasOwn(root.AI.LEVELS, go.level) && go.seats.every(x => Array.isArray(x) && int(x[1], 0, COLORS - 1, -1) >= 0 && int(x[3], 0, 1, -1) >= 0) && MODES.includes(go.mode) && fair(go); }

// ---- the war --------------------------------------------------------------------------
function play(go) {
  const seat = go.seats.findIndex(x => x[0] === self()); if (seat < 0) return quit('gone');
  P = make(go, seat); P.lead = go.seats.findIndex(x => x[0] === boss);
  phase = 'play'; cb.start({ seat, seed: go.seed, level: go.level, bots: go.bots, teams: teams(go), seats: people(go) });
}
const people = go => go.seats.map(x => ({ color: x[1], name: clean(x[2]) }));
const idOf = go => go.seats.map(x => x[0]).join('').slice(0, 16) + go.seed.toString(36).padStart(6, '0'); // the same for everyone in the war
function make(go, seat) {
  const t = now(), n = go.seats.length;
  return { id: idOf(go), go, seat, lead: -1, s: null, back: null, cold: null, lost: 0, falls: [], fed: {}, fedAt: {}, join: new Set(), e: 0, turn: 0, recv: 0, at: 0, sub: 0, acc: 0, hist: [], inbox: [], q: [], seq: 0, done: Array(n).fill(0), gone: new Set(), ack: Array(n).fill(0), ackAt: Array(n).fill(t), marks: new Map(), next: t, heard: t, vote: null, sent: '', sentAt: 0, run: false };
}
const peerOf = i => peers().find(p => p.peer === P.go.seats[i][0] && !p.presence.bye);
function hear() {
  if (!G) return;
  if (phase === 'lobby') {
    if (host) return lobby();
    const b = peers().find(p => p.peer === boss)?.presence; if (!b) return; seenBoss = now(); if (b.bye) return quit('host');
    if (good(b.go)) return play(b.go);
    if (b.set?.seats) { view = { seats: b.set.seats.filter(x => Array.isArray(x)).slice(0, SEATS).map(x => [x[0], int(x[1], 0, COLORS - 1, 0), clean(x[2]), int(x[3], 0, 1, 0)]), mode: MODES.includes(b.set.mode) ? b.set.mode : 'free', bots: int(b.set.bots, 0, SEATS - 1, 0), level: String(b.set.level) }; cb.change(); }
    return;
  }
  if (phase !== 'play' || P.back && !P.back.got) return;
  const t = now();
  for (let i = 0; i < P.go.seats.length; i++) {
    if (i === P.seat) continue; const p = peers().find(p => p.peer === P.go.seats[i][0]), d = p?.presence; if (!d) continue;
    const rival = leads(d) && !d.bye && (d.e > P.e || d.e === P.e && i !== P.lead);
    if (P.lead === P.seat) {
      if (rival) { // two of us lead. Whoever is clearly further on keeps the war; otherwise the later election counts
        if (P.turn - d.turn > 20) { P.e = d.e + 1; P.from = P.turn; } else if (d.e > P.e || i < P.seat) return fall(); }
      serve(i, d, t); continue;
    }
    if (rival && d.e > P.e && d.turn > P.recv - 20) { // someone took over
      P.lead = i; P.e = d.e; P.vote = null; P.heard = t; if (P.recv > d.from) return fall(); say({ v: null });
    }
    if (i !== P.lead) continue;
    if (leads(d) && d.e === P.e) {
      if (d.lo > P.recv) return fall(); // they no longer keep what I missed
      if (Array.isArray(d.gone) && d.turn > P.recv) { P.gone = seatsIn(d.gone); if (!P.gone.has(P.seat)) seated(); else if (!P.back) return fall(); }
      if (d.turn > P.recv) { for (const h of d.log) if (Array.isArray(h) && h[0] > P.recv && h[0] <= d.turn) P.hist.push(h); P.recv = d.turn; P.heard = t; }
      if (Array.isArray(d.done)) { P.done = d.done.slice(0, P.go.seats.length); P.q = P.q.filter(c => c[0] > P.done[P.seat]); }
      if (d.b && d.b !== P.pulse) { P.pulse = d.b; P.heard = t; } // still there, waiting for somebody
    }
    if (d.bye || d.want) P.heard = -1e9; // they left, or lost the war themselves
  }
}
const leads = d => !!d.lead && d.w === P.id && Array.isArray(d.log) && int(d.e, 0, 1e6, -1) >= 0 && int(d.turn, 0, 1e8, -1) >= 0;
const seatsIn = l => new Set(l.filter(i => int(i, 0, P.go.seats.length - 1, -1) >= 0));
function serve(i, d, t) { // the leader's side of one other player
  if (d.bye) { P.join.delete(i); return drop(i); }
  if (Array.isArray(d.want)) { if (d.want[0] === P.id && Number.isInteger(d.want[1]) && d.want[1] !== P.fed[i] && !(t - P.fedAt[i] < 1.5)) feed(i, d.want[1], d.want[2]); return; }
  if (P.gone.has(i) && d.got !== undefined && d.got === P.fed[i]) { P.fed[i] = null; P.join.delete(i); P.gone.delete(i); P.ackAt[i] = t; P.inbox.push([i, ['me']]); } // caught up: their colour is theirs again
  if (P.gone.has(i) && !P.join.has(i)) return;
  if (Number.isInteger(d.a) && d.a > P.ack[i]) { P.ack[i] = Math.min(d.a, P.turn); P.ackAt[i] = t; }
  if (P.gone.has(i)) return;
  if (Array.isArray(d.q)) for (const c of d.q) if (Array.isArray(c) && c[0] === P.done[i] + 1 && Array.isArray(c[1]) && c[1][0] !== 'ai' && c[1][0] !== 'me') { P.done[i]++; P.inbox.push([i, c[1]]); }
  if (Array.isArray(d.k)) P.marks.set(i + ':' + d.k[0], d.k[1]);
}
function drop(i) { if (P.gone.has(i)) return; P.gone.add(i); P.inbox.push([i, ['ai']]); }
const others = () => P.go.seats.map((_, i) => i).filter(i => i !== P.seat && !P.gone.has(i));
function send(cmd) {
  if (!P || P.back) return false; const c = JSON.parse(JSON.stringify(cmd)); if (size(c) > 2600) return false;
  if (P.lead === P.seat) { P.inbox.push([P.seat, c]); return true; }
  if (size(P.q) + size(c) > 2800) return false; P.q.push([++P.seq, c]); tell(true); return true;
}
function tell(force) { // a follower's side: what I have, what I want, and my fingerprint
  const o = { a: P.recv, q: P.q, k: P.mark || null }, j = JSON.stringify(o), t = now(); if (j === P.sent || (!force && t - P.sentAt < 0.15)) return; P.sent = j; P.sentAt = t; say(o); }
let beaten = 0;
function beat() { // runs on a timer, so it survives a hidden tab
  if (!G) return; const t = now(), up = R.connected(), slept = t - beaten > 3; if (slept) seenBoss = t; credit = Math.min(40, credit + (t - beaten) * 20); beaten = t;
  while (up && post.length && credit >= 1) { credit--; G.post(...post.shift()); } if (up) offAir = 0; else if (!offAir) offAir = t;
  if (phase === 'lobby') { if (!host && up) { if (!peers().some(p => p.peer === boss)) { if (t - seenBoss > 6) quit('host'); } else seenBoss = t; } return; }
  if (phase !== 'play') return;
  P.lost = offAir || P.back ? P.lost || t : 0;
  if (slept) { P.heard = P.next = t; P.ackAt.fill(t); } // this phone was asleep: that others were quiet meanwhile says nothing about them
  if (P.back) { if (up) seek(t); else { P.back.since = t; P.back.at = P.back.got ? t : -1e9; } return; }
  if (P.lead !== P.seat) { tell(); if (!up) P.heard = Math.max(P.heard, t - 3); else if (t - P.heard > 7) elect(t); return; }
  if (!up) { for (const i of others()) P.ackAt[i] = t; P.next = t; return; }
  let low = P.turn; for (const i of others()) { if (P.ack[i] >= P.turn) P.ackAt[i] = t; else if (t - P.ackAt[i] > 12) { drop(i); continue; } low = Math.min(low, P.ack[i]); }
  P.wait = P.turn - low > 50; for (const i of P.join) if (P.turn - P.ack[i] > 60) P.join.delete(i); else low = Math.min(low, P.ack[i]); // nobody waits for someone still loading if (t - P.next > 1.5) P.next = t - TURN;
  if (P.wait) P.next = t;
  while (!P.wait && t >= P.next) {
    P.next += TURN; P.turn++; let room = 2900 - size(P.hist.filter(h => h[0] > low));
    while (P.inbox.length && (room -= size(P.inbox[0]) + 8) > 0) P.hist.push([P.turn, ...P.inbox.shift()]);
    P.recv = P.turn;
  }
  if (size(P.hist.filter(h => h[0] > low)) > 3000) low = P.turn; // too much to repeat: whoever missed it asks for the whole war
  const o = { lead: 1, w: P.id, lo: low, e: P.e, from: P.from || 0, turn: P.turn, log: P.hist.filter(h => h[0] > low), done: P.done, gone: [...P.gone] };
  if (P.wait) o.b = Math.floor(t);
  if (P.turn > 0 && low > 0 && !P.quiet && P.go.seats.every((_, i) => i === P.seat || P.ack[i] > 0)) // whoever slept through the start still needs it
    { P.quiet = 1; o.go = null; }
  const j = JSON.stringify(o); if (j !== P.sent) { P.sent = j; say(o); }
  if (P.hist.length > 600) P.hist = P.hist.filter(h => h[0] > Math.min(low, P.at) - 5);
}
function elect(t) { // whoever has heard the most carries on, so nobody has to go back
  if (!P.vote) { P.vote = { e: P.e + 1, at: t }; say({ v: [P.e + 1, P.recv] }); return; }
  const c = others().filter(i => i !== P.lead && peerOf(i) && !peerOf(i).presence.want).map(i => [i, peerOf(i).presence.v]), votes = c.filter(([, v]) => Array.isArray(v) && v[0] >= P.vote.e);
  if (votes.length < c.length && t - P.vote.at < 3 || t - P.vote.at < 0.6) return;
  if (votes.some(([i, v]) => v[1] > P.recv || (v[1] === P.recv && i < P.seat))) { if (t - P.vote.at > 8) P.vote = null; return; }
  const old = P.lead; P.lead = P.seat; P.e = P.vote.e; P.vote = null; P.turn = P.from = P.recv; P.next = t; P.quiet = 1; P.sent = '';
  P.go.seats.forEach((_, i) => { P.ackAt[i] = t; const v = votes.find(x => x[0] === i); P.ack[i] = v ? v[1][1] : P.recv; });
  for (const c of P.q) if (c[0] > P.done[P.seat]) P.inbox.push([P.seat, c[1]]); P.q = []; say({ v: null, q: null, a: null }); drop(old);
}
// Called every frame. Plays received turns at an even pace, a little behind the leader to hide jitter.
function drive(s, dt, each) {
  if (!P) return 1; P.s = s; if (P.back && !P.back.got) return 1;
  const have = P.recv - P.at; if (!P.run) { if (have < 2) return 1; P.run = true; } if (have < 1 && !P.sub) { P.run = false; return 1; }
  P.acc += dt * (have > 5 ? 1.4 : have > 3 ? 1.08 : 1); if (have > 25) P.acc = 240 / 30;
  while (P.acc >= 1 / 30) {
    if (!P.sub) {
      if (P.at >= P.recv) { P.acc = 0; break; }
      if (P.at && P.at % 40 === 0) check(s);
      P.at++; for (const h of P.hist) if (h[0] === P.at) h[2]?.[0] === 'ai' || h[2]?.[0] === 'me' ? s.players[h[1]] && (s.players[h[1]].ai = h[2][0] === 'ai') : root.Sim.apply(s, h[1], h[2]);
    }
    P.sub = (P.sub + 1) % STEPS; P.acc -= 1 / 30; tick(s, 1 / 30, P.go.level); each(); if (!P) return 1;
  }
  return Math.min(1, P.acc * 30);
}
// The world holds still each morning until every person has chosen, or time runs out.
function tick(s, dt, level) {
  const slow = s.players.filter(p => !p.ai && p.alive && p.offer);
  if (slow.length && s.over === null) { s.hold = (s.hold || 0) + dt; root.AI.step(s, 0, level); if (s.hold < CHOOSE) return; for (const p of slow) root.Sim.choose(s, p.id, 0); }
  s.hold = 0; root.Sim.step(s, dt); root.AI.step(s, dt, level);
}
function check(s) {
  const m = root.Sim.mark(s); P.mark = [P.at, m]; if (P.lead !== P.seat) return; P.marks.set('me:' + P.at, m);
  for (const i of others()) for (const [k, v] of P.marks) if (k.startsWith(i + ':')) { const own = P.marks.get('me:' + k.split(':')[1]); if (own !== undefined) { P.marks.delete(k); if (own !== v) { console.warn('Skirmish: seat', i, 'drifted at turn', k); drop(i); } } }
  if (P.marks.size > 80) for (const k of [...P.marks.keys()].slice(0, 30)) P.marks.delete(k);
}
// ---- coming back ------------------------------------------------------------------------
// One player hands another the whole war, zipped, as a few letters. P.back is set while we need it:
// { since, at: last asked or heard, n: number of the request, parts, got: loaded, but the leader has not given us our seat back yet }.
const QUIET = { lead: null, e: null, from: null, turn: null, lo: null, log: null, done: null, gone: null, b: null, w: null, set: null, go: null, v: null, a: null, q: null, k: null, want: null, got: null };
const LETTER = 3800, zips = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
const post = []; let credit = 40, asked = 0;
function fall() { // what we have is no use any more
  const t = now(); P.falls = P.falls.filter(x => t - x < 60).concat(t); if (P.falls.length > 8) return quit('drift');
  P.back = { since: t, at: -1e9, n: 0, parts: [], got: false }; P.lead = -1; P.vote = null; P.q = []; P.join.clear(); P.inbox = []; P.wait = false; P.sent = ''; say(QUIET);
}
function seek(t) {
  const B = P.back; if (document.hidden) { B.since = t; return; } // the computer may as well play until someone looks
  if (B.got) { tell(); if (t - B.at > 6) { B.got = false; B.at = -1e9; B.since = t; } return; }
  if (t - B.at > 4) { B.at = t; B.parts = []; B.n = asked = Math.max(asked + 1, Date.now() % 1e9); say({ ...QUIET, want: [P.id, B.n, zips ? 1 : 0, P.at] }); }
  const here = P.go.seats.map((_, i) => [i, i === P.seat ? null : peerOf(i)?.presence]).filter(x => x[1]);
  for (const [, d] of here) if (leads(d)) P.e = Math.max(P.e, d.e);
  if (here.some(([, d]) => leads(d) || d.a !== undefined && !d.want)) { B.since = t; return; } // somebody has the war, or will lead it in a moment
  // Nobody has it any more: go on from what we last saw. If several are in the same boat, whoever saw the most does.
  const wiser = here.some(([i, d]) => d.want?.[0] === P.id && (d.want[3] > P.at || d.want[3] === P.at && i < P.seat));
  if (P.s && t - B.since > (wiser ? 12 : 4)) return carry(t);
  if (!P.s && t - B.since > 15) quit('nobody');
}
function carry(t) {
  P.lead = P.seat; P.e++; P.turn = P.from = P.recv; P.next = t; P.quiet = 1; P.sent = ''; P.mark = null; P.marks = new Map(); P.back = null; P.heard = t; P.ack.fill(P.recv); P.ackAt.fill(t);
  P.gone.delete(P.seat); P.inbox = [[P.seat, ['me']]]; for (const i of others()) if (!peerOf(i)) drop(i);
  say({ ...QUIET, a: P.recv }); landed(); // a: somebody has the war. Without it the others would see nobody for a moment, and lead too
}
function seated() { if (!P.back?.got) return; P.back = null; say({ got: null }); }
function landed() { const cold = P.cold; P.cold = null; cb.back({ state: P.s, seat: P.seat, level: P.go.level, seats: people(P.go), cold: !!cold }); cold?.ok(); }
const shot = () => ({ s: { ...P.s, ev: [] }, at: P.at, sub: P.sub, recv: P.recv, hist: P.hist.filter(h => h[0] > P.at), e: P.e, done: P.done, gone: [...P.gone] });
async function feed(i, n, zip) { // the leader hands over the war
  if (!P.s) return; const w = P, g = G, to = P.go.seats[i][0]; P.fed[i] = n; P.fedAt[i] = now(); P.ack[i] = P.turn; P.ackAt[i] = now(); if (P.gone.has(i)) P.join.add(i);
  for (const k of P.marks.keys()) if (k.startsWith(i + ':')) P.marks.delete(k);
  zip = zip && zips ? 1 : 0; const raw = new TextEncoder().encode(JSON.stringify(shot())), bytes = zip ? await through(raw, new CompressionStream('gzip')) : raw; if (P !== w || G !== g || P.fed[i] !== n) return;
  let bin = ''; for (let k = 0; k < bytes.length; k += 8192) bin += String.fromCharCode(...bytes.subarray(k, k + 8192)); const text = btoa(bin), of = Math.ceil(text.length / LETTER);
  for (let k = post.length; k--;) if (post[k][0] === to) post.splice(k, 1); // an older copy, half sent
  for (let k = 0; k < of; k++) post.push([to, [n, k, of, zip, text.slice(k * LETTER, (k + 1) * LETTER)].join('.')]);
}
async function through(bytes, stream, most = 8e6) { // zip or unzip, but never without end
  const r = new Blob([bytes]).stream().pipeThrough(stream).getReader(), all = []; let n = 0; for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > most) { r.cancel().catch(() => {}); throw new Error('too big'); } all.push(value); }
  const out = new Uint8Array(n); n = 0; for (const a of all) { out.set(a, n); n += a.length; } return out; }
async function mail(from, m) {
  const B = P?.back, i = B && !B.got ? P.go.seats.findIndex(x => x[0] === from) : -1; if (i < 0 || i === P.seat || typeof m !== 'string') return;
  const [, n, k, of, zip, d] = m.match(/^(\d+)\.(\d+)\.(\d+)\.([01])\.([\w+/=]+)$/) || []; if (+n !== B.n || +of > 300 || +k >= +of) return;
  B.at = now(); B.parts[+k] = d; if (Object.keys(B.parts).length < +of) return; const w = P, text = B.parts.join(''); B.parts = [];
  try { const bytes = Uint8Array.from(atob(text), c => c.charCodeAt(0)), o = JSON.parse(new TextDecoder().decode(+zip ? await through(bytes, new DecompressionStream('gzip')) : bytes)); if (P === w && P.back === B && B.n === +n && !B.got && sane(o)) load(o, i); } catch (e) { console.warn('Skirmish: could not read the war', e); }
}
// Never trust a state that came from outside: right shape, plain words, real numbers. (Some of it ends up on the page.)
const plain = (v, deep = 0) => v === null || typeof v === 'boolean' || typeof v === 'number' || (typeof v === 'string' ? /^\w{0,20}$/.test(v) : typeof v === 'object' && deep < 8 && Object.keys(v).every(k => /^\w{1,20}$/.test(k) && k !== '__proto__' && plain(v[k], deep + 1)));
function sane(o) {
  const n = P.go.seats.length, s = o?.s, sides = teams(P.go), big = v => int(v, 0, 1e8, -1) >= 0;
  return !!s && plain(s) && !s.mission && !s.scripted && ['players', 'troops', 'structs', 'walls', 'river', 'woods', 'hills', 'bridges', 'coast', 'lakes', 'drops', 'bombs'].every(k => Array.isArray(s[k])) && ['w', 'h', 't', 'n', 'day', 'rng'].every(k => Number.isFinite(s[k])) && [s.w, s.h].every(v => v >= 100 && v <= 20000) // sim.js sets memory aside by the size of the map
    && s.players.length === n + P.go.bots && !s.teams === !sides && s.players.every((p, i) => p?.id === i && p.team === (sides ? sides[i] : i) && int(p.color, 0, COLORS - 1, -1) >= 0 && ['kills', 'lost', 'taken'].every(k => Number.isFinite(p[k])) && ['barracks', 'castle', 'wall'].every(k => Number.isFinite(p.inv?.[k])))
    && big(o.at) && big(o.recv) && big(o.e) && o.recv >= o.at && int(o.sub, 0, STEPS - 1, -1) >= 0 && Array.isArray(o.hist) && o.hist.every(Array.isArray) && Array.isArray(o.done) && o.done.length === n && o.done.every(big) && Array.isArray(o.gone);
}
function load(o, i) {
  P.s = root.Sim.fit(o.s); P.s.ev = []; Object.assign(P, { at: o.at, sub: o.sub, recv: o.recv, hist: o.hist, e: o.e, done: o.done, gone: seatsIn(o.gone), acc: 0, run: false, q: [], seq: o.done[P.seat], mark: null, marks: new Map(), vote: null, wait: false, heard: now() });
  if (i !== undefined) { P.lead = i; P.back.got = true; P.back.at = now(); P.sent = ''; say({ want: null, got: P.back.n, a: P.recv, q: [], k: null }); if (!P.gone.has(P.seat)) seated(); landed(); }
}
// What to keep so that this browser can come back later, even after closing the page. null when there is nothing worth it.
const ticket = () => phase === 'play' && P.s && !P.cold ? { code, key: G.key, go: P.go, seat: P.seat, shot: shot() } : null;
async function resume(t) {
  if (phase !== 'idle') close(); const mineNow = ++entry; if (!good(t?.go) || !t.go.seats[t.seat]) throw new Error('nobody');
  open(); for (let i = 0; status === 'wait' && i < 100; i++) await nap(150); if (mineNow !== entry) throw new Error('left'); if (status !== 'ready') throw new Error('server');
  await enter(t.code, t.key); if (self() !== t.go.seats[t.seat][0]) { close(); throw new Error('nobody'); }
  P = make(t.go, t.seat); try { if (sane(t.shot)) load(t.shot); } catch { P.s = null; }
  P.back = { since: now(), at: -1e9, n: 0, parts: [], got: false }; phase = 'play';
  return new Promise((ok, no) => { P.cold = { ok, no }; });
}
setInterval(beat, 40);
root.Net = { open, resume, get ticket() { return ticket(); }, get away() { return P?.lost ? now() - P.lost : 0; }, // seconds since we lost touch
  create, join, close, profile, pick: take, teams, fair, setup, start, send, drive, tick, cb, SEATS, LETTERS, CHOOSE, get status() { return status; }, get phase() { return phase; }, get host() { return host; }, get code() { return code; }, get view() { return view; }, get me() { return self(); },
  get warId() { return P && P.id; },
  get stalled() { return !!P && (P.wait || !P.run && now() - P.heard > 1.5 || !!offAir); }, get debug() { return P; } };
})(self);
