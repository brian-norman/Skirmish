// Is it short, dramatic and fair? Plays computer wars and judges them by the measures in metrics.js (how to decide: .claude/rules/measuring.md).
//   node test/lab.js                        scorecard for four players
//   node test/lab.js 2,3,6 --wars 60        other numbers of players, and how many wars of each
//   node test/lab.js --set crown.lead=1.1   today's game against the same wars with another rule value
//   node test/lab.js --mod idea.mjs         or with a rule that does not exist yet: export default (Sim, AI) => ({ start(s), tick(s), strategies: [] })
//   node test/lab.js --vs origin/main              the files as they are now against another commit
//   node test/lab.js --suite skill          one hard computer among normal ones. Also: styles, cards
//   node test/lab.js 2,4 --suite strategies every plan in strategies.js against every other: how many are worth playing? --wars is per pair in a duel,
//                                           tables in all with more players. --only a,b shows just these, and works with --set, --mod and --vs like the scorecard
//   node test/lab.js --shape mere           only one shape of map (SHAPES in sim.ts), with any of the above
//   node test/lab.js --real wars.json       real wars, from the stats database, by the same measures. The end of worker/queries.sql says how to get the file
//   node test/lab.js check                  tests of the lab itself (part of npm test)
// Also --level easy|normal|hard and --shapes (length by kind of map). Wars already played with the same rules are kept in test/.lab,
// so asking again is free, and asking for more wars only plays the new ones.
import fs from 'node:fs';
import path from 'node:path';
import cp from 'node:child_process';
import crypto from 'node:crypto';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import * as M from './metrics.js';
import * as P from './strategies.js';
import os from 'node:os';
import { load, loadScript, put, sourcesOf } from './versions.js';

const HOME = path.join(import.meta.dirname, '.lab');
const CAP = 25;
const FORM = 2; // FORM: raise it when the records change
const WARS = { 2: 96, 3: 60, 4: 48, 5: 36, 6: 24, 7: 16, 8: 12 };
// Ways to play, laid over the normal computer. One of each sits at every table, in turn on every seat.
const SUITES = {
  skill: { seats: (n, g) => Array.from({ length: n }, (_, i) => (i === g % n ? 'hard' : null)) },
  styles: {
    n: 4,
    seats: (n, g) =>
      Array.from({ length: n }, (_, i) => ['rusher', 'turtle', 'builder', 'scavenger'][(i + g) % 4]),
  },
  strategies: {}, // who sits where is in `tables`
  cards: {
    n: 4,
    seats: (n, g) =>
      Array.from({ length: n }, (_, i) => ['barracks', 'castle', 'wall', 'strike'][(i + g) % 4]),
  },
};
const minds = (AI) => ({
  hard: AI.LEVELS.hard,
  rusher: { firstRaid: 0, nerve: 1.1, guard: 2, share: 0.95, loot: 0.3 }, // attacks at once, with nearly everyone
  turtle: { firstRaid: 4, nerve: 3, guard: 18, loot: 0.3, want: { castle: 0.9, wall: 0.9 } }, // sits behind walls
  builder: { firstRaid: 2, nerve: 1.8, guard: 7, loot: 0.3, want: { barracks: 2 } }, // grows first, fights later
  scavenger: { nerve: 1.8, guard: 4, loot: 1, want: { strike: 1 } }, // lives off crates
  ...Object.fromEntries(['barracks', 'castle', 'wall', 'strike'].map((k) => [k, { want: { [k]: 9 } }])), // always takes this card when it is dealt
});

// ---- playing one war ---------------------------------------------------------
const loaded = new Map();
function gameOf(rules) {
  // a copy of the game to itself, so two sets of rules can never leak into each other. `posts`: normal's limit on barracks is not for those laid over it
  if (loaded.has(rules.key)) return loaded.get(rules.key);
  const Sim = load(rules.dir, 'sim');
  const AI = load(rules.dir, 'ai');
  for (const [k, v] of rules.set) {
    const q = k.split('.');
    const last = q.pop();
    q.reduce((o, x) => o[x], Sim.RULES)[last] = v;
  }
  for (const [k, m] of Object.entries(minds(AI))) AI.MINDS[k] = { posts: undefined, ...m };
  const mod = rules.mod ? loadScript(rules.mod)(Sim, AI) : {};
  const g = {
    Sim,
    AI,
    mod,
    plans: Object.fromEntries(P.playable(Sim.RULES, mod.strategies).map((c) => [c.id, c])),
  };
  for (const k in g.plans) AI.MINDS['~' + k] = { posts: undefined, ...g.plans[k].mind };
  loaded.set(rules.key, g);
  return g;
}
function play({ rules, n, g, level, suite, table, key }) {
  const { Sim, AI, mod, plans } = gameOf(rules);
  const seed = 500 + g * 31;
  const s = Sim.create({ players: n, seed, human: false, shape: rules.shape });
  const seats = table || (suite ? SUITES[suite].seats(n, g) : null);
  const dt = 1 / 30;
  const r = {
    g,
    n,
    seed,
    place: s.place,
    seats,
    over: null,
    min: 0,
    walk: 0,
    samples: [],
    out: Array(n).fill(null),
    quiet: Array(n).fill(0),
    days: [],
    crates: [0, 0, 0],
  };
  const last = Array(n).fill(0);
  const hot = new Set();
  if (seats) {
    seats.forEach((m, i) => {
      if (m) s.players[i].mind = table ? '~' + m : m;
    });
  }
  const crew = table
    ? table.map((k, i) => ({ c: plans[k], k: P.kit(Sim, s, s.players[i]), mem: {}, wait: 1 + i / n }))
    : [];
  const eyes = P.watcher(Sim, s);
  const homes = s.structs.filter((b) => b.k === 'base');
  r.walk =
    Math.round(
      (M.mean(
        homes.map((b) =>
          Math.min(...homes.filter((q) => q !== b).map((q) => Sim.quickest(s, b.x, b.y, q.x, q.y).cost)),
        ),
      ) /
        Sim.RULES.troop.speed) *
        10,
    ) / 10;
  mod.start?.(s);
  const quiet = (o, t) => {
    const gap = t - last[o];
    if (gap >= 15) r.quiet[o] += gap;
    last[o] = t;
  };
  const met = (o) => {
    if (o >= 0 && r.out[o] === null) quiet(o, s.t);
  }; // 15 s without anything happening to someone is dead air
  while (s.over === null && s.day < CAP) {
    Sim.step(s, dt);
    const kept = [];
    for (const w of crew) {
      if (w.k.me.alive && s.over === null) {
        const { c, k, mem } = w;
        const p = k.me;
        if (p.offer && c.pick) Sim.choose(s, p.id, c.pick(k));
        if ((w.wait -= dt) <= 0) {
          w.wait = AI.LEVELS[level].think * (0.8 + Sim.rnd(s) * 0.4);
          c.plan?.(k, mem);
        }
        for (const x of c.keeps || []) {
          kept.push([p, x, p.inv[x]]);
          p.inv[x] = 0;
        }
      }
    } // out of the computer's sight for a moment
    AI.step(s, dt, level);
    for (const [p, x, v] of kept) p.inv[x] += v;
    mod.tick?.(s);
    const day = (r.days[s.day] ||= [0, 0]); // deaths, buildings taken off a rival
    for (const e of s.ev) {
      eyes.event(e);
      if (e.k === 'duel') {
        met(e.a[0]);
        met(e.b[0]);
      } else if (e.k === 'die') {
        met(e.o);
        day[0]++;
      } else if (e.k === 'take') {
        met(e.o);
        met(e.was);
        if (e.was >= 0) day[1]++;
      } else if (e.k === 'open') {
        met(e.o);
        met(e.from);
        r.crates[1]++;
      } else if (e.k === 'drop') r.crates[0]++;
      else if (e.k === 'out') {
        quiet(e.who, s.t);
        r.out[e.who] = Math.round(s.t * 10) / 10;
      }
    }
    s.ev.length = 0;
    for (const d of s.drops) {
      if (d.mixed && !hot.has(d.id)) {
        hot.add(d.id);
        r.crates[2]++;
      }
    }
    if (s.n % (30 * M.STEP) === 0) {
      eyes.look();
      const v = Array(n * 4).fill(0);
      for (const t of s.troops) v[t.o * 4]++;
      for (const b of s.structs) {
        if (b.o >= 0) v[b.o * 4 + (b.k === 'base' ? 1 : b.k === 'barracks' ? 2 : 3)]++;
      }
      r.samples.push(v);
    }
  }
  s.players.forEach((p) => {
    if (p.alive) quiet(p.id, s.t);
  });
  r.over = s.over;
  r.min = Math.round(s.t / 0.6) / 100;
  if (table) return { key, g, n, seats: table, over: r.over, min: r.min, did: eyes.done() };
  r.did = eyes.done();
  return r;
}
if (!isMainThread) parentPort.on('message', (job) => parentPort.postMessage(play(job)));

// ---- which rules, and the wars already played with them ---------------------------
const hash = (...a) => crypto.createHash('sha256').update(a.join('\0')).digest('hex').slice(0, 12);
function rulesOf({ ref = null, set = '', mod = null, shape = null }) {
  const files = sourcesOf(ref, ['sim', 'ai']);
  const [sim, ai] = files.map(({ text }) => text);
  const pairs = set
    .split(',')
    .filter(Boolean)
    .map((kv) => {
      const [k, v] = kv.split('=');
      return [k.trim(), JSON.parse(v)];
    });
  const file = mod && path.resolve(mod);
  const key = hash(
    FORM,
    sim,
    ai,
    JSON.stringify(pairs),
    file ? fs.readFileSync(file, 'utf8') : '',
    String(play),
    String(minds),
    shape || '',
  );
  const dir = path.join(HOME, key);
  put(files, dir);
  if (!load(dir, 'ai').MINDS) {
    throw new Error(
      `${ref || 'this game'} is too old to compare with. If you meant the latest main, use origin/main`,
    );
  }
  const Sim = load(dir, 'sim');
  for (const [k] of pairs) {
    if (k.split('.').reduce((o, x) => o?.[x], Sim.RULES) === undefined) {
      throw new Error(`no rule called ${k}`);
    }
  }
  return {
    key,
    dir,
    shape,
    set: pairs,
    mod: file,
    name: [ref || 'now', set, mod && path.basename(mod), shape && 'only ' + shape]
      .filter(Boolean)
      .join(' + '),
  };
}
// Who meets whom. A table is known by its key, made of its players and what their scripts say, so a new or changed strategy only costs the wars it is in.
const sign = (c) =>
  hash(
    JSON.stringify([c.mind, c.keeps]),
    String(c.plan),
    String(c.pick),
    String(P.kit),
    String(P.watcher),
  ).slice(0, 6);
const first = (list, g, k) =>
  [...list]
    .sort((a, b) => {
      const x = hash(a.id, g);
      const y = hash(b.id, g);
      return x < y ? -1 : x > y ? 1 : 0;
    })
    .slice(0, k);
const fits = (rules, n) => Object.values(gameOf(rules).plans).filter((c) => n >= (c.from || 2)); // the plans there are for so many players
function tables(rules, n, N, only) {
  const all = fits(rules, n);
  const real = all.filter((c) => !c.meant);
  const out = [];
  const add = (g, seats, control) =>
    out.push({
      g,
      table: seats.map((c) => c.id),
      control,
      key: [g, ...seats.map((c) => c.id + sign(c))].join(' '),
    });
  const want = (...c) => !only || c.some((x) => only.includes(x.id));
  if (n === 2) {
    all.forEach((a, i) => {
      for (const b of all.slice(0, i)) {
        if (want(a, b) && !(a.meant && b.meant)) {
          const control = !!(a.meant || b.meant);
          for (let g = 0; g < (control ? Math.ceil(N / 4) * 2 : N); g++) {
            add(g >> 1, g % 2 ? [a, b] : [b, a], control);
          }
        }
      }
    });
  } // each map twice, with seats changed
  else {
    for (let g = 0; g < N; g++) add(g, first(real, g, n));
    for (const c of all) {
      if (c.meant) {
        for (let g = 0; g < Math.ceil(N / 6); g++) {
          const t = first(real, g, n - 1);
          t.splice(g % n, 0, c);
          add(g, t, true);
        }
      }
    }
  } // drawn by lot, so that adding a strategy leaves most tables as they were
  return out;
}
async function wars(sets, note = true) {
  // sets: [{ rules, n, N, level, suite, jobs }] to lists of records, in the order of their seeds
  const todo = [];
  const lists = sets.map((q) => {
    const file = path.join(
      q.rules.dir,
      `${q.n}-${q.level}-${q.suite || 'plain'}-${q.jobs ? 'tables' : hash(q.suite ? String(SUITES[q.suite].seats) : '')}.jsonl`,
    );
    const have = new Map();
    if (fs.existsSync(file)) {
      for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
        try {
          const r = JSON.parse(l);
          have.set(r.key ?? r.g, r);
        } catch {}
      }
    } // the last line may be half written
    for (const j of (q.jobs ||= Array.from({ length: q.N }, (_, g) => ({ g })))) {
      if (!have.has(j.key ?? j.g)) todo.push({ ...j, q, file, have });
    }
    return { q, have };
  });
  todo.sort((a, b) => b.q.n - a.q.n || a.g - b.g);
  const all = todo.length;
  const t0 = Date.now(); // the longest first, so that no core sits idle at the end
  if (all) {
    await new Promise((done, fail) => {
      let left = all;
      for (let i = 0; i < Math.min(all, os.availableParallelism()); i++) {
        const w = new Worker(import.meta.filename);
        let job;
        const next = () => {
          job = todo.shift();
          if (!job) return w.terminate();
          w.postMessage({
            rules: job.q.rules,
            n: job.q.n,
            g: job.g,
            level: job.q.level,
            suite: job.q.suite,
            table: job.table,
            key: job.key,
          });
        };
        w.on('message', (r) => {
          job.have.set(r.key ?? r.g, r);
          fs.appendFileSync(job.file, '\n' + JSON.stringify(r));
          if (note && process.stderr.isTTY) process.stderr.write(`\r${all - left + 1}/${all} wars `);
          if (!--left) done();
          next();
        });
        w.on('error', fail);
        next();
      }
    });
  }
  if (all && note) console.error(`\rplayed ${all} wars in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  return lists.map(({ q, have }) => q.jobs.map((j) => have.get(j.key ?? j.g)));
}

// ---- reports -------------------------------------------------------------------
const num = (v, u) =>
  !Number.isFinite(v)
    ? '-'
    : (u === '%' || u === 's' ? v.toFixed(0) : v.toFixed(u === 'x' ? 2 : 1)) +
      (u === '%' ? '%' : u === 's' ? ' s' : u === 'x' ? '×' : '');
const pad = (t, k) => String(t).padEnd(k);
const range = ([a, b], u) => `${num(a, u).replace(/[%×]| s$/, '')}–${num(b, u)}`;
const aim = ([a, b], u) =>
  a <= 0 ? `at most ${num(b, u)}` : b >= 99 ? `at least ${num(a, u)}` : range([a, b], u);
const inside = (v, [a, b]) => v >= a && v <= b;
const verdict = (v, ci, want) =>
  inside(v, want)
    ? inside(ci[0], want) && inside(ci[1], want)
      ? 'ok    '
      : 'ok?   '
    : ci[1] < want[0] || ci[0] > want[1]
      ? 'MISS  '
      : 'MISS? '; // ?: more wars could change this
function scorecard(R, { n, level }) {
  const { v, S, W } = M.measure(R);
  const ci = M.bootstrap([R], ([a]) => M.measure(a, W).v);
  let group;
  console.log(`\n${n} players, ${level}, ${R.length} wars${' '.repeat(12)}now    could be       aim`);
  for (const m of M.MEASURES) {
    if (m.id in v) {
      if (m.group !== group) console.log((group = m.group).toUpperCase());
      const w = m.want(n);
      console.log(
        ` ${verdict(v[m.id], ci[m.id], w)}${pad(m.name, 24)}${pad(num(v[m.id], m.unit), 9)}${pad(range(ci[m.id], m.unit), 13)}${aim(w, m.unit)}`,
      );
    }
  }
  const wins = Array(n).fill(0);
  for (const r of R) if (r.over !== null) wins[r.over]++;
  const p = M.luck(wins);
  console.log(
    ` ${p < 0.01 ? 'MISS  ' : p < 0.05 ? 'ok?   ' : 'ok    '}${pad('Seats', 24)}wins by seat ${wins.join(' ')}: luck alone is this uneven ${Math.round(p * 100)}% of the time (aim: over 1%)`,
  );
  const days = [...Array(10).keys()]
    .map((d) => {
      const a = S.map((q) => q.swings[d]).filter((x) => x !== undefined);
      const b = R.map((r) => r.days[d]).filter((_, i) => S[i].swings[d] !== undefined);
      return a.length >= Math.max(4, R.length / 6)
        ? [100 * M.mean(a), M.mean(b.map((x) => x?.[0] || 0)), M.mean(b.map((x) => x?.[1] || 0)), a.length]
        : null;
    })
    .filter(Boolean);
  const row = (t, k, f = 0) =>
    console.log('  ' + pad(t, 29) + days.map((d) => d[k].toFixed(f).padStart(5)).join(''));
  console.log('DAY BY DAY' + ' '.repeat(21) + days.map((_, d) => String(d + 1).padStart(5)).join(''));
  row('biggest swing in win chance', 0);
  row('troops lost', 1);
  row('buildings taken off rivals', 2, 1);
  row('wars that got this far', 3);
  const c = [0, 1, 2].map((i) => M.mean(R.map((r) => r.crates[i])));
  const h = M.honest(R).map((b) => (b ? `${b[0].toFixed(0)}% → ${b[1].toFixed(0)}%` : '-'));
  console.log(
    `  crates ${c[0].toFixed(0)} a war, ${((100 * c[2]) / c[0]).toFixed(0)}% fought over, ${((100 * c[1]) / c[0]).toFixed(0)}% opened | win chances, said → came true: ${h.join(', ')}`,
  );
}
function versus(A, B, { n, level }, names) {
  const a = M.measure(A);
  const b = M.measure(B);
  const ci = M.bootstrap([A, B], ([x, y]) => {
    const p = M.measure(x, a.W).v;
    const q = M.measure(y, b.W).v;
    return Object.fromEntries(Object.keys(p).map((k) => [k, q[k] - p[k]]));
  });
  let group;
  console.log(
    `\n${n} players, ${level}, the same ${A.length} maps under both rules\n  before: ${names[0]}\n  after:  ${names[1]}\n${' '.repeat(33)}before   after    change could be   aim`,
  );
  for (const m of M.MEASURES) {
    if (m.id in a.v) {
      if (m.group !== group) console.log((group = m.group).toUpperCase());
      const w = m.want(n);
      const x = a.v[m.id];
      const y = b.v[m.id];
      const [lo, hi] = ci[m.id];
      const off = (v) => Math.max(w[0] - v, v - w[1], 0);
      const clear = lo > 0 || hi < 0;
      const sign = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), m.unit);
      const good = m.goal
        ? Math.sign(y - x) === m.goal
        : off(y) < off(x)
          ? true
          : off(y) > off(x)
            ? false
            : null;
      console.log(
        ` ${!clear ? 'same?  ' : good === null ? 'moved  ' : good ? 'BETTER ' : 'WORSE  '}${pad(m.name, 25)}${pad(num(x, m.unit), 9)}${pad(num(y, m.unit), 9)}${pad(`${sign(lo)} to ${sign(hi)}`, 18)}${aim(w, m.unit)}`,
      );
    }
  }
  console.log(
    '  same?: the wars played cannot tell a change from luck. With this many measures, expect one false BETTER or WORSE in every two reports.',
  );
}
// Suites that pit ways of playing against each other. 1.0 is an even share of the wins.
// Better play should win more, not always. Sitting still must be the worst style, but not a hopeless one, and every card a real choice.
const FAIR = {
  skill: { hard: [1.3, 2.5] },
  styles: { rusher: [0.6, 1.5], turtle: [0.2, 0.9], builder: [0.6, 1.5], scavenger: [0.6, 1.5] },
  cards: { barracks: [0.6, 1.5], castle: [0.6, 1.5], wall: [0.6, 1.5], strike: [0.6, 1.5] },
};
const fairOf = (suite, n) =>
  suite === 'skill' && n < 4 ? { hard: n < 3 ? [1.2, 1.6] : [1.25, 2.1] } : FAIR[suite];
function contest(R, { n, level, suite }, name) {
  console.log(
    `\n${suite}, ${n} players, ${level}, ${R.length} wars, ${name}${' '.repeat(6)}wins   could be     aim (an even share is ${(100 / n).toFixed(0)}%)`,
  );
  const done = R.filter((r) => r.over !== null);
  for (const [k, w] of Object.entries(fairOf(suite, n))) {
    const won = done.filter((r) => r.seats[r.over] === k).length;
    const v = (100 * won) / done.length;
    const ci = M.share(won, done.length);
    const want = w.map((x) => (x * 100) / n);
    console.log(
      ` ${verdict(v, ci, want)}${pad(k, 24)}${pad(num(v, '%'), 7)}${pad(range(ci, '%'), 13)}${range(want, '%')}`,
    );
  }
}
// ---- strategies ------------------------------------------------------------------
const split = (R, q) => [R.filter((_, i) => !q.jobs[i].control), R.filter((_, i) => q.jobs[i].control)];
const judge = (R, q) => {
  const ids = fits(q.rules, q.n)
    .filter((c) => !c.meant)
    .map((c) => c.id);
  const F = M.field(R, ids);
  return F;
};
// How each plan was really played, averaged over its wars.
function played(R) {
  const got = {};
  for (const r of R) r.seats.forEach((k, i) => (got[k] ||= []).push(r.did[i]));
  return Object.fromEntries(
    Object.entries(got).map(([k, a]) => [
      k,
      Object.fromEntries(
        Object.keys(P.TRAITS).map((t) => [t, M.mean(a.map((d) => d[t]).filter((v) => v !== null)) || 0]),
      ),
    ]),
  );
}
function balance(all, q) {
  const { n, level } = q;
  const [R, C] = split(all, q);
  const F = judge(R, q);
  const K = F.ids.length;
  const ci = M.wobble([R], ([r]) => judge(r, q).v, F.v);
  const plans = gameOf(q.rules).plans;
  const pc = (v) => (100 * v) / n;
  console.log(
    `\nstrategies, ${n} players, ${level}, ${all.length} wars, ${q.rules.name}\n${' '.repeat(33)}now      could be      aim`,
  );
  for (const m of M.BALANCE) {
    if (m.id in F.v) {
      const w = m.want(n, K);
      const c = ci[m.id].map((v) =>
        m.id === 'viable' || m.id === 'real'
          ? Math.min(K, Math.max(1, v))
          : Math.max(m.id === 'top' ? 1 : 0, v),
      );
      const u = m.id === 'viable' ? 's' : m.unit;
      const show = (v, u = m.unit) => (m.id === 'viable' ? String(Math.round(v)) : num(v, u));
      console.log(
        ` ${verdict(F.v[m.id], c, w)}${pad(m.name, 26)}${pad(show(F.v[m.id]) + (u === 's' || m.id === 'real' ? ` of ${K}` : ''), 11)}${pad(`${show(c[0], '')}–${show(c[1])}`, 14)}${aim(w, m.unit)}`,
      );
    }
  }
  const [lo, hi] = [F.lo, F.hi].map(pc);
  const order = F.ids.map((_, i) => i).sort((a, b) => F.worth[b] - F.worth[a]);
  console.log(
    `\n${' '.repeat(18)}wins against     could be   once people     so picked   ${n === 2 ? 'clearly loses to' : ''}\n${' '.repeat(18)}everyone alike              play what works by          (viable: ${num(lo, '%')} or more there, too strong: over ${num(hi, '%')} against the others; even: ${num(100 / n, '%')})`,
  );
  for (const i of order) {
    const v = pc(F.worth[i]);
    const foes =
      n === 2
        ? F.ids
            .map((k, j) => [k, F.beat[j][i], F.met[j][i]])
            .filter(([, w, N]) => N && M.share(w, N)[0] > 50)
            .sort((a, b) => b[1] / b[2] - a[1] / a[2])
            .map(([k, w, N]) => `${k} ${Math.round((100 * w) / N)}%`)
            .slice(0, 4)
            .join(', ') || '-'
        : '';
    console.log(
      ` ${v < lo ? 'WEAK  ' : pc(F.rest[i]) > hi ? 'STRONG' : '      '} ${pad(F.ids[i], 13)}${pad(num(pc(F.share[i]), '%'), 13)}${pad(F.sat[i] ? range(M.share(F.won[i], F.sat[i]), '%') : '-', 11)}${pad(num(v, '%'), 16)}${pad(num(100 * F.mix[i], '%'), 12)}${foes}`,
    );
  }
  for (const c of Object.values(plans)) {
    if (c.meant) {
      const a = C.filter((r) => r.over !== null && r.seats.includes(c.id));
      const w = a.filter((r) => r.seats[r.over] === c.id).length;
      const want = c.meant.map(pc);
      if (a.length) {
        console.log(
          ` ${verdict(pc((n * w) / a.length), M.share(w, a.length), want)} ${pad(c.id, 13)}${pad(num((100 * w) / a.length, '%'), 13)}${pad(range(M.share(w, a.length), '%'), 11)}a control, should win ${aim(want, '%')}`,
        );
      }
    }
  }
  if (n === 2) {
    console.log(
      `\nWHO BEATS WHOM (% of duels the one on the left won)\n${' '.repeat(14)}${order.map((i) => F.ids[i].slice(0, 5).padStart(6)).join('')}`,
    );
    for (const i of order) {
      console.log(
        `  ${pad(F.ids[i], 12)}${order.map((j) => (i === j || !F.met[i][j] ? '·' : Math.round((100 * F.beat[i][j]) / F.met[i][j]) + '').padStart(6)).join('')}`,
      );
    }
  }
  acts(
    played(R),
    plans,
    order.map((i) => F.ids[i]),
  );
}
// Is each script what its words say, and is it a plan of its own?
function doubts(did, plans) {
  const ids = Object.keys(did);
  const out = [];
  const { gap } = M.apart(did);
  for (const k of ids) {
    for (const t of [plans[k].shows].flat().filter(Boolean)) {
      const low = t[0] === '-';
      const id = t.replace('-', '');
      const v = did[k][id];
      const m = M.mean(ids.map((x) => did[x][id]));
      if (low ? v > m * 0.85 : v < m * 1.15 || v === 0) {
        out.push(
          `${k} should have ${low ? 'less' : 'more'} "${P.TRAITS[id]}" than the others (${v.toFixed(2)}, average ${m.toFixed(2)}): so far its script hardly does what its words say`,
        );
      }
    }
  }
  ids.forEach((a, i) => {
    for (const b of ids.slice(0, i)) {
      if (gap(a, b) < 0.45) {
        out.push(
          `${b} and ${a} are played almost alike (${gap(a, b).toFixed(2)}): they may be one strategy, counted twice`,
        );
      }
    }
  });
  return out;
}
function acts(did, plans, ids) {
  const T = Object.entries(P.TRAITS);
  console.log(
    `\nWHAT THEY DID (${T.map(([, name], i) => `${String.fromCharCode(97 + i)}: ${name}`).join(', ')})\n${' '.repeat(14)}${T.map((_, i) => String.fromCharCode(97 + i).padStart(6)).join('')}`,
  );
  for (const k of ids) {
    if (did[k]) {
      console.log(
        `  ${pad(k, 12)}${T.map(([t]) => did[k][t].toFixed(did[k][t] < 10 ? 2 : 0).padStart(6)).join('')}`,
      );
    }
  }
  for (const d of doubts(did, plans)) console.log(`  note: ${d}`);
}
function rebalance(A, B, p, q) {
  // the same under two sets of rules, which may allow different strategies
  const [a, b] = [split(A, p)[0], split(B, q)[0]];
  const x = judge(a, p);
  const y = judge(b, q);
  const less = (u, v) => ({
    ...Object.fromEntries(Object.keys(u.v).map((k) => [k, v.v[k] - u.v[k]])),
    ...Object.fromEntries(
      u.ids
        .filter((k) => v.ids.includes(k))
        .map((k) => ['_' + k, (100 / q.n) * (v.worth[v.ids.indexOf(k)] - u.worth[u.ids.indexOf(k)])]),
    ),
  });
  const real = less(x, y);
  const ci = M.wobble([a, b], ([r, s]) => less(judge(r, p), judge(s, q)), real, false);
  const word = (c, g) =>
    c[0] > 0 || c[1] < 0 ? ((c[0] > 0 ? 1 : -1) === g ? 'BETTER ' : 'WORSE  ') : 'same?  ';
  const plus = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
  console.log(
    `\nstrategies, ${q.n} players, ${q.level}, ${A.length} and ${B.length} wars\n  before: ${p.rules.name}\n  after:  ${q.rules.name}\n${' '.repeat(35)}before     after      change could be`,
  );
  for (const m of M.BALANCE) {
    if (m.id in x.v) {
      const of = (F) => (m.id === 'viable' || m.id === 'real' ? ` of ${F.ids.length}` : '');
      const show = (v) => (m.id === 'viable' ? String(v) : num(v, m.unit));
      console.log(
        ` ${word(ci[m.id], m.goal)}${pad(m.name, 27)}${pad(show(x.v[m.id]) + of(x), 11)}${pad(show(y.v[m.id]) + of(y), 11)}${m.unit === 'x' ? ci[m.id].map((v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2)).join(' to ') : ci[m.id].map(plus).join(' to ')}`,
      );
    }
  }
  console.log(
    `\n${' '.repeat(16)}wins once people play what works (viable: ${num((100 * y.lo) / q.n, '%')} to ${num((100 * y.hi) / q.n, '%')})`,
  );
  const val = (F, k) => (F.ids.includes(k) ? (100 / q.n) * F.worth[F.ids.indexOf(k)] : null);
  for (const k of [...new Set([...y.ids, ...x.ids])].sort((s, t) => (val(y, t) ?? -1) - (val(y, s) ?? -1))) {
    const u = val(x, k);
    const v = val(y, k);
    const c = ci['_' + k];
    console.log(
      `  ${pad(k, 14)}${pad(u === null ? 'none' : num(u, '%'), 8)}→ ${pad(v === null ? 'none' : num(v, '%'), 8)}${c ? `${c[0] > 0 || c[1] < 0 ? 'moved ' : 'same? '} ${c.map(plus).join(' to ')}` : u === null ? 'NEW' : 'GONE'}`,
    );
  }
}
// --only: a close look at a few plans while writing them, without playing the rest.
function faces(got, sets, only) {
  sets.forEach((q, i) => {
    for (const k of only) {
      const R = got[i].filter((r) => r.seats.includes(k));
      const by = {};
      if (!R.length) continue;
      for (const r of R) {
        const o = r.seats.find((x) => x !== k);
        const b = (by[o] ||= [0, 0]);
        b[1]++;
        if (r.over !== null && r.seats[r.over] === k) b[0]++;
      }
      console.log(
        `\n${k}, ${q.rules.name}: wins ${Math.round((100 * R.filter((r) => r.over !== null && r.seats[r.over] === k).length) / R.length)}% of ${R.length} duels\n  ${Object.entries(
          by,
        )
          .sort((a, b) => b[1][0] / b[1][1] - a[1][0] / a[1][1])
          .map(([o, [w, N]]) => `${o} ${Math.round((100 * w) / N)}%`)
          .join(', ')}\n  ${Object.entries(played(R)[k])
          .map(([t, v]) => `${P.TRAITS[t]} ${v.toFixed(1)}`)
          .join(', ')}`,
      );
    }
  });
}
function shapes(R) {
  const by = {};
  for (const r of R) (by[r.place[0]] ||= []).push(r);
  console.log('BY KIND OF MAP (median minutes, seconds between neighbours, wars)');
  for (const [k, a] of Object.entries(by).sort()) {
    console.log(
      `  ${pad(k, 12)}${M.at(
        a.map((r) => r.min),
        0.5,
      )
        .toFixed(1)
        .padStart(5)}${M.at(
        a.map((r) => r.walk),
        0.5,
      )
        .toFixed(0)
        .padStart(6)}${String(a.length).padStart(5)}`,
    );
  }
}

// ---- real wars ---------------------------------------------------------------------
// One row of the stats table as a record like those above, seen at each dawn only, with the person who sent it in seat 0.
function lived(q) {
  const n = q.rivals + 1;
  const samples = [];
  for (const line of (q.story || '').split(';')) {
    const v = line.split(',').flatMap((p) => p.split('.').map((x) => parseInt(x, 36)));
    if (v.length === n * 4 && v.every(Number.isFinite)) samples.push(v);
    else if (samples.length) samples.push(samples.at(-1));
  } // a dawn missed, or cut short
  const out = Array(n).fill(null);
  if (!q.won) out[0] = q.seconds;
  return {
    n,
    step: M.DAY,
    seed: 0,
    walk: 0,
    samples,
    over: q.won ? 0 : n === 2 ? 1 : null,
    min: q.seconds / 60,
    out,
    q,
  };
}
async function real(rows, { level = 'normal' }) {
  rows = ((Array.isArray(rows) && rows[0]?.results) || rows).filter(
    (q) => q.mode === 'solo' && q.level === level && q.seconds > 0,
  );
  for (const n of [2, 3, 4, 5, 6, 7, 8]) {
    const all = rows.filter((q) => q.rivals === n - 1);
    const R = all.filter((q) => q.ended !== null).map(lived);
    const left = all.filter((q) => q.ended === null);
    if (!all.length) continue;
    const [sim] = await wars([{ rules: rulesOf({}), n, N: WARS[n], level }]);
    const W = M.learn(sim);
    const S = R.map((r) => M.story(r, W));
    const won = R.map((r, i) => [r, S[i]]).filter(([r]) => r.q.won);
    const lost = R.map((r, i) => [r, S[i]]).filter(([r]) => !r.q.won);
    const want = (id) => M.MEASURES.find((m) => m.id === id).want(n);
    const line = (name, list, unit, aims, of = M.mean) => {
      if (!list.length) return console.log(`        ${pad(name, 32)}-`);
      const v = of(list);
      const a = M.bootstrap([list], ([x]) => ({ v: of(x) })).v;
      console.log(
        ` ${aims ? (list.length < 12 ? 'few?  ' : verdict(v, a, aims)) : '      '} ${pad(name, 32)}${pad(num(v, unit), 9)}${pad(range(a, unit), 14)}${pad(aims ? aim(aims, unit) : '', 16)}${list.length}`,
      );
    };
    const pc = (f) => (a) => a.map((x) => 100 * f(x));
    console.log(
      `\n${n} players, ${level}, real solo wars: ${won.length} won, ${lost.length} lost, ${left.length} left unfinished\n${' '.repeat(40)}now      could be      aim             from`,
    );
    line(
      'Typical war (won)',
      won.map(([r]) => r.min),
      'min',
      want('length'),
      (a) => M.at(a, 0.5),
    );
    line(
      'Long war (won, 1 in 10)',
      won.map(([r]) => r.min),
      'min',
      want('tail'),
      (a) => M.at(a, 0.9),
    );
    line(
      'Real minutes spent on a war',
      R.map((r) => r.q.played / 60),
      'min',
      null,
      (a) => M.at(a, 0.5),
    );
    line('In doubt (won)', pc(([, q]) => q.doubt)(won), '%', want('doubt'));
    line(
      'Days with a twist',
      S.flatMap((q) => q.swings).map((v) => 100 * (v >= M.twist(n))),
      '%',
      want('twists'),
    );
    line('Comebacks (won)', pc(([, q]) => +q.back)(won), '%', want('back'));
    line(
      'Dead air',
      R.map((r) => (100 * r.q.quiet) / r.q.seconds),
      '%',
      want('quiet'),
    );
    line(
      'Hopeless (lost)',
      lost.map(([, q]) => q.lost[0]),
      's',
      want('lost'),
    );
    if (n > 2) {
      line(
        'Out before Day 4',
        R.map((r) => 100 * (!r.q.won && r.q.seconds < 3 * M.DAY)),
        '%',
        want('early'),
      );
    }
    line(
      'Won',
      R.map((r) => 100 * r.q.won),
      '%',
    );
    line(
      'Conceded',
      R.map((r) => 100 * r.q.gave),
      '%',
    );
    line(
      'Left unfinished',
      all.map((q) => 100 * (q.ended === null)),
      '%',
    );
    line(
      'Day they left on',
      left.map((q) => q.seconds / M.DAY + 1),
      '',
      null,
      (a) => M.at(a, 0.5),
    );
    const took = {};
    for (const r of R) {
      for (const p of (r.q.picks || '').match(/../g) || []) {
        for (const [i, k] of [...p].entries()) {
          const c = (took[k] ||= [0, 0]);
          c[1]++;
          c[0] += !i;
        }
      }
    } // how often a card is taken when offered
    console.log(
      `        cards taken when offered: ${Object.entries({
        b: 'barracks',
        c: 'castle',
        w: 'walls',
        s: 'airstrike',
      })
        .map(([k, name]) => `${name} ${took[k] ? Math.round((100 * took[k][0]) / took[k][1]) + '%' : '-'}`)
        .join(', ')}`,
    );
  }
  if (!rows.length) console.log(`no real solo wars on ${level} with the newer numbers in that file`);
}

// ---- the lab tests itself ---------------------------------------------------------
async function check() {
  const ok = (v, t) => {
    console.log(v ? 'ok  ' : 'FAIL', 'lab:', t);
    if (!v) process.exitCode = 1;
  };
  const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
  const war = (rows, o = {}) => ({
    n: rows[0].length,
    over: 0,
    min: (rows.length * 5) / 60,
    walk: 20,
    seed: 1,
    out: rows[0].map(() => null),
    quiet: rows[0].map(() => 0),
    days: [],
    crates: [0, 0, 0],
    samples: rows.map((r) => r.flatMap((t) => [t, t ? 1 : 0, 0, 0])),
    ...o,
  });
  const W = [1, 0, 0];
  const times = (k, r) => Array(k).fill(r);
  ok(
    near(M.chances(war([[26, 6]]), W)[1][0], 0.75),
    'three times the troops is a 75% chance when that is all that counts',
  );
  const calm = M.story(war(times(36, [96, 6])), W);
  const late = M.story(war([...times(27, [6, 36]), ...times(9, [96, 6])]), W);
  ok(
    calm.leads === 0 && calm.back === false && near(calm.doubt, 5 / 180),
    'a war led from start to end is never in doubt',
  );
  ok(
    late.leads === 1 && late.back === true && near(late.doubt, 140 / 180),
    'a late turn counts as a comeback, in doubt until then',
  );
  ok(
    calm.swings.length === 4 && calm.swings[0] > 0.3 && calm.swings[1] === 0 && late.swings[3] > 0.5,
    'swings are counted by the day',
  );
  ok(
    calm.lost[0] === 175 && late.lost[0] === 40,
    'time without hope runs from the last moment there was some',
  ); // a tenth is the limit for two players
  const next = (() => {
    let a = 5;
    return () => (a = (a * 16807) % 2147483647) / 2147483647;
  })();
  const made = Array.from({ length: 400 }, () => {
    const t = [5 + next() * 60, 5 + next() * 60];
    const p = (t[0] + 4) ** 2 / ((t[0] + 4) ** 2 + (t[1] + 4) ** 2);
    return war(times(4, t), { over: next() < p ? 0 : 1 });
  });
  const w = M.learn(made);
  ok(Math.abs(w[0] - 2) < 0.4, `win chances are learnt from results (${w[0].toFixed(2)}, should be about 2)`);
  ok(
    M.honest(made).every((b) => !b || Math.abs(b[0] - b[1]) < 8),
    'and what they promise comes true',
  );
  ok(M.luck([25, 25, 25, 25]) > 0.9 && M.luck([60, 10, 15, 15]) < 0.01, 'an unfair seat is told from luck');
  ok(M.share(12, 48)[0] < 15 && M.share(12, 48)[1] > 37, 'few wars give a wide range');
  const seen = lived({ rivals: 1, won: 0, seconds: 200, story: 'u.1.2.0,c.1.0.0;;5.1.0.0,1a.1.2.1;4' });
  ok(
    seen.samples.length === 4 &&
      seen.samples[0].join() === '30,1,2,0,12,1,0,0' &&
      seen.samples[1] === seen.samples[0] &&
      seen.samples[2][4] === 46 &&
      seen.over === 1 &&
      M.story(seen, W).leads === 1,
    'a real war is read from the stats table, gaps and all',
  );
  const now = rulesOf({});
  const again = rulesOf({ set: 'supply.on=false,final.on=false' });
  const a = play({ rules: now, n: 2, g: 0, level: 'normal' });
  const b = play({ rules: again, n: 2, g: 0, level: 'normal' });
  const c = play({ rules: now, n: 2, g: 0, level: 'normal' });
  ok(
    JSON.stringify(a) === JSON.stringify(c),
    'the same seed gives the same war, whatever was played in between',
  );
  ok(b.crates[0] === 0 && a.crates[0] > 0, 'rules can be changed for one side only');
  const [x] = await wars([{ rules: { ...now, dir: now.dir }, n: 2, N: 2, level: 'normal' }], false);
  ok(
    JSON.stringify(x[0]) === JSON.stringify(a),
    'a war played on another thread, or kept from before, is the same',
  );
  // Strategies: made-up results with a known answer, then the catalog itself.
  const duels = (ids, p, N) =>
    ids.flatMap((a, i) =>
      ids
        .slice(0, i)
        .flatMap((b) => Array.from({ length: N }, () => ({ seats: [a, b], over: next() < p(a, b) ? 0 : 1 }))),
    );
  const four = ['a', 'b', 'c', 'd'];
  const judged = (p) => M.field(duels(four, p, 200), four).v;
  const level = judged(() => 0.5);
  const king = judged((a) => (a === 'd' ? 0.9 : 0.5));
  const ring = judged((a, b) =>
    ['b a', 'c b', 'd c', 'a d'].includes(`${a} ${b}`) ? 0.8 : `${a} ${b}` === 'd a' ? 0.2 : 0.5,
  );
  const ladder = judged(() => 0.75);
  ok(
    level.viable === 4 && level.real > 3.8 && level.counter < 5,
    'equal strategies are all viable, and all real choices',
  );
  ok(
    king.viable === 1 && king.real < 2.6 && king.top > 1.2,
    `one that beats everything leaves one viable (real choices ${king.real.toFixed(1)})`,
  );
  ok(
    ring.viable === 4 && ring.counter > 12,
    `rock, paper, scissors is all viable, with counterplay (${ring.counter.toFixed(0)} points)`,
  );
  ok(ladder.counter < ring.counter / 2, `a plain ladder has little of it (${ladder.counter.toFixed(0)})`);
  const all = gameOf(now).plans;
  const used = new Set([...P.CATALOG.flatMap((c) => c.uses), ...Object.keys(P.AMBIENT)]);
  const rules = Object.keys(gameOf(now).Sim.RULES);
  const lost = rules.filter((k) => !used.has(k));
  const gone = [...used].filter((k) => !rules.includes(k));
  ok(
    !lost.length,
    lost.length
      ? `a rule no strategy uses: ${lost.join(', ')}. Add one to test/strategies.js, or say in AMBIENT why nobody can plan around it`
      : 'every rule has a strategy that uses it, or a reason why not',
  );
  ok(!gone.length, `the catalog names only rules that exist ${gone.join(', ')}`);
  ok(
    P.CATALOG.every(
      (c) =>
        all[c.id] &&
        c.words &&
        [c.shows]
          .flat()
          .filter(Boolean)
          .every((t) => t.replace('-', '') in P.TRAITS),
    ),
    'every strategy can be played, and says how to recognise it',
  );
  const bare = rulesOf({ set: 'crown.on=false' });
  ok(
    !gameOf(bare).plans.kingslayer && all.kingslayer,
    'a strategy is left out where its rule does not exist',
  );
  const t1 = tables(now, 4, 40);
  const cut = P.CATALOG.pop();
  const kept = P.CATALOG.splice(1, 1)[0];
  loaded.delete(now.key);
  const t2 = new Set(
    tables(now, 4, 40)
      .filter((j) => !j.control)
      .map((j) => j.key),
  );
  const same = t1.filter((j) => !j.control && t2.has(j.key)).length;
  P.CATALOG.splice(1, 0, kept);
  P.CATALOG.push(cut);
  loaded.delete(now.key);
  ok(same >= 18 && same < 40, `a new strategy leaves most tables as they were (${same} of 40)`);
  const job = { rules: now, n: 2, level: 'normal', suite: 'strategies', ...tables(now, 2, 2)[0] };
  const d1 = play(job);
  const d2 = play(job);
  ok(
    JSON.stringify(d1) === JSON.stringify(d2) && d1.did.length === 2,
    'a war between two plans is the same every time',
  );
  let threw = false;
  try {
    rulesOf({ set: 'crown.leed=2' });
  } catch {
    threw = true;
  }
  ok(threw, 'a misspelt rule is refused');
}

// ---- the command line ------------------------------------------------------------
async function main() {
  const args = process.argv.slice(2);
  const opt = { level: 'normal' };
  let who = [4];
  if (args[0] === 'check') return check();
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (/^[2-8](,[2-8])*$/.test(a)) who = a.split(',').map(Number);
    else if (a === '--shapes') opt.shapes = true;
    else if (/^--(wars|level|set|mod|vs|suite|real|only|shape)$/.test(a) && args[i + 1]) {
      opt[a.slice(2)] = args[++i];
    } else {
      console.error(`what is ${a}? See the top of test/lab.js`);
      process.exit(2);
    }
  }
  if (
    (opt.suite && !SUITES[opt.suite]) ||
    !['easy', 'normal', 'hard'].includes(opt.level) ||
    (opt.wars && !(opt.wars >= (opt.suite === 'strategies' ? 2 : 6)))
  ) {
    console.error('see the top of test/lab.js');
    process.exit(2);
  }
  if (opt.real) return real(JSON.parse(fs.readFileSync(opt.real, 'utf8')), opt);
  const after = rulesOf(opt);
  const two = opt.vs || opt.set || opt.mod;
  const before = two ? rulesOf({ ref: opt.vs, shape: opt.shape }) : null;
  if (opt.suite && SUITES[opt.suite].n) who = [SUITES[opt.suite].n];
  if (opt.suite === 'strategies') {
    const only = opt.only?.split(',');
    const bad = only?.find((k) => !gameOf(after).plans[k]);
    if (bad) {
      console.error(`no strategy called ${bad}. There are: ${Object.keys(gameOf(after).plans).join(', ')}`);
      process.exit(2);
    }
    if (only && who.some((n) => n > 2)) {
      console.error('--only is for duels: node test/lab.js 2 --suite strategies --only ...');
      process.exit(2);
    }
    const sets = who.flatMap((n) =>
      [before, after].filter(Boolean).map((rules) => {
        const N = +opt.wars || (n === 2 ? 8 : 120);
        return { rules, n, N, level: opt.level, suite: opt.suite, jobs: tables(rules, n, N, only) };
      }),
    );
    const got = await wars(sets);
    return who.forEach((_, i) => {
      if (only) return faces(got, sets, only);
      if (two) rebalance(got[2 * i], got[2 * i + 1], sets[2 * i], sets[2 * i + 1]);
      else balance(got[i], sets[i]);
    });
  }
  const sets = who.flatMap((n) =>
    [before, after]
      .filter(Boolean)
      .map((rules) => ({ rules, n, N: +opt.wars || WARS[n], level: opt.level, suite: opt.suite })),
  );
  const got = await wars(sets);
  if (opt.suite) return sets.forEach((q, i) => contest(got[i], q, q.rules.name));
  who.forEach((n, i) => {
    if (two) versus(got[2 * i], got[2 * i + 1], sets[2 * i], [before.name, after.name]);
    else scorecard(got[i], sets[i]);
    if (opt.shapes) shapes(got[two ? 2 * i + 1 : i]);
  });
}
if (isMainThread) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
