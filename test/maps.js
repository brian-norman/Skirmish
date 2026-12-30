// Every kind of map: sound ground, a way between everyone, and nobody in the water. node test/maps.js [part of PARTS]
import * as Sim from '../src/sim.ts';
import * as AI from '../src/ai.ts';

const { SHAPES, CLIMATES } = Sim;
const N = +process.env.N || 6;
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const ok = (good, name) => {
  console.log(good ? 'ok  ' : 'FAIL', name);
  if (!good) process.exitCode = 1;
};
const run = (s, secs, each) => {
  for (let i = 0; i < secs * 30 && s.over === null; i++) {
    Sim.step(s, 1 / 30);
    each?.(s);
    s.ev.length = 0;
  }
};
const kinds = [...Object.keys(CLIMATES), 'mixed'];
const part = process.argv[2];
const PARTS = {
  shore: (k) => SHAPES[k].coast,
  isles: (k) => k === 'isles',
  worlds: (k) => SHAPES[k].land && k !== 'isles',
  land: (k) => !SHAPES[k].coast && !SHAPES[k].land,
  ways: () => false,
}; // each about as much work
if (part && !PARTS[part]) {
  console.error(`There is no part ${part}. Known: ${Object.keys(PARTS).join(' ')}`);
  process.exit(2);
}
for (const shape of Object.keys(SHAPES)) {
  if (!part || PARTS[part](shape)) {
    let n = 0;
    let plain = 0;
    let posts = 0;
    let cut = 0;
    let tight = 0;
    let wet = 0;
    let far = 0;
    let land = 0;
    const t0 = Date.now();
    for (const climate of kinds) {
      for (let players = 2; players <= 8; players++) {
        for (let k = 0; k < N; k++) {
          const s = Sim.create({ players, seed: k * 977 + players * 31 + 5, shape, climate });
          const B = s.structs.filter((b) => b.k === 'base');
          n++;
          if (s.place[0] !== shape && !(shape === 'headlands' && players < 3)) plain++; // create() gives up on a map that cuts somebody off
          if (s.structs.length < players * 2 + 1) posts++;
          if (s.troops.some((t) => Sim.deep(s, t.x, t.y))) wet++;
          if (
            (s.coast.length || s.lakes.length) &&
            B.some((b) => Sim.shoreDist(s, b.x, b.y) < Sim.RULES.gate.radius + 24)
          ) {
            tight++;
          }
          for (const b of s.structs) {
            const c = Sim.quickest(s, B[0].x, B[0].y, b.x, b.y).cost;
            if (!(c < 1e9)) cut++;
          }
          // The way to the nearest rival should be about as long for everyone.
          const near = B.map((b) =>
            Math.min(...B.filter((q) => q !== b).map((q) => Sim.quickest(s, b.x, b.y, q.x, q.y).cost)),
          );
          far = Math.max(far, Math.max(...near) / Math.min(...near));
          land += s.lakes.length;
          if (s.structs.some((b) => s.structs.some((c) => c !== b && hyp(b.x - c.x, b.y - c.y) < 100))) {
            posts++;
          }
        }
      }
    }
    ok(
      !plain && !posts && !cut && !tight && !wet,
      `${shape}: ${n} maps, ${plain} given up, ${posts} missing or crowded posts, ${cut} cut off, ${tight} gates too near the water, ${wet} with wet troops, ${(land / n).toFixed(1)} lakes each, ${((Date.now() - t0) / n).toFixed(1)} ms a map`,
    );
    ok(
      far < 2.2,
      `${shape}: the longest way to a nearest rival is at most ${far.toFixed(2)} times the shortest`,
    );
  }
}
if (part && part !== 'ways') process.exit();
{
  const a = Sim.create({ players: 6, seed: 77 });
  const b = Sim.create({ players: 6, seed: 77 });
  ok(JSON.stringify(a) === JSON.stringify(b), 'the same seed gives the same map');
  const seen = new Set();
  for (let i = 0; i < 200; i++) seen.add(Sim.create({ players: 4, seed: i * 7919 }).place.join());
  ok(seen.size > 25, `${seen.size} different combinations of country in 200 wars`);
}

// Orders to the far side of water: everyone arrives, and nobody gets wet.
for (const [shape, players] of [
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
]) {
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
  ok(
    there === all && !swam && slow < 1.4,
    `${shape}, ${players} players: ${there} of ${all} walk to the far side, ${swam} steps in deep water, at worst ${slow.toFixed(2)} times the ideal time`,
  );
}
{
  const s = Sim.create({ players: 2, seed: 3, shape: 'mere', climate: 'meadow' });
  const [x, y] = [s.w / 2, s.h / 2];
  Sim.order(
    s,
    0,
    s.troops.filter((t) => t.o === 0).map((t) => t.id),
    x,
    y,
  );
  ok(
    s.troops.every((t) => !Sim.deep(s, t.tx, t.ty)),
    'sent into a lake, they stop at the shore',
  );
  ok(
    Sim.blockedAt(s, 0, 'castle', x, y) === 'Water' &&
      Sim.wallBlockedAt(s, 0, { x1: x, y1: y, x2: x + 40, y2: y }) === 'Water',
    'nothing is built in a lake',
  );
}
{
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
  ok(!bad, `whole wars without a swimmer (${bad})`);
}

{
  const old = JSON.parse(JSON.stringify(Sim.create({ players: 2, seed: 4, shape: 'plains' })));
  delete old.coast;
  delete old.lakes;
  run(Sim.fit(old), 5);
  ok(old.troops.length > 0, 'a war saved before lakes carries on');
  const boats = Sim.create({ players: 2, seed: 4, shape: 'mere' });
  const mid = [boats.w / 2, boats.h / 2];
  boats.place[0] = 'sea';
  boats.structs.push({ id: boats.next++, k: 'harbour', o: 0, x: 300, y: 300, spawn: 0, capBy: -1, cap: 0 });
  for (const t of boats.troops) t.sail = 0;
  Object.assign(boats.troops[0], { x: mid[0], y: mid[1], sail: 1, moving: true, wp: [[...mid, 14, 1]] });
  Sim.fit(boats);
  run(boats, 5);
  ok(
    Sim.country(boats) &&
      boats.structs.every((b) => Sim.RULES[b.k]) &&
      boats.troops.every((t) => !Sim.deep(boats, t.x, t.y)),
    'a war saved with boats out goes on without them, everyone ashore',
  );
  const a = Sim.create({ players: 2, seed: 4, shape: 'mere' });
  const m = Sim.mark(a);
  a.lakes[0][0][0]++;
  ok(m !== Sim.mark(a), 'players whose shores differ notice');
}
// Continents: a castle at the heart of each, a post on every land bridge, teams of the same size on one each, and the same on a second look at every shore.
{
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
  ok(
    !bad && !split,
    `${n} worlds of continents, ${bad} short of a castle or a post, ${split} with teammates further apart than rivals`,
  );
}
// The moat has a bridge for everyone, and a shore never crosses itself, or troops would find dry land in the sea.
{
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
  ok(!few && !knots, `${few} moats short of a bridge, ${knots} shores that cross themselves`);
}
