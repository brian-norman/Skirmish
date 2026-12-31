// @ts-nocheck
// Wars in teams: the rules between teammates, then whole wars between computers. N=6 plays more wars for each line-up.
import { expect, test } from 'vitest';
import * as Sim from '../../src/sim.ts';
import * as AI from '../../src/ai.ts';

const R = Sim.RULES;
const N = +process.env.N || 2;
// 0 and 1 are a team, against 2 and 3, on bare ground with nobody training
function stage(teams = [0, 0, 1, 1]) {
  const s = Sim.create({
    players: teams.length,
    seed: 11,
    human: false,
    teams,
    shape: 'plains',
    climate: 'meadow',
  });
  Object.assign(s, {
    river: [],
    bridges: [],
    woods: [],
    hills: [],
    lakes: [],
    coast: [],
    troops: [],
    walls: [],
    nextDrop: 1e9,
  });
  s.structs = s.structs.filter((b) => b.k === 'base');
  for (const b of s.structs) b.spawn = -1e6;
  return s;
}
const put = (s, o, n, x, y) => {
  for (let i = 0; i < n; i++) Sim.addTroop(s, o, x + (i % 5) * 13, y + Math.floor(i / 5) * 13);
};
const run = (s, secs, each) => {
  for (let i = 0; i < secs * 30 && s.over === null; i++) {
    s.ev.length = 0;
    Sim.step(s, 1 / 30);
    each?.();
  }
};
const count = (s, o) => Sim.troopCount(s, o);
const base = (s, o) => s.structs.find((b) => b.k === 'base' && b.o === o);
const mid = (s) => [s.w / 2, s.h / 2];

test('teammates do not fight', () => {
  const s = stage();
  const [x, y] = mid(s);
  put(s, 0, 10, x, y);
  put(s, 1, 10, x + 6, y + 6);
  run(s, 6);
  expect.soft(count(s, 0) === 10 && count(s, 1) === 10, 'teammates do not fight').toBeTruthy();
  put(s, 2, 10, x + 3, y + 3);
  run(s, 6);
  expect.soft(count(s, 0) + count(s, 1) + count(s, 2), 'rivals still do').toBeLessThan(30);
});

test("a teammate's wall", () => {
  const go = (o) => {
    const s = stage();
    const [x, y] = mid(s);
    Sim.addWall(s, 1, x, y - 300, x, y + 300);
    put(s, o, 1, x - 60, y);
    Sim.order(s, o, [s.troops[0].id], x + 60, y);
    run(s, 5);
    return [s.troops[0].x > x + 30, s.walls[0].hp === R.wall.hp];
  };
  const [through, whole] = go(0);
  const [past] = go(2);
  expect.soft(through && whole, "troops walk through a teammate's wall and leave it whole").toBeTruthy();
  expect.soft(past, 'a rival is stopped by it').toBeFalsy();
});

test("a teammate's base", () => {
  const s = stage();
  const b = base(s, 1);
  put(s, 0, 12, b.x + 30, b.y);
  run(s, 25);
  expect.soft(b.o === 1 && b.cap === 0, "nobody can take a teammate's base").toBeTruthy();
});

test('a takeover, shared', () => {
  const s = stage();
  const [x, y] = mid(s);
  const b = Sim.addStruct(s, 'barracks', -1, x, y);
  put(s, 0, 3, x + 30, y);
  run(s, 5);
  const cap = b.cap;
  put(s, 1, 3, x - 40, y);
  s.troops = s.troops.filter((t) => t.o === 1);
  run(s, 0.2);
  expect.soft(b.capBy === 1 && b.cap >= cap && cap > 0.3, 'a teammate carries on a takeover').toBeTruthy();
  s.troops = [];
  put(s, 2, 3, x + 30, y);
  run(s, 0.2);
  expect.soft(b.capBy === 2 && b.cap < 0.1, 'a rival starts over').toBeTruthy();
});

test('a crate, shared', () => {
  const s = stage();
  const [x, y] = mid(s);
  const d = { id: s.next++, k: 'strike', x, y, at: 0, capBy: -1, cap: 0 };
  s.drops = [d];
  put(s, 1, 2, x - 30, y);
  run(s, 2);
  put(s, 0, 2, x + 20, y);
  run(s, 1);
  expect.soft(!d.mixed && d.capBy === 1 && d.cap > 0.3, 'teammates share the ring of a crate').toBeTruthy();
  run(s, 6);
  expect
    .soft(s.players[1].inv.strike === 1 && !s.players[0].inv.strike, 'and whoever began gets what is in it')
    .toBeTruthy();
});

test('turncoats', () => {
  const s = stage();
  const [x, y] = mid(s);
  put(s, 1, 40, x + 200, y);
  put(s, 2, 6, x - 200, y);
  s.drops = [{ id: s.next++, k: 'turncoat', x, y, at: 0, capBy: -1, cap: 0 }];
  put(s, 0, 2, x, y);
  let from = -1;
  run(s, 8, () => {
    for (const e of s.ev) if (e.k === 'open') from = e.from;
  });
  expect
    .soft(from === 2 && count(s, 1) === 40, 'turncoats never come from a teammate, however strong')
    .toBeTruthy();
});

test('teammates share what they see', () => {
  const s = stage();
  const [x, y] = mid(s);
  s.woods = [[x, y, 60]];
  put(s, 2, 1, x, y);
  run(s, 0.1);
  const t = s.troops[0];
  const dark = Sim.hidden(s, t, 0);
  put(s, 1, 1, x + 40, y);
  const lit = !Sim.hidden(s, t, 0);
  expect.soft(dark && lit && !Sim.hidden(s, s.troops[1], 0), 'teammates share what they see').toBeTruthy();
});

test("a teammate's castle", () => {
  const lone = (helper) => {
    let won = 0;
    for (let g = 0; g < 80; g++) {
      const s = stage();
      const [x, y] = mid(s);
      s.rng = g * 99 + 1;
      Sim.addStruct(s, 'castle', helper, x, y);
      put(s, 0, 12, x + 40, y);
      put(s, 2, 12, x + 40, y + 40);
      run(s, 12);
      won += count(s, 0) > count(s, 2);
    }
    return won / 80;
  };
  const a = lone(1);
  const b = lone(-1);
  expect
    .soft(a, `a teammate's castle helps: wins ${Math.round(a * 100)}% against ${Math.round(b * 100)}%`)
    .toBeGreaterThan(b + 0.15);
});

test('idle troops help', () => {
  const s = stage();
  const [x, y] = mid(s);
  put(s, 0, 8, x, y);
  put(s, 1, 10, x + 130, y);
  put(s, 2, 10, x + 200, y);
  let came = false;
  run(s, 2, () => (came ||= s.troops.some((t) => t.o === 0 && t.aid)));
  expect.soft(came, 'idle troops go to help a teammate nearby').toBeTruthy();
});

test('when a war in teams is over', () => {
  const s = stage();
  const fall = (o, by) => {
    const b = base(s, o);
    s.troops = [];
    put(s, by, 8, b.x + 30, b.y);
    run(s, 25);
  };
  fall(2, 0);
  expect.soft(s.over === null && !s.players[2].alive, 'the war goes on while a rival is left').toBeTruthy();
  fall(1, 3);
  expect.soft(s.over === null && !s.players[1].alive, 'and when a teammate falls').toBeTruthy();
  for (let i = 0; i < 2; i++) fall(3, 0);
  expect
    .soft(
      s.over !== null && Sim.ally(s, s.over, 0) && Sim.ally(s, s.over, 1) && !Sim.ally(s, s.over, 3),
      'the last team standing wins, the fallen too',
    )
    .toBeTruthy();
});

test('the crown and the last stand', () => {
  const s = stage();
  s.t = R.crown.from + 1;
  const b = base(s, 0);
  put(s, 0, 60, b.x, b.y + 60);
  put(s, 1, 2, base(s, 1).x, base(s, 1).y + 50);
  run(s, 1.1);
  expect.soft(s.crown, 'with two teams nobody is crowned').toBe(-1);
  expect
    .soft(!s.players[1].stand && s.players[2].stand, 'a strong teammate is no reason for a last stand')
    .toBeTruthy();
});

test('where teammates sit', () => {
  let near = true;
  let apart = true;
  for (let seed = 1; seed < 40; seed++) {
    const s = Sim.create({ players: 6, seed, teams: [0, 1, 0, 1, 0, 1] });
    const a = s.players.map((_, o) => {
      const b = base(s, o);
      return Math.atan2((b.y - s.h / 2) / s.h, (b.x - s.w / 2) / s.w);
    });
    const ring = [0, 1, 2, 3, 4, 5].sort((p, q) => a[p] - a[q]).map((o) => o % 2);
    near &&= ring.filter((k, i) => k !== ring[(i + 1) % 6]).length === 2;
    apart &&= new Set(a.map((v) => v.toFixed(2))).size === 6;
  }
  expect.soft(near && apart, 'teammates sit next to each other').toBeTruthy();
});

test('saves and fingerprints', () => {
  const a = Sim.create({ players: 4, seed: 3, teams: [0, 0, 1, 1] });
  const b = JSON.parse(JSON.stringify(a));
  const m = Sim.mark(a);
  b.players[1].team = 1;
  expect.soft(Sim.mark(b), 'players who disagree about teams notice').not.toBe(m);
  const old = JSON.parse(JSON.stringify(Sim.create({ players: 3, seed: 3 })));
  for (const p of old.players) delete p.team;
  Sim.fit(old);
  expect
    .soft(!Sim.ally(old, 0, 1) && Sim.ally(old, 2, 2), 'a war saved before teams is everyone for themselves')
    .toBeTruthy();
});

// Computers against each other: does it end, and is it even?
test.each(['0011', '010101', '00011', '001122'])('whole wars between computers, teams %s', (line) => {
  const teams = [...line].map(Number);
  const wins = {};
  const days = [];
  let bad = 0;
  for (let g = 0; g < N; g++) {
    const s = Sim.create({ players: teams.length, seed: 500 + g * 31, human: false, teams });
    while (s.over === null && s.day < 20) {
      s.ev.length = 0;
      Sim.step(s, 1 / 30);
      for (const e of s.ev) {
        if (
          (e.k === 'duel' && Sim.ally(s, e.a[0], e.b[0])) ||
          (e.k === 'take' && e.was >= 0 && Sim.ally(s, e.o, e.was))
        ) {
          bad++;
        }
      }
      AI.step(s, 1 / 30, 'normal');
    }
    if (s.over !== null) {
      const k = teams[s.over];
      wins[k] = (wins[k] || 0) + 1;
      days.push((s.t / R.daySeconds).toFixed(0));
    } else days.push('-');
  }
  expect
    .soft(
      bad,
      `${teams.join('')}: no blow between teammates in ${N} wars. Wins by team ${JSON.stringify(wins)}, days ${days.join(' ')}`,
    )
    .toBeFalsy();
});
