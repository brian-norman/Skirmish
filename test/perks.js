// The first morning of an online war, where everyone has a perk and a card to choose: who is late, gone or back, and whether all copies stay alike.
// The real net.js, war.mjs, rules and computer players, several pages at once, with made-up time. How it looks is the case `perks` of net.js.
// node test/perks.js
const fs = require('fs'), path = require('path'), vm = require('vm'), root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, 'public', f), 'utf8');
const ok = (n, v) => { console.log(v ? 'ok  ' : 'FAIL', 'perks:', n); if (!v) process.exitCode = 1; };
const DAY = 45, PERK = 20, BOTH = 35, CODE = new vm.Script(read('sim.js') + '\n' + read('ai.js') + '\n' + read('score.js') + '\n' + read('net.js'), { filename: 'net.js' });

// A war in which everyone is at the first morning, at most so many steps apart. n people, then bots. Each page draws thirty frames a second.
async function table(n, { bots = 1, mode = 'free', perks = true, seed = 5 } = {}) {
  const { War } = await import('../worker/war.mjs'); let now = 0; const jobs = [], at = (t, f) => { let i = jobs.length; while (i && jobs[i - 1][0] > t) i--; jobs.splice(i, 0, [t, f]); }, every = (f, ms) => { const go = () => { f(); at(now + ms, go); }; at(now + ms, go); };
  const go = { seed, seats: Array.from({ length: n }, (_, i) => ['p' + i, i, 'P' + i, mode === 'sides' ? i % 2 : 0]), bots, level: 'normal', mode, ...perks && { perks } }, seats = go.seats.map(x => x[0]), copy = m => JSON.parse(JSON.stringify(m)), pages = []; let war = null;
  function page(i) {
    const q = { i, on: false, cut: false, heard: 0, words() {}, marks: {} }, tell = q.tell = m => { m = copy(m); at(now + 40 + i * 7, () => { if (!q.cut) { q.heard = now; q.words(m); } }); };
    const peer = (id, me) => ({ peer: id, sameTab: me, presence: { v: V, name: id, ...id === 'p0' && { lead: 1, set: { seats: go.seats, bots, level: 'normal', mode } } } });
    const G = { key: 'k', war: null, peers: () => seats.map(id => peer(id, id === seats[i])), presence: async () => {}, leave: async () => {}, post() {}, onPost() {}, onPeers() {}, onWords(f) { q.words = f; }, quiet: () => (now - q.heard) / 1000, redial() {}, ping() {},
      order(m) { if (q.cut) return false; m = copy(m); at(now + 40, () => { if (q.cut) return; war.heard[i] = now; // what Room.play does in relay.mjs
        if (m.sync) { q.on = true; tell({ sync: war.since(m.sync.at) }); } if (m.c) war.command(i, ...m.c); if (m.me) war.back(i); }); return true; } };
    const self = { Relay: { find: async () => ({ connected: () => !q.cut, join: async () => G }) } };
    vm.createContext(Object.assign(self, { self, performance: { now: () => now }, document: { hidden: false }, setInterval: every, setTimeout: (f, ms) => at(now + ms, f), clearTimeout() {}, console, crypto, TextEncoder, TextDecoder, Date: { now: () => now } })); CODE.runInContext(self);
    const { Net, Sim, AI } = self; Object.assign(q, { Net, Sim }); Object.defineProperty(q, 'me', { get: () => q.s.players[i] });
    Net.cb.start = o => { const s = q.s = Sim.create({ players: n + bots, seed: o.seed, human: false, teams: o.teams, perks: o.perks }); for (let k = 0; k < n; k++) s.players[k].ai = false; AI.meet(s); s.t = DAY - 1; };
    every(() => { if (!q.s || q.shut || !Net.debug) return; Net.drive(q.s, 1 / 30, () => { q.marks[q.s.n + '/' + Math.round((q.s.hold || 0) * 30)] = Sim.mark(q.s); q.s.ev.length = 0; }); }, 1000 / 30);
    return q; }
  const V = +read('net.js').match(/\bV = (\d+)/)[1]; for (let i = 0; i < n; i++) pages.push(page(i));
  const run = async secs => { const until = now + secs * 1000; while (jobs.length && jobs[0][0] <= until) { const [t, f] = jobs.shift(); now = t; f(); await null; await null; await null; } now = until; };
  const wait = async (f, most = 60) => { for (let k = 0; !f() && k < most * 20; k++) await run(0.05); return f(); };
  for (const q of pages) q.Net.open(); await run(0.1); for (const q of pages) q.Net.join('abcd', { name: 'x', color: 0 }).catch(() => {}); await run(1);
  war = new War({ w: seats.join('').slice(0, 16) + seed.toString(36).padStart(6, '0'), go, seats }, 'p0', now); every(() => { for (const m of war.due(now) || []) for (const q of pages) if (q.on && !q.cut) q.tell(m); }, 5); for (const q of pages) q.tell({ war: { w: war.w, by: 'p0', go } });
  if (!await wait(() => pages.every(q => q.s))) throw new Error('the war did not begin'); if (!await wait(() => pages.every(q => q.s.day === 1))) throw new Error('no morning came');
  return { pages, run, wait, war, go, get now() { return now / 1000; },
    // Every moment that several pages have been through looked the same on each, and all of them got past the same last one
    alike(what, ps = pages) { const all = ps.flatMap(q => Object.keys(q.marks)), keys = [...new Set(all)], seen = keys.filter(k => ps.filter(q => k in q.marks).length > 1); ok(`${what}: alike at ${seen.length} moments`, seen.length > 60 && seen.every(k => new Set(ps.filter(q => k in q.marks).map(q => q.marks[k])).size === 1) && new Set(ps.map(q => q.s.players.map(p => p.perk).join())).size === 1); } };
}
const both = (q, k = 1, c = 0) => { q.Net.send(['perk', k]); q.Net.send(['pick', c]); }, held = q => q.s.hold > 0;

const parts = {
  async quick() { // everyone chooses at once, and it lasts
    const T = await table(3), [a, b, c] = T.pages, dealt = [...a.me.perks]; ok('everyone is dealt the same three perks, and a card', T.pages.every(q => q.s.players.slice(0, 3).every(p => p.perks.join() === dealt.join() && p.offer.length === 2)));
    ok('the countdown begins with the time for a perk', a.Net.left(a.s, a.me) === PERK || a.Net.left(a.s, a.me) === PERK - 1); both(a, 1); both(b, 2); await T.run(3); ok('the war waits for the third', T.pages.every(held) && a.s.players[0].perk === dealt[1] && !a.s.players[2].perk && a.me.offer === null); ok('the computer has chosen by then', T.pages.every(q => q.s.players[3].perk && !q.s.players[3].offer));
    c.Net.send(['perk', 0]); await T.run(1); const left = c.Net.left(c.s, c.me); ok(`whoever is quick with the perk has the rest for the card (${left} s)`, left > BOTH - 7 && left <= BOTH - 3); c.Net.send(['pick', 1]); await T.run(1); ok('and goes on as soon as all have chosen', T.pages.every(q => !held(q) && !q.me.perks && q.me.perk === dealt[[1, 2, 0][q.i]] && q.me[q.me.perk] === true));
    for (const q of T.pages) q.s.t = 2 * DAY - 2; await T.wait(() => T.pages.every(q => q.s.day === 2)); ok('the next morning brings a card and no perk', T.pages.every(q => q.me.offer && !q.me.perks && q.me.perk) && a.Net.left(a.s, a.me) <= 15 && a.Net.left(a.s, a.me) > 12);
    await T.run(17); ok('with the usual time', T.pages.every(q => !held(q) && !q.me.offer)); },
  async slow() { // one never chooses, and one only the perk
    const T = await table(3), [a, b, c] = T.pages, dealt = [...a.me.perks], from = T.now; both(a, 2); b.Net.send(['perk', 1]);
    await T.wait(() => c.me.perk); ok(`without a choice the first perk is theirs after ${(T.now - from).toFixed(1)} s`, Math.abs(T.now - from - PERK) < 1.5 && c.me.perk === dealt[0]); ok('and the time for the card is still to come', c.me.offer && Math.abs(c.Net.left(c.s, c.me) - 15) <= 1 && T.pages.every(held));
    c.Net.send(['perk', 2]); await T.run(1); ok('too late is too late', T.pages.every(q => q.s.players[2].perk === dealt[0])); const shown = []; for (let k = 0; k < 100; k++) { await T.run(0.1); shown.push(c.Net.left(c.s, c.me)); } ok('the countdown never jumps', shown.every((l, i) => !i || l === shown[i - 1] || l === shown[i - 1] - 1) && shown.at(-1) < 8);
    await T.wait(() => T.pages.every(q => !held(q))); ok(`nobody can hold the war for longer than both (${(T.now - from).toFixed(1)} s)`, Math.abs(T.now - from - BOTH) < 1.5 && T.pages.every(q => !q.me.offer && q.me.perk)); await T.run(4); T.alike('after a slow morning'); },
  async gone() { // out of touch before a choice, and back in the middle of it
    const T = await table(3), [a, b, c] = T.pages, from = T.now; c.cut = true; both(a); b.Net.send(['perk', 0]); await T.wait(() => a.s.players[2].perk); ok(`a computer chooses for whoever is out of touch (${(T.now - from).toFixed(1)} s)`, T.now - from < 12 && a.s.players[2].ai && !a.s.players[2].offer && held(a) && !c.me.perk);
    c.cut = false; await T.wait(() => !a.s.players[2].ai); await T.run(0.5); ok('back in the middle of the morning, they have that perk and nothing left to choose', held(a) && T.pages.every(q => !q.s.players[2].ai && q.s.players[2].perk === a.s.players[2].perk) && !c.Net.choosing(c.me)); b.Net.send(['pick', 0]); await T.run(1); ok('and hold up nobody', T.pages.every(q => !held(q))); await T.run(4); T.alike('after a dropout'); },
  async blink() { // out of touch for a moment: the choice is still theirs, and what they chose meanwhile counts
    const T = await table(2), [a, b] = T.pages, dealt = [...a.me.perks]; both(a); await T.run(2); b.cut = true; b.Net.send(['perk', 2]); await T.run(5); b.cut = false; b.Net.debug.live = false; await T.wait(() => a.s.players[1].perk, 9); ok('a perk chosen without a connection arrives with the next one', a.s.players[1].perk === dealt[2] && !a.s.players[1].ai); b.Net.send(['pick', 1]); await T.run(1); ok('and the war goes on', T.pages.every(q => !held(q))); await T.run(4); T.alike('after a blink'); },
  async later() { // gone through all of the morning
    const T = await table(2), [a, b] = T.pages; b.cut = true; both(a); await T.wait(() => a.s.players[1].ai && !held(a)); await T.run(20); b.cut = false; await T.wait(() => !a.s.players[1].ai); await T.run(1); ok('someone who comes back later has the perk the computer took', T.pages.every(q => q.s.players[1].perk === a.s.players[1].perk && !!a.s.players[1].perk && !q.s.players[1].ai) && !b.me.offer); await T.run(4); T.alike('after a long absence'); },
  async teams() { for (const [mode, n, bots, want] of [['sides', 3, 1, '0,1,0,1'], ['coop', 2, 3, '0,0,1,1,1'], ['free', 2, 0, '0,1']]) { const T = await table(n, { mode, bots }); T.pages.forEach((q, i) => both(q, i % 3)); await T.run(2); ok(`everyone has a perk (${mode}, ${n} people and ${bots} computers)`, T.pages.every(q => !held(q) && q.s.players.every(p => p.perk && !p.offer) && q.s.players.map(p => p.team).join() === want)); await T.run(4); T.alike(mode); } },
  async older() { // a war that began before perks were played online, gone on with after a reload
    const T = await table(2, { perks: false }), [a, b] = T.pages, from = T.now; ok('a war without perks has none', T.pages.every(q => !q.me.perks && q.me.offer)); a.Net.send(['pick', 0]); await T.wait(() => T.pages.every(q => !q.me.offer)); ok('and the usual time for the card', Math.abs(T.now - from - 15) < 1.5); await T.run(2); T.alike('without perks'); },
  async cheats() { // a copy that came from outside. Resuming goes through the same check as a copy from another player
    const T = await table(2), [a] = T.pages; await T.run(1); const during = JSON.parse(JSON.stringify(a.Net.ticket)); T.pages.forEach(q => both(q)); await T.run(2); const after = JSON.parse(JSON.stringify(a.Net.ticket));
    const takes = async (t, f) => { const o = JSON.parse(JSON.stringify(t)); f(o.shot.s, o); a.Net.close(); await T.run(0.5); a.Net.resume(o).catch(() => {}); await T.run(0.2); return !!a.Net.debug?.s; };
    ok('an honest copy is taken, in the middle of choosing and after it', await takes(during, () => {}) && await takes(after, () => {}));
    for (const [what, t, f] of [['a perk there is not', after, s => { s.players[0].perk = 'constructor'; }], ['a perk without what it does', after, s => { delete s.players[0][s.players[0].perk]; }], ['two perks at once', after, s => { for (const k of a.Sim.PERKS) s.players[1][k] = true; }], ['a perk as strong as they like', after, s => { s.players[0][s.players[0].perk] = 5; }], ['odd perks to choose from', during, s => { s.players[1].perks = ['drill', 'toString']; }], ['no list of them', during, s => { s.players[1].perks = { 0: 'drill' }; }], ['none to choose from', during, s => { s.players[1].perks = []; }],
      ['another perk for somebody who has one', after, s => { s.players[1].perks = ['drill']; }], ['endless time to choose', during, s => { s.hold = -1e9; }], ['no clock at all', during, s => { s.hold = 'x'; }], ['a war that lost its perks', during, s => { delete s.perks; for (const p of s.players) p.perks = null; }], ['perks in a war without', during, (s, o) => { delete o.go.perks; }]]) ok(`refused: ${what}`, !await takes(t, f)); },
};
(async () => { for (const k in parts) try { await parts[k](); } catch (e) { ok(`${k}: ${e.stack}`, false); } })();
