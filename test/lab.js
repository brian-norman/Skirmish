// Is it short, dramatic and fair? Plays computer wars and judges them by the measures in metrics.js (in words: METRICS.md).
//   node test/lab.js                        scorecard for four players
//   node test/lab.js 2,3,6 --wars 60        other numbers of players, and how many wars of each
//   node test/lab.js --set crown.lead=1.1   today's game against the same wars with another rule value
//   node test/lab.js --mod idea.js          or with a rule that does not exist yet: idea.js exports (Sim, AI) => ({ start(s), tick(s) })
//   node test/lab.js --vs origin/main              the files as they are now against another commit
//   node test/lab.js --suite skill          one hard computer among normal ones. Also: styles, cards
//   node test/lab.js --real wars.json       real wars, from the stats database, by the same measures. METRICS.md says how to get the file
//   node test/lab.js check                  tests of the lab itself (part of npm test)
// Also --level easy|normal|hard and --shapes (length by kind of map). Wars already played with the same rules are kept in test/.lab,
// so asking again is free, and asking for more wars only plays the new ones.
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto'), { Worker, isMainThread, parentPort } = require('worker_threads');
const M = require('./metrics.js'), HOME = path.join(__dirname, '.lab'), CAP = 25, FORM = 1; // FORM: raise it when the records change
const WARS = { 2: 96, 3: 60, 4: 48, 5: 36, 6: 24, 7: 16, 8: 12 };
// Ways to play, laid over the normal computer. One of each sits at every table, in turn on every seat.
const SUITES = {
  skill: { seats: (n, g) => Array.from({ length: n }, (_, i) => i === g % n ? 'hard' : null) },
  styles: { n: 4, seats: (n, g) => Array.from({ length: n }, (_, i) => ['rusher', 'turtle', 'builder', 'scavenger'][(i + g) % 4]) },
  cards: { n: 4, seats: (n, g) => Array.from({ length: n }, (_, i) => ['barracks', 'castle', 'wall', 'strike'][(i + g) % 4]) },
};
const minds = AI => ({
  hard: AI.LEVELS.hard,
  rusher: { firstRaid: 0, nerve: 1.1, guard: 2, share: 0.95, loot: 0.3 },          // attacks at once, with nearly everyone
  turtle: { firstRaid: 4, nerve: 3, guard: 18, loot: 0.3, want: { castle: 0.9, wall: 0.9 } }, // sits behind walls
  builder: { firstRaid: 2, nerve: 1.8, guard: 7, loot: 0.3, want: { barracks: 2 } },  // grows first, fights later
  scavenger: { nerve: 1.8, guard: 4, loot: 1, want: { strike: 1 } },               // lives off crates
  ...Object.fromEntries(['barracks', 'castle', 'wall', 'strike'].map(k => [k, { want: { [k]: 9 } }])), // always takes this card when it is dealt
});

// ---- playing one war ---------------------------------------------------------
const loaded = new Map();
function load(rules) { // a copy of the game to itself, so two sets of rules can never leak into each other
  if (loaded.has(rules.key)) return loaded.get(rules.key);
  const Sim = require(path.join(rules.dir, 'sim.js')), AI = require(path.join(rules.dir, 'ai.js')); for (const [k, v] of rules.set) { const q = k.split('.'), last = q.pop(); q.reduce((o, x) => o[x], Sim.RULES)[last] = v; }
  Object.assign(AI.MINDS, minds(AI)); const g = { Sim, AI, mod: rules.mod ? require(rules.mod)(Sim, AI) : {} }; loaded.set(rules.key, g); return g;
}
function play({ rules, n, g, level, suite }) {
  const { Sim, AI, mod } = load(rules), seed = 500 + g * 31, s = Sim.create({ players: n, seed, human: false }), seats = suite ? SUITES[suite].seats(n, g) : null, dt = 1 / 30;
  const r = { g, n, seed, place: s.place, seats, over: null, min: 0, walk: 0, samples: [], out: Array(n).fill(null), quiet: Array(n).fill(0), days: [], crates: [0, 0, 0] }, last = Array(n).fill(0), hot = new Set();
  if (seats) seats.forEach((m, i) => { if (m) s.players[i].mind = m; });
  const homes = s.structs.filter(b => b.k === 'base'); r.walk = Math.round(M.mean(homes.map(b => Math.min(...homes.filter(q => q !== b).map(q => Sim.quickest(s, b.x, b.y, q.x, q.y).cost)))) / Sim.RULES.troop.speed * 10) / 10;
  mod.start?.(s);
  const quiet = (o, t) => { const gap = t - last[o]; if (gap >= 15) r.quiet[o] += gap; last[o] = t; }, met = o => { if (o >= 0 && r.out[o] === null) quiet(o, s.t); }; // 15 s without anything happening to someone is dead air
  while (s.over === null && s.day < CAP) {
    Sim.step(s, dt); AI.step(s, dt, level); mod.tick?.(s); const day = r.days[s.day] ||= [0, 0]; // deaths, buildings taken off a rival
    for (const e of s.ev) {
      if (e.k === 'duel') { met(e.a[0]); met(e.b[0]); } else if (e.k === 'die') { met(e.o); day[0]++; } else if (e.k === 'take') { met(e.o); met(e.was); if (e.was >= 0) day[1]++; }
      else if (e.k === 'open') { met(e.o); met(e.from); r.crates[1]++; } else if (e.k === 'drop') r.crates[0]++; else if (e.k === 'out') { quiet(e.who, s.t); r.out[e.who] = Math.round(s.t * 10) / 10; }
    }
    s.ev.length = 0; for (const d of s.drops) if (d.mixed && !hot.has(d.id)) { hot.add(d.id); r.crates[2]++; }
    if (s.n % (30 * M.STEP) === 0) { const v = Array(n * 4).fill(0); for (const t of s.troops) v[t.o * 4]++; for (const b of s.structs) if (b.o >= 0) v[b.o * 4 + (b.k === 'base' ? 1 : b.k === 'barracks' ? 2 : 3)]++; r.samples.push(v); }
  }
  s.players.forEach(p => { if (p.alive) quiet(p.id, s.t); }); r.over = s.over; r.min = Math.round(s.t / 0.6) / 100; return r;
}
if (!isMainThread) { parentPort.on('message', job => parentPort.postMessage(play(job))); return; }

// ---- which rules, and the wars already played with them ---------------------------
const hash = (...a) => crypto.createHash('sha256').update(a.join('\0')).digest('hex').slice(0, 12);
function rulesOf({ ref = null, set = '', mod = null }) {
  const [sim, ai] = ['sim.js', 'ai.js'].map(f => (ref ? cp.execFileSync('git', ['show', `${ref}:public/${f}`], { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 1e8 }) : fs.readFileSync(path.join(__dirname, '../public', f), 'utf8')).replace(/\nglobalThis\.build[^\n]*/, ''));
  const pairs = set.split(',').filter(Boolean).map(kv => { const [k, v] = kv.split('='); return [k.trim(), JSON.parse(v)]; }), file = mod && path.resolve(mod), key = hash(FORM, sim, ai, JSON.stringify(pairs), file ? fs.readFileSync(file, 'utf8') : '', String(play), String(minds));
  const dir = path.join(HOME, key); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'sim.js'), sim); fs.writeFileSync(path.join(dir, 'ai.js'), ai);
  if (!/const AI = \{[^}]*MINDS/.test(ai)) throw new Error(`${ref || 'this game'} is too old to compare with. If you meant the latest main, use origin/main`);
  const Sim = require(path.join(dir, 'sim.js')); for (const [k] of pairs) if (k.split('.').reduce((o, x) => o?.[x], Sim.RULES) === undefined) throw new Error(`no rule called ${k}`);
  return { key, dir, set: pairs, mod: file, name: [ref || 'now', set, mod && path.basename(mod)].filter(Boolean).join(' + ') };
}
async function wars(sets, note = true) { // sets: [{ rules, n, N, level, suite }] to lists of records, in the order of their seeds
  const todo = [], lists = sets.map(q => { const file = path.join(q.rules.dir, `${q.n}-${q.level}-${q.suite || 'plain'}-${hash(q.suite ? String(SUITES[q.suite].seats) : '')}.jsonl`), have = new Map();
    if (fs.existsSync(file)) for (const l of fs.readFileSync(file, 'utf8').split('\n')) try { const r = JSON.parse(l); have.set(r.g, r); } catch {} // the last line may be half written
    for (let g = 0; g < q.N; g++) if (!have.has(g)) todo.push({ q, g, file, have }); return { q, have }; });
  todo.sort((a, b) => b.q.n - a.q.n || a.g - b.g); const all = todo.length, t0 = Date.now(); // the longest first, so that no core sits idle at the end
  if (all) await new Promise((done, fail) => { let left = all; for (let i = 0; i < Math.min(all, require('os').availableParallelism()); i++) { const w = new Worker(__filename); let job;
    const next = () => { job = todo.shift(); if (!job) return w.terminate(); w.postMessage({ rules: job.q.rules, n: job.q.n, g: job.g, level: job.q.level, suite: job.q.suite }); };
    w.on('message', r => { job.have.set(r.g, r); fs.appendFileSync(job.file, '\n' + JSON.stringify(r)); if (note && process.stderr.isTTY) process.stderr.write(`\r${all - left + 1}/${all} wars `); if (!--left) done(); next(); }); w.on('error', fail); next(); } });
  if (all && note) console.error(`\rplayed ${all} wars in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  return lists.map(({ q, have }) => Array.from({ length: q.N }, (_, g) => have.get(g)));
}

// ---- reports -------------------------------------------------------------------
const num = (v, u) => !Number.isFinite(v) ? '-' : (u === '%' || u === 's' ? v.toFixed(0) : v.toFixed(u === 'x' ? 2 : 1)) + (u === '%' ? '%' : u === 's' ? ' s' : u === 'x' ? '×' : ''), pad = (t, k) => String(t).padEnd(k);
const range = ([a, b], u) => `${num(a, u).replace(/[%×]| s$/, '')}–${num(b, u)}`, aim = ([a, b], u) => a <= 0 ? `at most ${num(b, u)}` : b >= 99 ? `at least ${num(a, u)}` : range([a, b], u);
const inside = (v, [a, b]) => v >= a && v <= b, verdict = (v, ci, want) => inside(v, want) ? inside(ci[0], want) && inside(ci[1], want) ? 'ok    ' : 'ok?   ' : ci[1] < want[0] || ci[0] > want[1] ? 'MISS  ' : 'MISS? '; // ?: more wars could change this
function scorecard(R, { n, level }) {
  const { v, S, W } = M.measure(R), ci = M.bootstrap([R], ([a]) => M.measure(a, W).v); let group;
  console.log(`\n${n} players, ${level}, ${R.length} wars${' '.repeat(12)}now    could be       aim`);
  for (const m of M.MEASURES) if (m.id in v) { if (m.group !== group) console.log((group = m.group).toUpperCase()); const w = m.want(n); console.log(` ${verdict(v[m.id], ci[m.id], w)}${pad(m.name, 24)}${pad(num(v[m.id], m.unit), 9)}${pad(range(ci[m.id], m.unit), 13)}${aim(w, m.unit)}`); }
  const wins = Array(n).fill(0); for (const r of R) if (r.over !== null) wins[r.over]++; const p = M.luck(wins);
  console.log(` ${p < 0.01 ? 'MISS  ' : p < 0.05 ? 'ok?   ' : 'ok    '}${pad('Seats', 24)}wins by seat ${wins.join(' ')}: luck alone is this uneven ${Math.round(p * 100)}% of the time (aim: over 1%)`);
  const days = [...Array(10).keys()].map(d => { const a = S.map(q => q.swings[d]).filter(x => x !== undefined), b = R.map(r => r.days[d]).filter((_, i) => S[i].swings[d] !== undefined); return a.length >= Math.max(4, R.length / 6) ? [100 * M.mean(a), M.mean(b.map(x => x?.[0] || 0)), M.mean(b.map(x => x?.[1] || 0)), a.length] : null; }).filter(Boolean);
  const row = (t, k, f = 0) => console.log('  ' + pad(t, 29) + days.map(d => d[k].toFixed(f).padStart(5)).join(''));
  console.log('DAY BY DAY' + ' '.repeat(21) + days.map((_, d) => String(d + 1).padStart(5)).join('')); row('biggest swing in win chance', 0); row('troops lost', 1); row('buildings taken off rivals', 2, 1); row('wars that got this far', 3);
  const c = [0, 1, 2].map(i => M.mean(R.map(r => r.crates[i]))), h = M.honest(R).map(b => b ? `${b[0].toFixed(0)}% → ${b[1].toFixed(0)}%` : '-');
  console.log(`  crates ${c[0].toFixed(0)} a war, ${(100 * c[2] / c[0]).toFixed(0)}% fought over, ${(100 * c[1] / c[0]).toFixed(0)}% opened | win chances, said → came true: ${h.join(', ')}`);
}
function versus(A, B, { n, level }, names) {
  const a = M.measure(A), b = M.measure(B), ci = M.bootstrap([A, B], ([x, y]) => { const p = M.measure(x, a.W).v, q = M.measure(y, b.W).v; return Object.fromEntries(Object.keys(p).map(k => [k, q[k] - p[k]])); }); let group;
  console.log(`\n${n} players, ${level}, the same ${A.length} maps under both rules\n  before: ${names[0]}\n  after:  ${names[1]}\n${' '.repeat(33)}before   after    change could be   aim`);
  for (const m of M.MEASURES) if (m.id in a.v) { if (m.group !== group) console.log((group = m.group).toUpperCase()); const w = m.want(n), x = a.v[m.id], y = b.v[m.id], [lo, hi] = ci[m.id], off = v => Math.max(w[0] - v, v - w[1], 0), clear = lo > 0 || hi < 0, sign = v => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), m.unit);
    const good = m.goal ? Math.sign(y - x) === m.goal : off(y) < off(x) ? true : off(y) > off(x) ? false : null;
    console.log(` ${!clear ? 'same?  ' : good === null ? 'moved  ' : good ? 'BETTER ' : 'WORSE  '}${pad(m.name, 25)}${pad(num(x, m.unit), 9)}${pad(num(y, m.unit), 9)}${pad(`${sign(lo)} to ${sign(hi)}`, 18)}${aim(w, m.unit)}`); }
  console.log('  same?: the wars played cannot tell a change from luck. With this many measures, expect one false BETTER or WORSE in every two reports.');
}
// Suites that pit ways of playing against each other. 1.0 is an even share of the wins.
const FAIR = { skill: { hard: [1.3, 2.5] }, styles: { rusher: [0.6, 1.5], turtle: [0.2, 0.9], builder: [0.6, 1.5], scavenger: [0.6, 1.5] }, cards: { barracks: [0.6, 1.5], castle: [0.6, 1.5], wall: [0.6, 1.5], strike: [0.6, 1.5] } };
const fairOf = (suite, n) => suite === 'skill' && n < 4 ? { hard: n < 3 ? [1.2, 1.6] : [1.25, 2.1] } : FAIR[suite];
function contest(R, { n, level, suite }, name) {
  console.log(`\n${suite}, ${n} players, ${level}, ${R.length} wars, ${name}${' '.repeat(6)}wins   could be     aim (an even share is ${(100 / n).toFixed(0)}%)`); const done = R.filter(r => r.over !== null);
  for (const [k, w] of Object.entries(fairOf(suite, n))) { const won = done.filter(r => r.seats[r.over] === k).length, v = 100 * won / done.length, ci = M.share(won, done.length), want = w.map(x => x * 100 / n); console.log(` ${verdict(v, ci, want)}${pad(k, 24)}${pad(num(v, '%'), 7)}${pad(range(ci, '%'), 13)}${range(want, '%')}`); }
}
function shapes(R) { const by = {}; for (const r of R) (by[r.place[0]] ||= []).push(r); console.log('BY KIND OF MAP (median minutes, seconds between neighbours, wars)'); for (const [k, a] of Object.entries(by).sort()) console.log(`  ${pad(k, 12)}${M.at(a.map(r => r.min), 0.5).toFixed(1).padStart(5)}${M.at(a.map(r => r.walk), 0.5).toFixed(0).padStart(6)}${String(a.length).padStart(5)}`); }

// ---- real wars ---------------------------------------------------------------------
// One row of the stats table as a record like those above, seen at each dawn only, with the person who sent it in seat 0.
function lived(q) {
  const n = q.rivals + 1, samples = []; for (const line of (q.story || '').split(';')) { const v = line.split(',').flatMap(p => p.split('.').map(x => parseInt(x, 36))); if (v.length === n * 4 && v.every(Number.isFinite)) samples.push(v); else if (samples.length) samples.push(samples.at(-1)); } // a dawn missed, or cut short
  const out = Array(n).fill(null); if (!q.won) out[0] = q.seconds; return { n, step: M.DAY, seed: 0, walk: 0, samples, over: q.won ? 0 : n === 2 ? 1 : null, min: q.seconds / 60, out, q };
}
async function real(rows, { level = 'normal' }) {
  rows = (Array.isArray(rows) && rows[0]?.results || rows).filter(q => q.mode === 'solo' && q.level === level && q.seconds > 0);
  for (const n of [2, 3, 4, 5, 6, 7, 8]) {
    const all = rows.filter(q => q.rivals === n - 1), R = all.filter(q => q.ended !== null).map(lived), left = all.filter(q => q.ended === null); if (!all.length) continue;
    const [sim] = await wars([{ rules: rulesOf({}), n, N: WARS[n], level }]), W = M.learn(sim), S = R.map(r => M.story(r, W)), won = R.map((r, i) => [r, S[i]]).filter(([r]) => r.q.won), lost = R.map((r, i) => [r, S[i]]).filter(([r]) => !r.q.won), want = id => M.MEASURES.find(m => m.id === id).want(n);
    const line = (name, list, unit, aims, of = M.mean) => { if (!list.length) return console.log(`        ${pad(name, 32)}-`); const v = of(list), a = M.bootstrap([list], ([x]) => ({ v: of(x) })).v; console.log(` ${aims ? list.length < 12 ? 'few?  ' : verdict(v, a, aims) : '      '} ${pad(name, 32)}${pad(num(v, unit), 9)}${pad(range(a, unit), 14)}${pad(aims ? aim(aims, unit) : '', 16)}${list.length}`); }, pc = f => a => a.map(x => 100 * f(x));
    console.log(`\n${n} players, ${level}, real solo wars: ${won.length} won, ${lost.length} lost, ${left.length} left unfinished\n${' '.repeat(40)}now      could be      aim             from`);
    line('Typical war (won)', won.map(([r]) => r.min), 'min', want('length'), a => M.at(a, 0.5)); line('Long war (won, 1 in 10)', won.map(([r]) => r.min), 'min', want('tail'), a => M.at(a, 0.9)); line('Real minutes spent on a war', R.map(r => r.q.played / 60), 'min', null, a => M.at(a, 0.5));
    line('In doubt (won)', pc(([, q]) => q.doubt)(won), '%', want('doubt')); line('Days with a twist', S.flatMap(q => q.swings).map(v => 100 * (v >= M.twist(n))), '%', want('twists')); line('Comebacks (won)', pc(([, q]) => +q.back)(won), '%', want('back'));
    line('Dead air', R.map(r => 100 * r.q.quiet / r.q.seconds), '%', want('quiet')); line('Hopeless (lost)', lost.map(([, q]) => q.lost[0]), 's', want('lost')); if (n > 2) line('Out before Day 4', R.map(r => 100 * (!r.q.won && r.q.seconds < 3 * M.DAY)), '%', want('early'));
    line('Won', R.map(r => 100 * r.q.won), '%'); line('Conceded', R.map(r => 100 * r.q.gave), '%'); line('Left unfinished', all.map(q => 100 * (q.ended === null)), '%'); line('Day they left on', left.map(q => q.seconds / M.DAY + 1), '', null, a => M.at(a, 0.5));
    const took = {}; for (const r of R) for (const p of (r.q.picks || '').match(/../g) || []) for (const [i, k] of [...p].entries()) { const c = took[k] ||= [0, 0]; c[1]++; c[0] += !i; } // how often a card is taken when offered
    console.log(`        cards taken when offered: ${Object.entries({ b: 'barracks', c: 'castle', w: 'walls', s: 'airstrike' }).map(([k, name]) => `${name} ${took[k] ? Math.round(100 * took[k][0] / took[k][1]) + '%' : '-'}`).join(', ')}`);
  }
  if (!rows.length) console.log(`no real solo wars on ${level} with the newer numbers in that file`);
}

// ---- the lab tests itself ---------------------------------------------------------
async function check() {
  const ok = (v, t) => { console.log(v ? 'ok  ' : 'FAIL', 'lab:', t); if (!v) process.exitCode = 1; }, near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
  const war = (rows, o = {}) => ({ n: rows[0].length, over: 0, min: rows.length * 5 / 60, walk: 20, seed: 1, out: rows[0].map(() => null), quiet: rows[0].map(() => 0), days: [], crates: [0, 0, 0], samples: rows.map(r => r.flatMap(t => [t, t ? 1 : 0, 0, 0])), ...o }), W = [1, 0, 0], times = (k, r) => Array(k).fill(r);
  ok(near(M.chances(war([[26, 6]]), W)[1][0], 0.75), 'three times the troops is a 75% chance when that is all that counts');
  const calm = M.story(war(times(36, [96, 6])), W), late = M.story(war([...times(27, [6, 36]), ...times(9, [96, 6])]), W);
  ok(calm.leads === 0 && calm.back === false && near(calm.doubt, 5 / 180), 'a war led from start to end is never in doubt'); ok(late.leads === 1 && late.back === true && near(late.doubt, 140 / 180), 'a late turn counts as a comeback, in doubt until then');
  ok(calm.swings.length === 4 && calm.swings[0] > 0.3 && calm.swings[1] === 0 && late.swings[3] > 0.5, 'swings are counted by the day'); ok(calm.lost[0] === 175 && late.lost[0] === 40, 'time without hope runs from the last moment there was some'); // a tenth is the limit for two players
  const next = (() => { let a = 5; return () => (a = a * 16807 % 2147483647) / 2147483647; })(), made = Array.from({ length: 400 }, () => { const t = [5 + next() * 60, 5 + next() * 60], p = (t[0] + 4) ** 2 / ((t[0] + 4) ** 2 + (t[1] + 4) ** 2); return war(times(4, t), { over: next() < p ? 0 : 1 }); }), w = M.learn(made);
  ok(Math.abs(w[0] - 2) < 0.4, `win chances are learnt from results (${w[0].toFixed(2)}, should be about 2)`); ok(M.honest(made).every(b => !b || Math.abs(b[0] - b[1]) < 8), 'and what they promise comes true');
  ok(M.luck([25, 25, 25, 25]) > 0.9 && M.luck([60, 10, 15, 15]) < 0.01, 'an unfair seat is told from luck'); ok(M.share(12, 48)[0] < 15 && M.share(12, 48)[1] > 37, 'few wars give a wide range');
  const seen = lived({ rivals: 1, won: 0, seconds: 200, story: 'u.1.2.0,c.1.0.0;;5.1.0.0,1a.1.2.1;4' }); ok(seen.samples.length === 4 && seen.samples[0].join() === '30,1,2,0,12,1,0,0' && seen.samples[1] === seen.samples[0] && seen.samples[2][4] === 46 && seen.over === 1 && M.story(seen, W).leads === 1, 'a real war is read from the stats table, gaps and all');
  const now = rulesOf({}), again = rulesOf({ set: 'supply.on=false,final.on=false' }), a = play({ rules: now, n: 2, g: 0, level: 'normal' }), b = play({ rules: again, n: 2, g: 0, level: 'normal' }), c = play({ rules: now, n: 2, g: 0, level: 'normal' });
  ok(JSON.stringify(a) === JSON.stringify(c), 'the same seed gives the same war, whatever was played in between'); ok(b.crates[0] === 0 && a.crates[0] > 0, 'rules can be changed for one side only');
  const [x] = await wars([{ rules: { ...now, dir: now.dir }, n: 2, N: 2, level: 'normal' }], false); ok(JSON.stringify(x[0]) === JSON.stringify(a), 'a war played on another thread, or kept from before, is the same');
  let threw = false; try { rulesOf({ set: 'crown.leed=2' }); } catch { threw = true; } ok(threw, 'a misspelt rule is refused');
}

// ---- the command line ------------------------------------------------------------
(async () => {
  const args = process.argv.slice(2), opt = { level: 'normal' }; let who = [4];
  if (args[0] === 'check') return check();
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (/^[2-8](,[2-8])*$/.test(a)) who = a.split(',').map(Number); else if (a === '--shapes') opt.shapes = true; else if (/^--(wars|level|set|mod|vs|suite|real)$/.test(a) && args[i + 1]) opt[a.slice(2)] = args[++i]; else { console.error(`what is ${a}? See the top of test/lab.js`); process.exit(2); } }
  if (opt.suite && !SUITES[opt.suite] || !['easy', 'normal', 'hard'].includes(opt.level) || opt.wars && !(opt.wars >= 6)) { console.error('see the top of test/lab.js'); process.exit(2); }
  if (opt.real) return real(JSON.parse(fs.readFileSync(opt.real, 'utf8')), opt);
  const after = rulesOf(opt), two = opt.vs || opt.set || opt.mod, before = two ? rulesOf({ ref: opt.vs }) : null; if (opt.suite && SUITES[opt.suite].n) who = [SUITES[opt.suite].n];
  const sets = who.flatMap(n => [before, after].filter(Boolean).map(rules => ({ rules, n, N: +opt.wars || WARS[n], level: opt.level, suite: opt.suite }))), got = await wars(sets);
  if (opt.suite) return sets.forEach((q, i) => contest(got[i], q, q.rules.name));
  who.forEach((n, i) => { if (two) versus(got[2 * i], got[2 * i + 1], sets[2 * i], [before.name, after.name]); else scorecard(got[i], sets[i]); if (opt.shapes) shapes(got[two ? 2 * i + 1 : i]); });
})().catch(e => { console.error(e.message); process.exit(1); });
