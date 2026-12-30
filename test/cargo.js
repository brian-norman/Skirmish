// The wagon, in staged scenes and in whole wars: node test/cargo.js
import * as Sim from '../src/sim.ts';
import * as AI from '../src/ai.ts';

const R = Sim.RULES;
const H = 1 / 30;
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const ok = (good, name) => {
  console.log(good ? 'ok  ' : 'FAIL', name);
  if (!good) process.exitCode = 1;
};
const put = (s, o, n, x, y) => {
  const ids = [];
  for (let i = 0; i < n; i++) {
    ids.push(Sim.addTroop(s, o, x + (i % 5) * 13 - 26, y + Math.floor(i / 5) * 13 - 13).id);
  }
  return ids;
};
const run = (s, secs, stop) => {
  const all = [];
  for (let i = 0; i < secs * 30 && s.over === null; i++) {
    s.ev.length = 0;
    Sim.step(s, H);
    all.push(...s.ev);
    if (stop?.(s)) break;
  }
  return all;
};
const base = (s, o) => s.structs.find((b) => b.k === 'base' && b.o === o);

// ---- the wagon ---------------------------------------------------------------------
const field = (players = 2, teams) => {
  const s = Sim.create({ players, seed: 7, human: false, teams, shape: 'plains', climate: 'meadow' });
  Object.assign(s, {
    river: [],
    bridges: [],
    woods: [],
    hills: [],
    lakes: [],
    coast: [],
    walls: [],
    troops: [],
    nextDrop: 1e9,
  });
  s.structs = s.structs.filter((b) => b.k === 'base');
  for (const b of s.structs) b.spawn = -1e6;
  return s;
};
const wagon = (s, x = s.w / 2, y = s.h / 2) => {
  const d = { id: s.next++, k: 'wagon', x, y, at: 0, capBy: -1, cap: 0 };
  s.drops.push(d);
  return d;
};
{
  const s = field();
  const d = wagon(s);
  const b = base(s, 0);
  const x0 = d.x;
  const far = hyp(b.x - d.x, b.y - d.y);
  put(s, 0, 6, d.x, d.y);
  run(s, R.wagon.hitch - 0.5);
  ok(d.x === x0 && d.cap > 0, 'it stands still while they hitch up');
  run(s, 6);
  const near = hyp(b.x - d.x, b.y - d.y);
  ok(
    near < far - 60 && s.troops.every((t) => hyp(t.x - d.x, t.y - d.y) < R.supply.r),
    'then it goes towards their base, and those beside it walk along',
  );
  const ev = run(s, 90, () => !s.drops.length);
  ok(
    ev.some((e) => e.k === 'open' && e.kind === 'wagon' && e.o === 0) &&
      Sim.troopCount(s, 0) === 6 + R.wagon.troops,
    `at the gate ${R.wagon.troops} troops climb out`,
  );
}
{
  const s = field();
  const d = wagon(s);
  put(s, 0, 4, d.x, d.y);
  run(s, 8);
  const at = d.x;
  s.troops = [];
  run(s, 5);
  ok(d.capBy === -1 && Math.abs(d.x - at) < 1, 'left alone it stops where it is');
  run(s, R.wagon.life + 1);
  ok(!s.drops.length, 'and is gone after a while');
}
{
  const s = field();
  const d = wagon(s);
  put(s, 0, 4, d.x, d.y);
  run(s, 8);
  const x = d.x;
  const was = hyp(base(s, 1).x - d.x, base(s, 1).y - d.y);
  put(s, 1, 4, d.x + 50, d.y);
  run(s, 0.4);
  const x1 = d.x;
  ok(d.mixed && Math.abs(x1 - x) < 1, 'a fight in its ring stops it');
  s.troops = s.troops.filter((t) => t.o === 1);
  if (!s.troops.length) put(s, 1, 4, d.x, d.y);
  const ev = run(s, 8);
  ok(
    ev.some((e) => e.k === 'haul' && e.o === 1 && e.was === 0) &&
      hyp(base(s, 1).x - d.x, base(s, 1).y - d.y) < was - 40,
    'whoever drives them off takes it to their own base',
  );
}
{
  const s = field();
  const d = wagon(s);
  const all = put(s, 0, 8, d.x, d.y);
  run(s, 8);
  const q = Sim.whither(d, 4);
  const at = [q.x, q.y];
  run(s, 4);
  ok(hyp(d.x - at[0], d.y - at[1]) < 8, 'where it will be can be told in advance');
  Sim.order(s, 0, all, d.x + 300, d.y);
  run(s, 6);
  ok(d.capBy === -1, 'troops sent elsewhere leave it behind');
}
{
  const s = field(4, [0, 0, 1, 1]);
  const d = wagon(s);
  put(s, 0, 3, d.x - 20, d.y);
  run(s, 5);
  put(s, 1, 3, d.x + 20, d.y);
  run(s, 2);
  ok(!d.mixed && d.capBy === 0, 'teammates walk it together');
  s.troops = s.troops.filter((t) => t.o === 1);
  run(s, 1);
  ok(d.capBy === 1 && d.cap === 1, 'and one goes on when the other falls');
}
{
  const s = field();
  const d = wagon(s);
  put(s, 0, 6, d.x, d.y);
  run(s, 8);
  const c = JSON.parse(JSON.stringify(s));
  run(s, 20);
  run(c, 20);
  ok(Sim.mark(s) === Sim.mark(c), 'a war saved with a wagon on the road goes on exactly alike');
}
{
  const road = (n, o, teams) => {
    const s = field(teams ? 4 : 2, teams);
    const d = wagon(s);
    const b = base(s, 0);
    const l = hyp(b.x - d.x, b.y - d.y);
    const u = (b.x - d.x) / l;
    const v = (b.y - d.y) / l;
    const x = d.x + u * 90;
    const y = d.y + v * 90;
    put(s, 0, n, d.x, d.y);
    if (o >= 0) {
      s.walls.push({
        id: s.next++,
        o,
        x1: x - v * 20,
        y1: y + u * 20,
        x2: x + v * 20,
        y2: y - u * 20,
        hp: R.wall.hp,
      });
    }
    return { s, d, x, y, u, v };
  };
  const secs = (r) => {
    let t = 0;
    while ((r.d.x - r.x) * r.u + (r.d.y - r.y) * r.v < 25 && t < 120) {
      run(r.s, 0.1);
      t += 0.1;
    }
    return t;
  };
  const free = secs(road(10, -1));
  const ten = secs(road(10, 1));
  const four = secs(road(4, 1));
  ok(
    ten > free + 5 && ten < free + 20 && four > ten + 5 && four < 60,
    `a rival wall holds a wagon up for ${(ten - free).toFixed(0)} s with ten beside it, ${(four - free).toFixed(0)} s with four`,
  );
  ok(
    Math.abs(secs(road(10, 0)) - free) < 0.5 &&
      Math.abs(secs(road(10, 1, [0, 0, 1, 1])) - secs(road(10, -1, [0, 0, 1, 1]))) < 0.5,
    "your own walls and a teammate's let it through",
  );
  const r = road(6, 1);
  const home = put(r.s, 1, 8, r.d.x + r.v * 200, r.d.y - r.u * 200);
  run(r.s, 14);
  ok(
    r.s.troops.some((t) => home.includes(t.id) && hyp(t.x - t.tx, t.y - t.ty) > 40) ||
      Sim.troopCount(r.s, 0) < 6,
    'whoever built it comes to see who is at their wall',
  );
  const h = road(6, 1);
  while (!h.d.bar) run(h.s, 0.1);
  const c = JSON.parse(JSON.stringify(h.s));
  run(h.s, 20);
  run(c, 20);
  ok(Sim.mark(h.s) === Sim.mark(c), 'a war saved at a roadblock goes on exactly alike');
}
{
  let bad = 0;
  for (const [k, n] of [
    ['mission', 4],
    ['coach', 4],
    ['', 3],
  ]) {
    const s = field(n);
    if (k) s[k] = { id: 'x' };
    s.nextDrop = 1;
    for (let i = 0; i < 30 * 45 * 8; i++) {
      s.ev.length = 0;
      Sim.step(s, H);
      bad += s.drops.some((d) => d.k === 'wagon');
      s.drops.length = 0;
    }
  }
  ok(!bad, 'none comes down in the campaign, the first war or with three players');
}
{
  let on = 0;
  let wagons = 0;
  let home = 0;
  let robbed = 0;
  for (let g = 0; g < 8; g++) {
    const s = Sim.create({ players: 4, seed: 40 + g, human: false });
    while (s.over === null && s.day < 25) {
      s.ev.length = 0;
      Sim.step(s, H);
      AI.step(s, H);
      for (const e of s.ev) {
        wagons += e.k === 'drop' && e.kind === 'wagon';
        home += e.k === 'open' && e.kind === 'wagon';
        robbed += e.k === 'haul' && e.was >= 0 && e.was !== e.o;
      }
    }
    on += s.over !== null;
  }
  ok(
    on === 8 && home > 3 && robbed > 0,
    `eight wars between computers all end: ${wagons} wagons, ${home} brought home, ${robbed} robbed on the way`,
  );
}
