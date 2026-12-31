// @ts-nocheck
// Ways round water, and what else the shape of a country means to those in it.
import { expect, test } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import * as AI from '../../../src/ai.ts';

const hyp = (x, y) => Math.sqrt(x * x + y * y);
const run = (s, secs, each) => {
  for (let i = 0; i < secs * 30 && s.over === null; i++) {
    Sim.step(s, 1 / 30);
    each?.(s);
    s.ev.length = 0;
  }
};

test('the same seed gives the same map, and other seeds other ones', () => {
  const a = Sim.create({ players: 6, seed: 77 });
  const b = Sim.create({ players: 6, seed: 77 });
  expect.soft(JSON.stringify(a) === JSON.stringify(b), 'the same seed gives the same map').toBeTruthy();
  const seen = new Set();
  for (let i = 0; i < 200; i++) seen.add(Sim.create({ players: 4, seed: i * 7919 }).place.join());
  expect.soft(seen.size, `${seen.size} different combinations of country in 200 wars`).toBeGreaterThan(25);
});

// Orders to the far side of water: everyone arrives, and nobody gets wet.
test.each([
  ['mere', 2],
  ['mere', 6],
  ['narrows', 4],
  ['headlands', 7],
  ['bay', 5],
  ['continents', 2],
  ['continents', 6],
  ['isles', 4],
  ['ragged', 3],
  ['ragged', 7],
])('orders to the far side of water: %s, %i players', (shape, players) => {
  let there = 0;
  let all = 0;
  let swam = 0;
  let slow = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const s = Sim.create({ players, seed, shape, climate: 'lakes' });
    s.nextDrop = 1e9;
    s.walls = [];
    s.troops = s.troops.filter((t) => t.o === 0);
    const B = s.structs.filter((b) => b.k === 'base');
    const to = B[Math.floor(players / 2)];
    const me = B[0];
    s.structs = [me];
    me.spawn = -1e9;
    const best = Sim.quickest(s, me.x, me.y, to.x, to.y).cost / Sim.RULES.troop.speed;
    Sim.order(
      s,
      0,
      s.troops.map((t) => t.id),
      to.x,
      to.y,
    );
    let took = 0;
    run(s, best * 1.5 + 10, (s) => {
      for (const t of s.troops) if (Sim.deep(s, t.x, t.y)) swam++;
      if (!took && s.troops.every((t) => !t.moving)) took = s.t;
    });
    all += s.troops.length;
    there += s.troops.filter((t) => hyp(t.x - to.x, t.y - to.y) < 90).length;
    slow = Math.max(slow, (took || 1e3) / best);
  }
  expect
    .soft(
      there === all && !swam && slow < 1.4,
      `${shape}, ${players} players: ${there} of ${all} walk to the far side, ${swam} steps in deep water, at worst ${slow.toFixed(2)} times the ideal time`,
    )
    .toBeTruthy();
});

test('nobody is sent into a lake, and nothing is built in one', () => {
  const s = Sim.create({ players: 2, seed: 3, shape: 'mere', climate: 'meadow' });
  const [x, y] = [s.w / 2, s.h / 2];
  Sim.order(
    s,
    0,
    s.troops.filter((t) => t.o === 0).map((t) => t.id),
    x,
    y,
  );
  expect
    .soft(
      s.troops.every((t) => !Sim.deep(s, t.tx, t.ty)),
      'sent into a lake, they stop at the shore',
    )
    .toBeTruthy();
  expect
    .soft(
      Sim.blockedAt(s, 0, 'castle', x, y) === 'Water' &&
        Sim.wallBlockedAt(s, 0, { x1: x, y1: y, x2: x + 40, y2: y }) === 'Water',
      'nothing is built in a lake',
    )
    .toBeTruthy();
});

test('whole wars without a swimmer', () => {
  let bad = 0;
  for (let k = 0; k < 6; k++) {
    const s = Sim.create({
      players: 3,
      seed: k + 60,
      human: false,
      shape: ['mere', 'narrows', 'isles'][k % 3],
      climate: 'lakes',
    });
    run(s, 150, (s) => {
      AI.step(s, 1 / 30);
      for (const t of s.troops) if (Sim.deep(s, t.x, t.y)) bad++;
    });
  }
  expect.soft(bad, `whole wars without a swimmer (${bad})`).toBeFalsy();
});

test('older saves carry on, and shores are compared', () => {
  const old = JSON.parse(JSON.stringify(Sim.create({ players: 2, seed: 4, shape: 'plains' })));
  delete old.coast;
  delete old.lakes;
  run(Sim.fit(old), 5);
  expect.soft(old.troops.length, 'a war saved before lakes carries on').toBeGreaterThan(0);
  const boats = Sim.create({ players: 2, seed: 4, shape: 'mere' });
  const mid = [boats.w / 2, boats.h / 2];
  boats.place[0] = 'sea';
  boats.structs.push({ id: boats.next++, k: 'harbour', o: 0, x: 300, y: 300, spawn: 0, capBy: -1, cap: 0 });
  for (const t of boats.troops) t.sail = 0;
  Object.assign(boats.troops[0], { x: mid[0], y: mid[1], sail: 1, moving: true, wp: [[...mid, 14, 1]] });
  Sim.fit(boats);
  run(boats, 5);
  expect
    .soft(
      Sim.country(boats) &&
        boats.structs.every((b) => Sim.RULES[b.k]) &&
        boats.troops.every((t) => !Sim.deep(boats, t.x, t.y)),
      'a war saved with boats out goes on without them, everyone ashore',
    )
    .toBeTruthy();
  const a = Sim.create({ players: 2, seed: 4, shape: 'mere' });
  const m = Sim.mark(a);
  a.lakes[0][0][0]++;
  expect.soft(m, 'players whose shores differ notice').not.toBe(Sim.mark(a));
});

// Continents: a castle at the heart of each, a post on every land bridge, teams of the same size on one each, and the same on a second look at every shore.

test('continents', () => {
  let bad = 0;
  let split = 0;
  let n = 0;
  for (const players of [2, 4, 5, 6, 8]) {
    for (let seed = 1; seed <= 6; seed++) {
      const s = Sim.create({
        players,
        seed,
        shape: 'continents',
        teams: players % 2 ? null : Array.from({ length: players }, (_, i) => i % 2),
      });
      const c = s.structs.filter((b) => b.k === 'castle');
      n++;
      if (
        c.length < 2 ||
        c.some((a) => c.some((b) => a !== b && hyp(a.x - b.x, a.y - b.y) < 250)) ||
        s.structs.filter((b) => b.k === 'barracks').length !== players
      ) {
        bad++;
      }
      if (players === 4) {
        const at = (o) => s.structs.find((b) => b.k === 'base' && b.o === o);
        const way = (a, b) => Sim.quickest(s, at(a).x, at(a).y, at(b).x, at(b).y).cost;
        if (way(0, 2) > way(0, 1) * 1.25 || way(1, 3) > way(0, 1) * 1.25) split++;
      }
    }
  }
  expect
    .soft(
      !bad && !split,
      `${n} worlds of continents, ${bad} short of a castle or a post, ${split} with teammates further apart than rivals`,
    )
    .toBeTruthy();
});

// The moat has a bridge for everyone, and a shore never crosses itself, or troops would find dry land in the sea.

test('every moat has its bridges, and no shore crosses itself', () => {
  let few = 0;
  let knots = 0;
  for (let players = 2; players <= 8; players++) {
    for (let seed = 1; seed <= 4; seed++) {
      if (Sim.create({ players, seed, shape: 'moat' }).bridges.length !== players) few++;
      for (const shape of ['continents', 'isles', 'ragged']) {
        const s = Sim.create({ players, seed, shape, climate: 'meadow' });
        for (const v of [s.coast, ...s.lakes]) {
          v.forEach((a, i) => {
            const b = v[(i + 1) % v.length];
            for (let j = i + 2; j < v.length; j++) {
              if (
                Sim.cross(...a, ...b, {
                  x1: v[j][0],
                  y1: v[j][1],
                  x2: v[(j + 1) % v.length][0],
                  y2: v[(j + 1) % v.length][1],
                })
              ) {
                knots++;
              }
            }
          });
        }
      }
    }
  }
  expect
    .soft(!few && !knots, `${few} moats short of a bridge, ${knots} shores that cross themselves`)
    .toBeTruthy();
});
