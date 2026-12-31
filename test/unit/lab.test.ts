// @ts-nocheck
// Does the lab (tools/lab) measure what it says, and does its catalog of strategies cover every rule of the game?
import { expect, test } from 'vitest';
// The lab loads the game by itself. These tell vitest --changed that a change to it needs this test.
import '../../src/sim.ts';
import '../../src/ai.ts';
import { gameOf, lived, loaded, play, rulesOf, tables, wars } from '../../tools/lab/lab.ts';
import * as M from '../../tools/lab/metrics.ts';
import * as P from '../../tools/lab/strategies.ts';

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
// Chance, the same every time
const chance = () => {
  let a = 5;
  return () => (a = (a * 16807) % 2147483647) / 2147483647;
};

test('the measures', () => {
  const next = chance();
  expect
    .soft(
      near(M.chances(war([[26, 6]]), W)[1][0], 0.75),
      'three times the troops is a 75% chance when that is all that counts',
    )
    .toBeTruthy();
  const calm = M.story(war(times(36, [96, 6])), W);
  const late = M.story(war([...times(27, [6, 36]), ...times(9, [96, 6])]), W);
  expect
    .soft(
      calm.leads === 0 && calm.back === false && near(calm.doubt, 5 / 180),
      'a war led from start to end is never in doubt',
    )
    .toBeTruthy();
  expect
    .soft(
      late.leads === 1 && late.back === true && near(late.doubt, 140 / 180),
      'a late turn counts as a comeback, in doubt until then',
    )
    .toBeTruthy();
  expect
    .soft(
      calm.swings.length === 4 && calm.swings[0] > 0.3 && calm.swings[1] === 0 && late.swings[3] > 0.5,
      'swings are counted by the day',
    )
    .toBeTruthy();
  expect
    .soft(
      calm.lost[0] === 175 && late.lost[0] === 40,
      'time without hope runs from the last moment there was some',
    )
    .toBeTruthy(); // a tenth is the limit for two players
  const made = Array.from({ length: 400 }, () => {
    const t = [5 + next() * 60, 5 + next() * 60];
    const p = (t[0] + 4) ** 2 / ((t[0] + 4) ** 2 + (t[1] + 4) ** 2);
    return war(times(4, t), { over: next() < p ? 0 : 1 });
  });
  const w = M.learn(made);
  expect
    .soft(Math.abs(w[0] - 2), `win chances are learnt from results (${w[0].toFixed(2)}, should be about 2)`)
    .toBeLessThan(0.4);
  expect
    .soft(
      M.honest(made).every((b) => !b || Math.abs(b[0] - b[1]) < 8),
      'and what they promise comes true',
    )
    .toBeTruthy();
  expect
    .soft(
      M.luck([25, 25, 25, 25]) > 0.9 && M.luck([60, 10, 15, 15]) < 0.01,
      'an unfair seat is told from luck',
    )
    .toBeTruthy();
  expect.soft(M.share(12, 48)[0] < 15 && M.share(12, 48)[1] > 37, 'few wars give a wide range').toBeTruthy();
  const seen = lived({ rivals: 1, won: 0, seconds: 200, story: 'u.1.2.0,c.1.0.0;;5.1.0.0,1a.1.2.1;4' });
  expect
    .soft(
      seen.samples.length === 4 &&
        seen.samples[0].join() === '30,1,2,0,12,1,0,0' &&
        seen.samples[1] === seen.samples[0] &&
        seen.samples[2][4] === 46 &&
        seen.over === 1 &&
        M.story(seen, W).leads === 1,
      'a real war is read from the stats table, gaps and all',
    )
    .toBeTruthy();
});

const now = rulesOf({});

test('a war is the same every time, and every side has its own rules', async () => {
  const again = rulesOf({ set: 'supply.on=false,final.on=false' });
  const a = play({ rules: now, n: 2, g: 0, level: 'normal' });
  const b = play({ rules: again, n: 2, g: 0, level: 'normal' });
  const c = play({ rules: now, n: 2, g: 0, level: 'normal' });
  expect
    .soft(
      JSON.stringify(a) === JSON.stringify(c),
      'the same seed gives the same war, whatever was played in between',
    )
    .toBeTruthy();
  expect.soft(b.crates[0] === 0 && a.crates[0] > 0, 'rules can be changed for one side only').toBeTruthy();
  const [x] = await wars([{ rules: { ...now, dir: now.dir }, n: 2, N: 2, level: 'normal' }], false);
  expect
    .soft(
      JSON.stringify(x[0]) === JSON.stringify(a),
      'a war played on another thread, or kept from before, is the same',
    )
    .toBeTruthy();
});

test('strategies are judged right, by made-up results with a known answer', () => {
  const next = chance();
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
  expect
    .soft(
      level.viable === 4 && level.real > 3.8 && level.counter < 5,
      'equal strategies are all viable, and all real choices',
    )
    .toBeTruthy();
  expect
    .soft(
      king.viable === 1 && king.real < 2.6 && king.top > 1.2,
      `one that beats everything leaves one viable (real choices ${king.real.toFixed(1)})`,
    )
    .toBeTruthy();
  expect
    .soft(
      ring.viable === 4 && ring.counter > 12,
      `rock, paper, scissors is all viable, with counterplay (${ring.counter.toFixed(0)} points)`,
    )
    .toBeTruthy();
  expect
    .soft(ladder.counter, `a plain ladder has little of it (${ladder.counter.toFixed(0)})`)
    .toBeLessThan(ring.counter / 2);
});

test('the catalog has a strategy for every rule', () => {
  const all = gameOf(now).plans;
  const used = new Set([...P.CATALOG.flatMap((c) => c.uses), ...Object.keys(P.AMBIENT)]);
  const rules = Object.keys(gameOf(now).Sim.RULES);
  const lost = rules.filter((k) => !used.has(k));
  const gone = [...used].filter((k) => !rules.includes(k));
  expect
    .soft(
      lost.length,
      lost.length
        ? `a rule no strategy uses: ${lost.join(', ')}. Add one to tools/lab/strategies.ts, or say in AMBIENT why nobody can plan around it`
        : 'every rule has a strategy that uses it, or a reason why not',
    )
    .toBeFalsy();
  expect.soft(gone.length, `the catalog names only rules that exist ${gone.join(', ')}`).toBeFalsy();
  expect
    .soft(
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
    )
    .toBeTruthy();
  const bare = rulesOf({ set: 'crown.on=false' });
  expect
    .soft(
      !gameOf(bare).plans.kingslayer && all.kingslayer,
      'a strategy is left out where its rule does not exist',
    )
    .toBeTruthy();
});

test('tables, and wars between two plans', () => {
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
  expect
    .soft(same >= 18 && same < 40, `a new strategy leaves most tables as they were (${same} of 40)`)
    .toBeTruthy();
  const job = { rules: now, n: 2, level: 'normal', suite: 'strategies', ...tables(now, 2, 2)[0] };
  const d1 = play(job);
  const d2 = play(job);
  expect
    .soft(
      JSON.stringify(d1) === JSON.stringify(d2) && d1.did.length === 2,
      'a war between two plans is the same every time',
    )
    .toBeTruthy();
});

test('a misspelt rule is refused', () => {
  let threw = false;
  try {
    rulesOf({ set: 'crown.leed=2' });
  } catch {
    threw = true;
  }
  expect.soft(threw, 'a misspelt rule is refused').toBeTruthy();
});
