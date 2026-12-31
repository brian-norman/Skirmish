// @ts-nocheck
// Does good play beat bigger numbers? Staged fights on open ground, and the rules around them.
// Other rule values can be tried without editing them: SET=charge.run=60,troop.turn=2 npx vitest run fights
import { expect, test } from 'vitest';
import * as Sim from '../../src/sim.ts';
import * as AI from '../../src/ai.ts';

const N = +process.env.N || 160;
for (const kv of (process.env.SET || '').split(',').filter(Boolean)) {
  const [k, v] = kv.split('=');
  const [x, y] = k.split('.');
  Sim.RULES[x][y] = +v;
}
const flat = (s) => {
  s.river = [];
  s.bridges = [];
  s.woods = [];
  s.hills = [];
  s.coast = [];
  s.lakes = [];
};
// groups: [owner, count, x, y, then] ; then = [x, y] to run at, or null to stand still
function fight(name, groups, want, land = {}) {
  test(name, () => playFight(name, groups, want, land));
}
function playFight(name, groups, want, land) {
  let won = 0;
  let kept = 0;
  for (let g = 0; g < N; g++) {
    const s = Sim.create({ players: 2, seed: g * 7 + 1, human: false });
    const proto = s.troops[0];
    s.nextDrop = 1e9;
    s.walls = [];
    s.structs = [];
    flat(s);
    Object.assign(s, land);
    if (land.rushing >= 0) s.players[land.rushing].rush = 1e9;
    s.troops = [];
    for (const [o, n, x, y, to, face = 0] of groups) {
      const ids = [];
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996;
        const r = Math.sqrt(i * 58);
        const X = x + Math.cos(a) * r;
        const Y = y + Math.sin(a) * r;
        const t = { ...proto, id: s.next++, o, x: X, y: Y, px: X, py: Y, tx: X, ty: Y, a: face };
        s.troops.push(t);
        ids.push(t.id);
      }
      if (to) Sim.order(s, o, ids, ...to);
    }
    for (let k = 0; k < 2400 && Sim.troopCount(s, 0) && Sim.troopCount(s, 1); k++) {
      Sim.step(s, 1 / 30);
      s.ev.length = 0;
    }
    const a = Sim.troopCount(s, 0);
    const b = Sim.troopCount(s, 1);
    if (a && !b) {
      won++;
      kept += a;
    } else if (a && b) won += 0.5;
  }
  const pc = Math.round((won / N) * 100);
  const good = pc >= want[0] && pc <= want[1];
  expect
    .soft(good, `${name}: ${pc}% (want ${want.join('-')}), keeps ${(kept / Math.max(1, won)).toFixed(1)}`)
    .toBeTruthy();
}
const C = [700, 550];
const W = Math.PI; // the defender stands at C and faces west
fight(
  '20 walk up to 20, no run-up',
  [
    [0, 20, 610, 550, C],
    [1, 20, ...C, null, W],
  ],
  [8, 45],
);
fight(
  '20 charge 20',
  [
    [0, 20, 450, 550, C],
    [1, 20, ...C, null, W],
  ],
  [55, 80],
);
fight(
  '20 charge 20 from behind',
  [
    [0, 20, 950, 550, C],
    [1, 20, ...C, null, W],
  ],
  [85, 100],
);
fight(
  '20 charge 26 from two sides',
  [
    [0, 10, 450, 550, C],
    [0, 10, 950, 550, C],
    [1, 26, ...C, null, W],
  ],
  [60, 92],
);
fight(
  '24 charge 30 from two sides',
  [
    [0, 12, 700, 300, C],
    [0, 12, 700, 800, C],
    [1, 30, ...C, null, W],
  ],
  [30, 70],
);
fight(
  '20 charge 30 head on',
  [
    [0, 20, 450, 550, C],
    [1, 30, ...C, null, W],
  ],
  [3, 30],
);
fight(
  'two charges meet, 20 v 20',
  [
    [0, 20, 450, 550, C],
    [1, 20, 950, 550, C, W],
  ],
  [40, 60],
);
fight(
  '20 stand against 40 charging',
  [
    [0, 20, ...C, null, W],
    [1, 40, 450, 550, C],
  ],
  [0, 6],
);

// Double time turns a short dash into a charge.
fight(
  '20 dash at 20 close by',
  [
    [0, 20, 550, 550, C],
    [1, 20, ...C, null, W],
  ],
  [15, 50],
);
fight(
  '20 dash at 20 close by, in double time',
  [
    [0, 20, 550, 550, C],
    [1, 20, ...C, null, W],
  ],
  [55, 85],
  { rushing: 0 },
);

// The lie of the land. The defender stands on a hill or in a forest, or the attacker comes out of one.
const on = [[...C, 95]];
fight(
  '20 charge 20 up a hill',
  [
    [0, 20, 450, 550, C],
    [1, 20, ...C, null, W],
  ],
  [12, 40],
  { hills: on },
);
fight(
  '30 charge 20 up a hill',
  [
    [0, 30, 450, 550, C],
    [1, 20, ...C, null, W],
  ],
  [55, 97],
  { hills: on },
);
fight(
  '20 walk at 20 on a hill',
  [
    [0, 20, 625, 550, C],
    [1, 20, ...C, null, W],
  ],
  [0, 12],
  { hills: on },
);
fight(
  '20 stand on a hill, 26 climb it',
  [
    [0, 20, ...C],
    [1, 26, 950, 550, C, W],
  ],
  [35, 65],
  { hills: on },
);
fight(
  '20 charge 20 in a forest, as anywhere else',
  [
    [0, 20, 450, 550, C],
    [1, 20, ...C, null, W],
  ],
  [50, 80],
  { woods: on },
);
fight(
  '20 walk at 20 on open ground',
  [
    [0, 20, 625, 550, C],
    [1, 20, ...C, null, W],
  ],
  [5, 40],
);

// A river is a line worth holding: those waiting on the bank stay out of it, and whoever wades up to them has no extra die.
const river = {
  river: [
    [560, -100],
    [560, 500],
    [560, 1400],
  ],
};
const bank = [608, 550];
fight(
  '26 wade at 20 on the bank',
  [
    [0, 26, 380, 550, bank],
    [1, 20, ...bank, null, W],
  ],
  [40, 85],
  river,
);
fight(
  '26 cross a bridge to 20 on the bank',
  [
    [0, 26, 380, 550, bank],
    [1, 20, ...bank, null, W],
  ],
  [85, 100],
  { ...river, bridges: [[560, 550, 1, 0]] },
);

test('a river is a line worth holding', () => {
  const scene = (theirs, to, post, seed = 7) => {
    const s = Sim.create({ players: 2, seed, human: false });
    const proto = s.troops[0];
    flat(s);
    Object.assign(s, { nextDrop: 1e9, walls: [], structs: [], troops: [] }, river);
    if (post) {
      s.structs.push({
        id: s.next++,
        k: 'barracks',
        o: 1,
        x: post[0],
        y: post[1],
        spawn: -1e6,
        capBy: -1,
        cap: 0,
      });
    }
    const put = (o, n, x, y) =>
      Array.from({ length: n }, (_, i) => {
        const X = x + (i % 2) * 13;
        const Y = y + (i >> 1) * 13;
        const id = s.next++;
        s.troops.push({ ...proto, id, o, x: X, y: Y, px: X, py: Y, tx: X, ty: Y });
        return id;
      });
    put(1, 12, 625, 510);
    const ids = put(0, 6, ...theirs);
    if (to) Sim.order(s, 0, ids, ...to);
    let wet = 0;
    let dice = 0;
    let coming = 0;
    for (let k = 0; k < 900; k++) {
      Sim.step(s, 1 / 30);
      if (s.troops.some((t) => t.o === 0 && Sim.inWater(s, t.x, t.y) && t.moving)) coming++;
      wet = Math.max(wet, s.troops.filter((t) => t.o === 1 && Sim.inWater(s, t.x, t.y)).length);
      for (const e of s.ev) {
        if (e.k === 'duel') {
          for (const [, , more, id] of [e.a, e.b]) {
            const t = s.troops.find((t) => t.id === id);
            if (t && Sim.inWater(s, t.x, t.y)) dice = Math.max(dice, more);
          }
        }
      }
      s.ev.length = 0;
    }
    return { s, wet, dice, coming };
  };
  const wade = scene([400, 520], [660, 540]);
  expect
    .soft(wade.coming > 30 && wade.wet === 0, 'idle troops wait on the bank for rivals wading across')
    .toBeTruthy();
  expect.soft(wade.dice, 'nobody in the water rolls an extra die').toBe(0);
  const across = scene([505, 510]);
  expect
    .soft(across.wet === 0 && Sim.troopCount(across.s, 0) === 6, 'and leave those on the other bank alone')
    .toBeTruthy();
  let saved = 0;
  for (let g = 0; g < 40; g++) {
    const { s } = scene([565, 510], null, [630, 480], g * 7 + 1);
    saved += s.structs[0].o === 1 && !Sim.troopCount(s, 0);
  }
  expect
    .soft(saved, `but go in to save a building from rivals standing in the river (${saved} of 40)`)
    .toBeGreaterThan(28);
});

// Climbing is slow and coming down is fast, but only up and down the slope.

test('climbing is slow and coming down is fast', () => {
  const H = Sim.RULES.hill;
  const R = 95;
  const walk = (x1, y1, x2, y2, hills) => {
    const s = Sim.create({ players: 2, seed: 7, human: false });
    const t = { ...s.troops[0], x: x1, y: y1, px: x1, py: y1, tx: x1, ty: y1, run: 0 };
    flat(s);
    Object.assign(s, { nextDrop: 1e9, walls: [], structs: [], troops: [t], hills });
    Sim.order(s, 0, [t.id], x2, y2);
    let n = 0;
    while (t.moving && n < 900) {
      Sim.step(s, 1 / 30);
      n++;
    }
    return { secs: n / 30 };
  };
  const [x, y] = C;
  const hill = [[x, y, R]];
  const none = walk(x - R, y, x - R * 0.4, y, []).secs;
  const up = walk(x - R, y, x - R * 0.4, y, hill).secs;
  const down = walk(x - R * 0.4, y, x - R, y, hill).secs;
  const near = (a, b) => Math.abs(a - b) < 0.1;
  expect
    .soft(
      near(up, none / H.up) && near(down, none / H.down),
      `climbing takes ${up.toFixed(1)} s, coming down ${down.toFixed(1)}, the same way on the flat ${none.toFixed(1)}`,
    )
    .toBeTruthy();
  expect
    .soft(
      near(walk(x - 20, y, x + 20, y, hill).secs, walk(x - 20, y, x + 20, y, []).secs),
      'the top is level',
    )
    .toBeTruthy();
  const over = walk(x - R, y, x + R, y, hill).secs / walk(x - R, y, x + R, y, []).secs;
  expect
    .soft(
      over,
      `going over the top takes ${over.toFixed(2)} times as long as flat ground, so nobody needs to go round`,
    )
    .toBeLessThan(1.15);
});

// An ambush needs no rule of its own: whoever lets a column pass a forest and then falls on it hits it from behind. And however many reasons there are for an extra die, it is one: a second reason wins ties.

test('an ambush from a forest needs no rule of its own', () => {
  const crowd = (s, proto, o, n, x, y) =>
    Array.from({ length: n }, (_, i) => {
      const a = i * 2.39996;
      const r = Math.sqrt(i * 58);
      const X = x + Math.cos(a) * r;
      const Y = y + Math.sin(a) * r;
      const id = s.next++;
      s.troops.push({ ...proto, id, o, x: X, y: Y, px: X, py: Y, tx: X, ty: Y, a: W / 2 });
      return id;
    });
  let won = 0;
  let most = 0;
  for (let g = 0; g < N; g++) {
    const s = Sim.create({ players: 2, seed: g * 7 + 1, human: false });
    const proto = s.troops[0];
    flat(s);
    Object.assign(s, { nextDrop: 1e9, walls: [], structs: [], troops: [], woods: [[...C, 80]] });
    const us = crowd(s, proto, 0, 16, ...C);
    const them = crowd(s, proto, 1, 20, 350, 680);
    Sim.order(s, 1, them, 1050, 680);
    let out = false;
    for (let k = 0; k < 2400 && Sim.troopCount(s, 0) && Sim.troopCount(s, 1); k++) {
      const f = s.troops.filter((t) => t.o === 1);
      const x = f.reduce((n, t) => n + t.x, 0) / f.length;
      const y = f.reduce((n, t) => n + t.y, 0) / f.length;
      out ||= x > C[0];
      if (out && k % 20 === 0) Sim.order(s, 0, us, f.some((t) => t.moving) ? x + 25 : x, y);
      Sim.step(s, 1 / 30);
      for (const e of s.ev) if (e.k === 'duel') most = Math.max(most, e.a[2], e.b[2]);
      s.ev.length = 0;
    }
    won += Sim.troopCount(s, 0) && !Sim.troopCount(s, 1) ? 1 : 0;
  }
  expect
    .soft(won / N, `16 in a forest fall on 20 walking past, and win ${Math.round((100 * won) / N)}%`)
    .toBeGreaterThan(0.75);
  expect.soft(most, 'extra dice do not add up').toBe(1);
});

test('reasons for an extra die do not add up, but a second one wins ties', () => {
  const all = { a: [0, 0], b: [0, 0], c: [0, 0] }; // ties: how many, and how many went to whoever stands on the hill
  for (const [k, castles] of [
    ['a', [1]],
    ['b', []],
    ['c', [0, 1]],
  ]) {
    for (let g = 0; g < 300; g++) {
      const s = Sim.create({ players: 2, seed: g * 7 + 1, human: false });
      const proto = s.troops[0];
      flat(s);
      Object.assign(s, { nextDrop: 1e9, walls: [], hills: [[...C, 95]] });
      s.structs = castles.map((o) => ({
        id: s.next++,
        k: 'castle',
        o,
        x: C[0],
        y: C[1] + (o ? 60 : -60),
        spawn: 0,
        capBy: -1,
        cap: 0,
      }));
      s.troops = [
        [0, C[0] - 48, 0, 100],
        [1, C[0] - 30, W, 0],
      ].map(([o, x, a, run]) => ({
        ...proto,
        id: s.next++,
        o,
        x,
        y: C[1],
        px: x,
        py: C[1],
        tx: o ? x : C[0],
        ty: C[1],
        a,
        run,
        moving: !o,
      })); // one ring apart
      while (!s.ev.some((e) => e.k === 'duel') && s.t < 3) Sim.step(s, 1 / 30);
      const e = s.ev.find((e) => e.k === 'duel');
      if (!e || e.a[1] !== e.b[1]) continue;
      all[k][0]++;
      all[k][1] += e.trump && e.w >= 0 && (e.w ? e.b : e.a)[0] === 1;
    }
  }
  expect
    .soft(
      all.a[0] > 20 && all.a[1] === all.a[0],
      `a castle on a hill wins ties against a charge (${all.a.join(', ')})`,
    )
    .toBeTruthy();
  expect.soft(all.b[0] > 20 && all.b[1] === 0, 'a hill alone does not').toBeTruthy();
  expect.soft(all.c[0] > 20 && all.c[1] === 0, 'and two reasons against two are even').toBeTruthy();
});

// Idle troops help nearby, go home afterwards, and do not wander off to things far away.
function idle(name, foes, at, check) {
  test(`idle troops: ${name}`, () => playIdle(name, foes, at, check));
}
function playIdle(name, foes, at, check) {
  const s = Sim.create({ players: 2, seed: 7, human: false });
  s.nextDrop = 1e9;
  flat(s);
  const b = s.structs.find((q) => q.o === 0);
  s.structs = s.structs.filter((q) => q.k === 'base');
  s.structs.find((q) => q.o === 1).spawn = b.spawn = -1e6;
  const dir = b.x < s.w / 2 ? 1 : -1;
  const post = {
    id: s.next++,
    k: 'barracks',
    o: 0,
    x: b.x + dir * 200,
    y: b.y,
    spawn: -1e6,
    capBy: -1,
    cap: 0,
  };
  s.structs.push(post);
  const proto = s.troops[0];
  s.troops = s.troops.filter((t) => t.o === 0);
  for (let i = 0; i < foes; i++) {
    const x = b.x + dir * (at + 120) + (i % 4) * 13;
    const y = b.y + (i >> 2) * 13;
    s.troops.push({ ...proto, id: s.next++, o: 1, x, y, px: x, py: y, tx: x, ty: y });
  }
  Sim.order(
    s,
    1,
    s.troops.filter((t) => t.o === 1).map((t) => t.id),
    b.x + dir * at,
    b.y,
  );
  let far = 0;
  for (let k = 0; k < 1500; k++) {
    Sim.step(s, 1 / 30);
    s.ev.length = 0;
    for (const t of s.troops) if (t.o === 0) far = Math.max(far, Math.hypot(t.x - t.tx, t.y - t.ty));
  }
  const good = check(s, post, far);
  expect
    .soft(
      good,
      `${name}: ours ${Sim.troopCount(s, 0)}, theirs ${Sim.troopCount(s, 1)}, went up to ${far.toFixed(0)} from their posts`,
    )
    .toBeTruthy();
}
const home = (s) => s.troops.every((t) => t.o !== 0 || Math.hypot(t.x - t.tx, t.y - t.ty) < 20);
idle(
  'five raid an outpost near the base',
  5,
  200,
  (s, post, far) => post.o === 0 && !Sim.troopCount(s, 1) && far > 60 && home(s),
);
idle(
  'five stand about far away',
  5,
  620,
  (s, post, far) => Sim.troopCount(s, 1) === 5 && far < 60 && home(s),
);

// Idle troops with nothing else to do pull down rival walls near their post, and only those.

test('idle troops pull down rival walls near their post, and only those', () => {
  const scene = (foe) => {
    const s = Sim.create({ players: 2, seed: 7, human: false });
    s.nextDrop = 1e9;
    flat(s);
    s.structs = s.structs.filter((q) => q.k === 'base');
    for (const b of s.structs) b.spawn = -1e6;
    const x = s.w / 2;
    const y = s.h / 2;
    const proto = s.troops[0];
    s.walls = [];
    s.troops = [];
    const put = (o, n, X, Y) => {
      for (let i = 0; i < n; i++) {
        const a = X + (i % 4) * 13;
        const b = Y + (i >> 2) * 13;
        s.troops.push({ ...proto, id: s.next++, o, x: a, y: b, px: a, py: b, tx: a, ty: b });
      }
    };
    put(0, 8, x, y);
    if (foe) {
      (put(1, 6, x - 95, y - 5),
        s.troops.forEach((t) => {
          if (t.o === 1) {
            t.x += 25;
            t.px = t.tx = t.x;
          }
        }));
    }
    s.players[1].inv.wall = s.players[0].inv.wall = 9;
    const w = (o, X) => Sim.placeWall(s, o, { x1: X, y1: y - 20, x2: X, y2: y + 20 }).id;
    return {
      s,
      near: w(1, x + 95),
      far: w(1, x + 320),
      own: w(0, x + 160),
      run(n, f) {
        for (let k = 0; k < n * 30; k++) {
          Sim.step(s, 1 / 30);
          s.ev.length = 0;
          f?.();
        }
      },
    };
  };
  const has = (s, id) => s.walls.some((w) => w.id === id);
  const a = scene(false);
  a.run(32);
  expect
    .soft(
      !has(a.s, a.near) && has(a.s, a.far) && has(a.s, a.own),
      'idle troops pull down the near rival wall, not the far one or their own',
    )
    .toBeTruthy();
  a.run(6);
  expect.soft(home(a.s), 'and walk back afterwards').toBeTruthy();
  const b = scene(true);
  let early = false;
  b.run(3, () => {
    if (Sim.troopCount(b.s, 1)) early ||= b.s.walls.some((w) => w.id === b.near && w.hp < Sim.RULES.wall.hp);
  });
  expect.soft(early, 'rivals come first: no wall is touched while they are close').toBeFalsy();
  const c = scene(false);
  Sim.order(
    c.s,
    0,
    c.s.troops.map((t) => t.id),
    300,
    300,
  );
  c.run(1);
  expect
    .soft(
      c.s.troops.every((t) => t.moving),
      'an order overrides it',
    )
    .toBeTruthy();
});

// Every kind of crate does its job, and wars saved before crates existed still load.
test.each(['reinforce', 'strike', 'rush', 'turncoat'])('a crate with %s does its job', (k) => {
  const s = Sim.create({ players: 3, seed: 5, human: false });
  s.nextDrop = 1e9;
  s.walls = [];
  flat(s);
  const x = s.w / 2;
  const y = s.h / 2;
  s.structs = s.structs.filter((b) => b.k === 'base');
  s.drops.push({ id: s.next++, k, x, y, at: 0, capBy: -1, cap: 0 });
  let i = 0;
  for (const t of s.troops) {
    if (t.o === 0) {
      t.x = t.tx = x + (i % 4) * 12;
      t.y = t.ty = y + (i++ >> 2) * 12;
    }
  }
  const was = [0, 1, 2].map((p) => Sim.troopCount(s, p));
  const secs = Sim.RULES.supply.open + 0.3;
  let open = null;
  for (let n = 0; n < secs * 30; n++) {
    s.ev.length = 0;
    Sim.step(s, 1 / 30);
    open ||= s.ev.find((e) => e.k === 'open');
  }
  const got = Sim.troopCount(s, 0) - was[0];
  expect
    .soft(
      open &&
        open.o === 0 &&
        !s.drops.length &&
        (k === 'reinforce'
          ? got >= 10
          : k === 'turncoat'
            ? got >= open.n && open.n > 3
            : k === 'rush'
              ? s.players[0].rush > s.t
              : s.players[0].inv.strike === 1),
      `crate: ${k}`,
    )
    .toBeTruthy();
  if (k === 'strike') {
    const b = s.structs.find((q) => q.o === 1);
    const before = Sim.troopCount(s, 1);
    expect
      .soft(
        Sim.apply(s, 0, ['put', 'strike', b.x, b.y]) && !Sim.apply(s, 0, ['put', 'strike', b.x, b.y]),
        'one airstrike can be used once',
      )
      .toBeTruthy();
    for (let n = 0; n < 75; n++) Sim.step(s, 1 / 30);
    expect.soft(Sim.troopCount(s, 1), 'the airstrike lands').toBeLessThan(before - 2);
  }
});

test('an airstrike is used once, and a war saved before crates carries on', () => {
  const s = JSON.parse(JSON.stringify(Sim.create({ players: 4, seed: 3 })));
  for (const k of ['drops', 'bombs', 'nextDrop', 'crates']) delete s[k];
  for (const p of s.players) {
    delete p.inv.strike;
    delete p.rush;
  }
  for (const t of s.troops) delete t.run;
  Sim.fit(s);
  let dropped = false;
  for (let n = 0; n < 1500; n++) {
    Sim.step(s, 1 / 30);
    dropped ||= s.drops.length > 0;
    s.ev.length = 0;
  }
  expect
    .soft(
      dropped && s.troops.every((t) => Number.isFinite(t.x + t.y)),
      'a war saved before crates carries on',
    )
    .toBeTruthy();
});

// Forests hide people, bridges are dry, and old wars without either still load.

test('a forest hides people', () => {
  const s = Sim.create({ players: 2, seed: 7, human: false });
  const proto = s.troops[0];
  flat(s);
  s.nextDrop = 1e9;
  s.walls = [];
  s.structs = [];
  s.troops = [];
  s.woods = [[600, 500, 60]];
  const put = (o, x, y) => {
    const t = { ...proto, id: s.next++, o, x, y, px: x, py: y, tx: x, ty: y, moving: false };
    s.troops.push(t);
    return t;
  };
  const a = put(0, 600, 500);
  const b = put(1, 600, 400);
  Sim.step(s, 1 / 30);
  expect
    .soft(
      Sim.hidden(s, a, 1) && !Sim.hidden(s, a, 0) && !Sim.hidden(s, b, 0),
      'a forest hides you from rivals only',
    )
    .toBeTruthy();
  b.y = b.ty = 460;
  expect.soft(Sim.hidden(s, a, 1), 'until they are close').toBeFalsy();
  s.players[0].inv.barracks = 1;
  s.troops = [];
  expect
    .soft(
      Sim.blockedAt(s, 0, 'barracks', 600, 500) && !Sim.blockedAt(s, 0, 'barracks', 600, 400),
      'no building among the trees',
    )
    .toBeTruthy();
});

test('troops take a bridge if it is near', () => {
  const cross = (bridges) => {
    const s = Sim.create({ players: 2, seed: 7, human: false });
    const proto = s.troops[0];
    flat(s);
    s.nextDrop = 1e9;
    s.walls = [];
    s.structs = [];
    s.troops = [];
    s.river = [
      [700, -100],
      [700, 500],
      [700, 1400],
    ];
    s.bridges = bridges;
    for (let i = 0; i < 30; i++) {
      const x = 450 + (i % 6) * 13;
      const y = 500 + ((i / 6) | 0) * 13;
      s.troops.push({ ...proto, id: s.next++, o: 0, x, y, px: x, py: y, tx: x, ty: y });
    }
    Sim.apply(s, 0, ['go', 950, 530, '*']);
    let secs = 0;
    let wet = 0;
    while (s.troops.some((t) => t.x < 760) && secs < 60) {
      Sim.step(s, 1 / 30);
      secs += 1 / 30;
      s.ev.length = 0;
      wet += s.troops.filter((t) => Sim.inWater(s, t.x, t.y)).length / 30;
    }
    return { secs, wet: wet / 30 };
  };
  const wade = cross([]);
  const dry = cross([[700, 600, 1, 0]]);
  const far = cross([[700, 1000, 1, 0]]);
  console.log(
    `     wading ${wade.secs.toFixed(1)} s, by bridge ${dry.secs.toFixed(1)} s with ${dry.wet.toFixed(1)} s each in the water`,
  );
  expect.soft(dry.secs < wade.secs + 1 && dry.wet < 0.5, 'troops take a nearby bridge').toBeTruthy();
  expect.soft(Math.abs(far.secs - wade.secs), 'and wade when it is too far').toBeLessThan(0.5);
});

test('a war saved before forests and hills carries on', () => {
  const s = JSON.parse(JSON.stringify(Sim.create({ players: 4, seed: 3 })));
  for (const k of ['woods', 'hills', 'bridges']) delete s[k];
  for (const t of s.troops) {
    delete t.land;
    delete t.lurk;
  }
  Sim.fit(s);
  Sim.apply(s, 0, ['go', 900, 700, '*']);
  for (let n = 0; n < 900; n++) {
    Sim.step(s, 1 / 30);
    s.ev.length = 0;
  }
  expect
    .soft(
      Number.isFinite(Sim.mark(s)) && s.troops.every((t) => Number.isFinite(t.x + t.y)),
      'a war saved before forests and hills carries on',
    )
    .toBeTruthy();
});

// Whoever mends (only ever in the campaign) gets broken walls back at dawn, unless a rival stands in the gap. Everyone else loses them for good.

test('whoever mends gets broken walls back at dawn', () => {
  const night = (mends, guard) => {
    const s = Sim.create({ players: 2, seed: 7, human: false });
    const proto = s.troops[0];
    flat(s);
    s.nextDrop = 1e9;
    s.walls = [];
    s.structs = s.structs.filter((b) => b.k === 'base');
    for (const b of s.structs) b.spawn = -1e6;
    s.troops = [];
    s.mission = { id: 'x' };
    s.players[1].mends = mends;
    s.players[1].inv.wall = 9;
    s.players[0].inv.strike = 1;
    const x = s.w / 2;
    const y = s.h / 2;
    const put = (X) =>
      s.troops.push({ ...proto, id: s.next++, o: 0, x: X, y, px: X, py: y, tx: X, ty: y, moving: false });
    Sim.placeWall(s, 1, { x1: x, y1: y - 20, x2: x, y2: y + 20 });
    const far = Sim.placeWall(s, 1, { x1: x + 300, y1: y - 20, x2: x + 300, y2: y + 20 });
    far.hp = 9;
    Sim.apply(s, 0, ['put', 'strike', x, y]);
    for (let n = 0; n < 90; n++) Sim.step(s, 1 / 30);
    const down = s.walls.length;
    s.t = 44.9;
    if (guard) put(x + 10);
    s.ev.length = 0;
    Sim.step(s, 0.2);
    Sim.step(s, 1 / 30);
    return {
      down,
      up: s.walls.length,
      hp: s.walls.find((w) => w.id === far.id).hp,
      told: s.ev.some((e) => e.k === 'mend'),
      rubble: s.players[1].rubble?.length || 0,
    };
  };
  const a = night(true);
  const b = night(true, true);
  const c = night(false);
  expect
    .soft(
      a.down === 1 && a.up === 2 && a.hp === 80 && a.told && !a.rubble,
      'walls that mend are whole at dawn',
    )
    .toBeTruthy();
  expect.soft(b.up === 1 && b.rubble === 1, 'but not where a rival stands in the gap').toBeTruthy();
  expect.soft(c.up === 1 && c.hp === 9, 'and nobody else gets theirs back').toBeTruthy();
});

// Quick fingers open a crate in half the time. A hoard stays shut for its owner, never expires, and opens for a rival once the guards are gone.

test('quick fingers and hoards', () => {
  const open = (o, how) => {
    const s = Sim.create({ players: 2, seed: 7, human: false });
    const proto = s.troops[0];
    flat(s);
    s.nextDrop = 1e9;
    s.walls = [];
    for (const b of s.structs) b.spawn = -1e6;
    const x = s.w / 2;
    const y = s.h / 2;
    s.troops = [{ ...proto, id: s.next++, o, x, y, px: x, py: y, tx: x, ty: y, moving: false }];
    if (how === 'quick') s.players[o].quick = true;
    s.drops = [
      { id: s.next++, k: 'strike', x, y, at: 0, capBy: -1, cap: 0, ...(how === 'own' ? { own: 1 } : {}) },
    ];
    for (let n = 1; n < 2400; n++) {
      Sim.step(s, 1 / 30);
      if (!s.drops.length) return n / 30;
    }
    return 0;
  };
  const slow = open(0);
  const quick = open(0, 'quick');
  expect
    .soft(
      quick > 3 && Math.abs(slow / quick - 2) < 0.1,
      `quick fingers open a crate in ${quick.toFixed(1)} s, others in ${slow.toFixed(1)} s`,
    )
    .toBeTruthy();
  expect.soft(open(1, 'own'), 'a hoard stays shut for its owner, and stays').toBe(0);
  expect.soft(Math.abs(open(0, 'own') - slow), 'and opens for a rival').toBeLessThan(0.1);
});

// The crown and the last stand.

test('the crown and the last stand', () => {
  const s = Sim.create({ players: 3, seed: 5, human: false });
  const proto = s.troops[0];
  const C = Sim.RULES.crown;
  const S = Sim.RULES.stand;
  s.nextDrop = 1e9;
  flat(s);
  for (const b of s.structs) b.spawn = -1e6;
  const base = (o) => s.structs.find((b) => b.k === 'base' && b.o === o);
  const add = (o, n, x, y) => {
    for (let i = 0; i < n; i++) {
      const X = x + (i % 8) * 13;
      const Y = y + (i >> 3) * 13;
      s.troops.push({ ...proto, id: s.next++, o, x: X, y: Y, px: X, py: Y, tx: X, ty: Y, moving: false });
    }
  };
  const seen = [];
  const run = (secs) => {
    for (let n = 0; n < secs * 30; n++) {
      s.ev.length = 0;
      Sim.step(s, 1 / 30);
      seen.push(...s.ev.filter((e) => /crown|stand|take/.test(e.k)));
    }
  };
  run(5);
  expect
    .soft(s.crown === -1 && !s.players.some((p) => p.stand), 'an even start has no crown and no last stand')
    .toBeTruthy();
  s.t = C.from;
  const b0 = base(0);
  add(0, 60, b0.x - 50, b0.y - 50);
  run(1.1);
  expect
    .soft(
      s.crown === 0 && s.players[1].stand && s.players[2].stand && !s.players[0].stand,
      'the strongest is crowned and the outnumbered make a last stand',
    )
    .toBeTruthy();
  const post = s.structs.find((b) => b.k === 'barracks');
  post.o = 0;
  s.troops = s.troops.filter((t) => t.o !== 2 || Math.hypot(t.x - post.x, t.y - post.y) > 300);
  add(1, 5, post.x - 30, post.y + 30);
  const was = Sim.troopCount(s, 1);
  run(13);
  expect
    .soft(
      post.o === 1 && Sim.troopCount(s, 1) === was + C.barracks,
      'taking a building from the crown brings troops',
    )
    .toBeTruthy();
  const gate = () => s.walls.filter((w) => w.o === 2).length;
  const full = gate();
  s.walls = s.walls.filter((w) => w.o !== 2 || w.id % 2);
  const holed = gate();
  Sim.mendGate(s, 2);
  expect.soft(holed < full && gate() === full, 'its gate is mended whole').toBeTruthy();
  s.t = 3 * Sim.RULES.daySeconds + 5;
  s.day = 3;
  run(S.days * Sim.RULES.daySeconds);
  expect.soft(s.players[2].stand, 'a last stand runs out').toBeFalsy();
});

// A duel has a crown too, and whoever is behind in it trains faster, up to a limit. Neither goes for two left of three, two teams or the campaign.

test('the crown and the help in a duel', () => {
  const C = Sim.RULES.crown;
  const most = Sim.RULES.behind.most;
  const war = (extra, set, players = 2, teams = null) => {
    const s = Sim.create({ players, seed: 7, human: false, teams });
    const proto = s.troops[0];
    flat(s);
    s.nextDrop = 1e9;
    s.t = C.from;
    for (const b of s.structs) b.spawn = 0;
    const b = s.structs.find((q) => q.k === 'base' && q.o === 0);
    for (let i = 0; i < extra; i++) {
      const x = b.x + (i % 8) * 13 - 50;
      const y = b.y + (i >> 3) * 13 - 50;
      s.troops.push({ ...proto, id: s.next++, o: 0, x, y, px: x, py: y, tx: x, ty: y, moving: false });
    }
    set?.(s);
    for (let n = 0; n < 31; n++) Sim.step(s, 1 / 30);
    return s;
  };
  const spurs = (s) => s.players.map((p) => p.spur).join();
  const even = war(0);
  const near = war(2);
  const far = war(30);
  expect
    .soft(even.crown === -1 && spurs(even) === '1,1', 'an even duel has no crown and spurs nobody')
    .toBeTruthy();
  expect
    .soft(
      near.crown === -1 && near.players[1].spur > 1 && near.players[1].spur < most,
      'a little behind in a duel, you train a little faster',
    )
    .toBeTruthy();
  expect
    .soft(
      far.crown === 0 && spurs(far) === `1,${most}`,
      'the stronger of two is crowned, and the help has a limit',
    )
    .toBeTruthy();
  {
    const s = far;
    const b = s.structs.find((q) => q.k === 'base' && q.o === 1);
    const was = b.spawn;
    Sim.step(s, 1 / 30);
    expect
      .soft(
        Math.abs((b.spawn - was) * 30 * Sim.RULES.base.spawnHours * Sim.HOUR - most),
        `it trains ${most} times as fast`,
      )
      .toBeLessThan(1e-6);
  }
  const none = (s) => s.crown === -1 && s.players.every((p) => p.spur === 1);
  expect
    .soft(
      none(
        war(
          30,
          (s) => {
            s.players[2].alive = false;
          },
          3,
        ),
      ) &&
        none(war(30, null, 4, [0, 0, 1, 1])) &&
        none(
          war(30, (s) => {
            s.mission = { id: 'x' };
          }),
        ),
      'none of it with two left of three, two teams or in the campaign',
    )
    .toBeTruthy();
  const old = JSON.parse(JSON.stringify(far));
  for (const p of old.players) delete p.spur;
  Sim.fit(old);
  expect
    .soft(
      old.players.every((p) => p.spur === 1),
      'and an older save still loads',
    )
    .toBeTruthy();
});

// The hard computer builds under its castle, and leaves a few at an outpost while a third side could walk in. The campaign's rivals do neither.

test('the hard computer builds under its castle, and guards its outposts', () => {
  const post = (players, level, seed, mind) => {
    const s = Sim.create({ players, seed, human: false, shape: 'plains', climate: 'meadow' });
    const b = s.structs.find((q) => q.k === 'base' && q.o === 0);
    const x = b.x + (b.x < s.w / 2 ? 230 : -230);
    const y = b.y;
    flat(s);
    s.nextDrop = 1e9;
    for (const p of s.players) p.ai = p.id === 0;
    if (mind) {
      s.players[0].mind = mind;
      s.mission = { id: 'x' };
    }
    s.structs = s.structs.filter((q) => q.k === 'base');
    s.structs.push({ id: s.next++, k: 'castle', o: 0, x, y, spawn: 0, capBy: -1, cap: 0 });
    s.players[0].inv = { barracks: 1, castle: 0, wall: 0, strike: 0 };
    for (let n = 0; n < 30 * 9; n++) {
      s.ev.length = 0;
      Sim.step(s, 1 / 30);
      AI.step(s, 1 / 30, level);
    }
    const k = s.structs.find((q) => q.k === 'barracks' && q.o === 0);
    return {
      built: !!k,
      under: k && Math.hypot(k.x - x, k.y - y) < Sim.RULES.castle.aura,
      guards: s.troops.filter((t) => t.o === 0 && Math.hypot(t.tx - x, t.ty - y) < 90).length,
    };
  };
  const all = (...a) => [1, 2, 3, 4, 5, 6, 7, 8].map((g) => post(a[0], a[1], g, a[2]));
  const hard = all(3, 'hard');
  const duel = all(2, 'hard');
  const mason = all(3, 'hard', 'mason');
  const n = (r, f) => r.filter(f).length;
  const few = AI.LEVELS.hard.keep;
  const often = (level) => {
    let k = 0;
    for (let g = 1; g <= 40; g++) k += !!post(3, level, g).under;
    return k;
  };
  const strict = often('hard');
  const loose = often('normal'); // now and then chance puts one elsewhere, so many wars
  expect
    .soft(
      hard.every((r) => r.built) && strict >= 32 && loose < strict * 0.8,
      `the hard computer builds under its castle (${strict} of 40, normal ${loose})`,
    )
    .toBeTruthy();
  expect
    .soft(
      hard.every((r) => r.guards >= few) && n(duel, (r) => r.guards >= few) < 8,
      `and guards its outposts (${n(hard, (r) => r.guards >= few)} of 8), but not in a duel (${n(duel, (r) => r.guards >= few)})`,
    )
    .toBeTruthy();
  expect
    .soft(
      n(mason, (r) => r.under) < 8 && n(mason, (r) => r.guards >= few) < 8,
      'the campaign keeps its own ways',
    )
    .toBeTruthy();
});

// It counts who is already on the way: a few raiders at an outpost do not empty the base, and a crate that more rivals are making for is left to them.

test('the hard computer counts who is already on the way', () => {
  const scene = (tally) => {
    AI.MINDS.trial = { ...AI.LEVELS.hard, tally, guard: 0, keep: 0, temper: false };
    const s = Sim.create({ players: 3, seed: 5, human: false, shape: 'plains', climate: 'meadow' });
    const proto = s.troops[0];
    flat(s);
    s.nextDrop = 1e9;
    s.walls = [];
    s.troops = [];
    for (const p of s.players) {
      p.ai = p.id === 0;
      p.inv = { barracks: 0, castle: 0, wall: 0, strike: 0 };
    }
    s.players[0].mind = 'trial';
    const b = s.structs.find((q) => q.k === 'base' && q.o === 0);
    const dir = b.x < s.w / 2 ? 1 : -1;
    s.structs = [b];
    b.spawn = -1e6;
    const put = (o, n, x, y) => {
      const ids = [];
      for (let i = 0; i < n; i++) {
        const X = x + (i % 6) * 13;
        const Y = y + ((i / 6) | 0) * 13;
        s.troops.push({ ...proto, id: s.next++, o, x: X, y: Y, px: X, py: Y, tx: X, ty: Y, moving: false });
        ids.push(s.next - 1);
      }
      return ids;
    };
    return {
      s,
      b,
      dir,
      put,
      go(secs) {
        for (let n = 0; n < 30 * secs; n++) {
          s.ev.length = 0;
          Sim.step(s, 1 / 30);
          AI.step(s, 1 / 30, 'hard');
        }
      },
    };
  };
  const sent = (tally) => {
    const { s, b, dir, put, go } = scene(tally);
    const x = b.x + dir * 420;
    s.structs.push({ id: s.next++, k: 'barracks', o: 0, x, y: b.y, spawn: -1e6, capBy: -1, cap: 0 });
    put(0, 40, b.x - 30, b.y - 40);
    put(1, 5, x + dir * 110, b.y);
    go(5);
    return s.troops.filter((t) => t.o === 0 && t.moving && Math.hypot(t.tx - x, t.ty - b.y) < 40).length;
  };
  const a = sent(true);
  const b = sent(false);
  expect
    .soft(a >= 5 && a <= 12 && b > a * 1.5, `the hard computer sends ${a} against five raiders, not ${b}`)
    .toBeTruthy();
  const crate = (tally, k = 'reinforce', n = 24) => {
    const { s, b, dir, put, go } = scene(tally);
    const x = b.x + dir * 300;
    s.drops.push({ id: s.next++, k, x, y: b.y, at: 0, capBy: -1, cap: 0 });
    put(0, k === 'siege' ? 30 : 12, b.x, b.y + 50);
    Sim.order(s, 1, put(1, n, x + dir * 260, b.y), x, b.y);
    go(2);
    return s.troops.some((t) => t.o === 0 && t.moving && Math.hypot(t.tx - x, t.ty - b.y) < 40);
  };
  expect
    .soft(!crate(true) && crate(false), 'and leaves a crate that a bigger crowd is making for')
    .toBeTruthy();
  expect
    .soft(
      !crate(true, 'siege', 40) && crate(false, 'siege', 40) && crate(true, 'siege', 8),
      'it goes for a siege crate only with enough to take it',
    )
    .toBeTruthy();
  delete AI.MINDS.trial;
});

// Everyone is offered the same two things at dawn, the ones announced the day before. The dead get nothing, and choosing leaves the others' offers alone.

test('everyone is offered the same two things at dawn', () => {
  const dawn = (s) => {
    s.t = (s.day + 1) * Sim.RULES.daySeconds;
    s.ev.length = 0;
    Sim.step(s, 1 / 30);
  };
  const seen = {};
  let same = true;
  let told = true;
  let own = true;
  let dead = true;
  let marked = true;
  for (let seed = 1; seed <= 40; seed++) {
    const s = Sim.create({ players: 4, seed, human: false });
    s.nextDrop = 1e9;
    s.troops = [];
    s.players[3].alive = false;
    let next = null;
    for (let d = 0; d < 10; d++) {
      dawn(s);
      const [a, b, c, x] = s.players.map((p) => p.offer);
      const pair = a.join();
      seen[pair] = (seen[pair] || 0) + 1;
      same &&= a.length === 2 && a[0] !== a[1] && b.join() === pair && c.join() === pair;
      told &&= !next || next === pair;
      dead &&= x === null;
      next = s.morrow.join();
      const m = Sim.mark(s);
      const was = s.morrow;
      s.morrow = [...was].reverse();
      marked &&= Sim.mark(s) !== m;
      s.morrow = was;
      Sim.choose(s, 0, 0);
      own &&=
        !s.players[0].offer && b.join() === pair && s.players[1].offer === b && s.morrow.join() === next;
    }
  }
  const n = Object.values(seen).reduce((a, b) => a + b);
  const air = Object.entries(seen).reduce((t, [k, v]) => t + (/strike/.test(k) ? v : 0), 0) / n;
  expect.soft(same, 'everyone alive is offered the same two things at dawn').toBeTruthy();
  expect.soft(told, 'and they are the two announced the day before').toBeTruthy();
  expect.soft(own && dead, 'each has their own copy, and the dead get none').toBeTruthy();
  expect.soft(marked, 'players who disagree about tomorrow notice').toBeTruthy();
  expect
    .soft(air > 0.17 && air < 0.33, `an airstrike is on offer ${Math.round(air * 100)}% of days`)
    .toBeTruthy();
  const load = () => {
    const s = JSON.parse(JSON.stringify(Sim.create({ players: 4, seed: 3 })));
    s.t = 50;
    s.day = 1;
    delete s.morrow;
    return Sim.fit(s);
  };
  const a = load();
  const b = load();
  const blank = a.morrow === null;
  for (const s of [a, b]) {
    dawn(s);
    dawn(s);
  }
  expect
    .soft(
      blank &&
        a.players.every((p) => p.offer.length === 2) &&
        a.morrow.length === 2 &&
        Sim.mark(a) === Sim.mark(b),
      'a war saved before tomorrow was announced carries on',
    )
    .toBeTruthy();
  const c = JSON.parse(JSON.stringify(a));
  const next = a.morrow.join();
  Sim.fit(c);
  dawn(c);
  expect.soft(c.players[0].offer.join(), 'and a new save keeps what was announced').toBe(next);
});

// Before the endgame, walls lose a third of their strength at dawn. Those round a base of their own side stand, and the campaign's never wear.

test('walls wear at dawn', () => {
  const D = Sim.RULES.daySeconds;
  const W = Sim.RULES.wall;
  const nights = (n, set, teams) => {
    const s = Sim.create({ players: teams ? 4 : 2, seed: 7, human: false, teams });
    flat(s);
    s.nextDrop = 1e9;
    s.troops = [];
    for (const b of s.structs) b.spawn = -1e6;
    const gate = s.walls.length;
    const open = Sim.addWall(s, 0, s.w / 2 - 20, s.h / 2, s.w / 2 + 20, s.h / 2).id;
    set?.(s);
    const broke = [];
    for (let i = 0; i < n; i++) {
      s.t = (s.day + 1) * D - 0.01;
      s.ev.length = 0;
      for (let k = 0; k < 6; k++) Sim.step(s, 1 / 30);
      broke.push(s.ev.filter((e) => e.k === 'break').length);
    }
    return {
      s,
      gate,
      broke,
      open: s.walls.find((w) => w.id === open),
      whole: s.walls.filter((w) => w.hp === W.hp).length,
    };
  };
  const a = nights(2);
  const b = nights(3);
  const m = nights(3, (s) => {
    s.mission = { id: 'x' };
  });
  expect
    .soft(
      a.open?.hp === W.hp - 2 * W.wear && a.whole === a.gate,
      'a wall in the open wears at dawn, and walls round a base do not',
    )
    .toBeTruthy();
  expect
    .soft(
      !b.open && b.broke.join() === '0,0,1' && b.whole === b.gate,
      'it falls on the third dawn, and everyone hears it',
    )
    .toBeTruthy();
  expect.soft(m.open.hp, 'no wall wears in the campaign').toBe(W.hp);
  const lost = nights(1, (s) => {
    s.structs.find((q) => q.k === 'base' && q.o === 1).o = 0;
  });
  expect
    .soft(
      lost.s.walls.every((w) => w.hp === (w.o === 0 && w.id !== lost.open.id ? W.hp : W.hp - W.wear)),
      "walls round a base that was taken wear, and the new owner's own do not",
    )
    .toBeTruthy();
  const mates = nights(
    1,
    (s) => {
      const b = s.structs.find((q) => q.k === 'base' && q.o === 1);
      s.structs.find((q) => q.k === 'base' && q.o === 0).o = -1;
      for (const w of s.walls) if (Math.hypot(w.x1 - b.x, w.y1 - b.y) < 140) w.o = 0;
    },
    [0, 0, 1, 1],
  );
  expect
    .soft(mates.whole, "a wall round a teammate's base stands too")
    .toBe(mates.gate - Sim.RULES.gate.segments);
});

// The endgame: two sides left, faster takeovers, crumbling walls, a siege crate at every dawn, and giving up.

test('the endgame', () => {
  const F = Sim.RULES.final;
  const D = Sim.RULES.daySeconds;
  const proto = Sim.create({ players: 2, seed: 7 }).troops[0];
  const stage = (players, day, teams) => {
    const s = Sim.create({ players, seed: 7, human: false, teams });
    flat(s);
    s.nextDrop = 1e9;
    s.troops = [];
    s.day = day;
    s.t = day * D + 1;
    for (const b of s.structs) b.spawn = -1e6;
    return s;
  };
  const put = (s, o, n, x, y) => {
    for (let i = 0; i < n; i++) {
      const X = x + (i % 5) * 12;
      const Y = y + ((i / 5) | 0) * 12;
      s.troops.push({ ...proto, id: s.next++, o, x: X, y: Y, px: X, py: Y, tx: X, ty: Y, moving: false });
    }
  };
  const run = (s, secs, each) => {
    const all = [];
    for (let i = 0; i < secs * 30 && s.over === null; i++) {
      s.ev.length = 0;
      Sim.step(s, 1 / 30);
      all.push(...s.ev);
      if (each?.()) break;
    }
    return all;
  };
  const early = stage(2, F.from - 1);
  const three = stage(3, F.late - 1);
  const two = stage(2, F.from);
  const mission = stage(2, F.from + 3);
  const sides = stage(4, F.from, [0, 0, 1, 1]);
  mission.mission = { id: 'x' };
  for (const s of [early, three, mission, sides]) run(s, 2);
  const told = run(two, 2).filter((e) => e.k === 'final').length;
  expect
    .soft(
      early.final === null && three.final === null && mission.final === null,
      'no endgame too early, with three sides left before their time, or in the campaign',
    )
    .toBeTruthy();
  expect
    .soft(
      two.final !== null && told === 1 && sides.final !== null,
      'it begins once with two sides left, teams included',
    )
    .toBeTruthy();
  {
    const long = [3, 5, 8].map((n) => {
      const s = stage(n, F.late);
      const told = run(s, 2).filter((e) => e.k === 'final').length;
      return told === 1 && s.final !== null && s.players.every((p) => p.alive);
    });
    expect.soft(long.every(Boolean), 'a stand-off between more sides gets its endgame in time').toBeTruthy();
    let near = 0;
    let all = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = Sim.create({ players: 3 + (seed % 2), seed, human: false });
      s.final = s.t;
      s.siegeAt = s.t + F.first;
      run(s, F.first - F.fall + 2.5);
      const d = s.drops.find((d) => d.k === 'siege');
      if (!d) continue;
      const far = s.structs
        .filter((b) => b.k === 'base')
        .map((b) => Sim.quickest(s, b.x, b.y, d.x, d.y).cost / Sim.RULES.troop.speed);
      all++;
      near += Math.max(...far) < 1e6 && Math.max(...far) - Math.min(...far) < 10;
    }
    expect
      .soft(
        all === 30 && near >= 25,
        `its siege crate is about as far from all of them (within 10 s in ${near} of ${all} countries)`,
      )
      .toBeTruthy();
    const s = stage(4, F.late);
    run(s, 1.1);
    expect
      .soft(
        Sim.apply(s, 2, ['yield']) === true &&
          s.over === null &&
          s.final !== null &&
          s.players.filter((p) => p.alive).length === 3,
        'someone may give up in it, and the others fight on',
      )
      .toBeTruthy();
    Sim.apply(s, 0, ['yield']);
    expect
      .soft(
        s.players[2].place === 4 && s.players[0].place === 3 && !s.players[1].place,
        'whoever falls first comes last',
      )
      .toBeTruthy();
  }
  const take = (final, siege) => {
    const s = stage(2, 1);
    const b = s.structs.find((q) => q.k === 'base' && q.o === 1);
    if (final) {
      s.final = s.t;
      s.siegeAt = 1e9;
    }
    if (siege) s.players[0].siege = 1e9;
    s.walls = [];
    b.spawn = 0;
    put(s, 0, 40, b.x - 30, b.y - 40);
    let secs = 0;
    let born = 0;
    for (const e of run(s, 30, () => {
      secs += 1 / 30;
      return b.o === 0;
    })) {
      born += e.k === 'spawn' && e.id === b.id;
    }
    return { secs, born };
  };
  const slow = take(false);
  const fast = take(true);
  const power = take(true, true);
  expect
    .soft(
      Math.abs(slow.secs / fast.secs - F.capture) < 0.1 && !slow.born && !fast.born,
      `a base falls in ${fast.secs.toFixed(1)} s instead of ${slow.secs.toFixed(1)}, and trains nobody meanwhile, in the endgame or before`,
    )
    .toBeTruthy();
  expect
    .soft(Math.abs(power.secs - fast.secs), 'and no faster to siege power, or nobody could come home in time')
    .toBeLessThan(0.1);
  {
    const s = stage(3, 1);
    const b = s.structs.find((q) => q.k === 'base' && q.o === 1);
    s.walls = [];
    put(s, 2, 40, b.x - 30, b.y - 40);
    run(s, 30, () => !s.players[1].alive);
    const q = stage(3, F.late);
    run(q, 1.1);
    Sim.apply(q, 0, ['yield']);
    expect
      .soft(
        !s.players[1].alive &&
          s.players[1].by === 2 &&
          s.players[0].by === -1 &&
          !q.players[0].alive &&
          q.players[0].by === -1,
        'whoever loses their last base knows who took it, and nobody did when they gave up',
      )
      .toBeTruthy();
  }
  {
    const s = stage(2, F.from);
    run(s, 1.1);
    const inv = s.players[0].inv.wall;
    const was = s.walls.length;
    const dawn = () => {
      s.t = (s.day + 1) * D - 0.01;
      return run(s, 0.1);
    };
    dawn();
    const half = s.walls.length === was && s.walls.every((w) => w.hp === Sim.RULES.wall.hp - F.wear);
    const fell = dawn().filter((e) => e.k === 'break').length;
    expect
      .soft(
        half && fell === was && !s.walls.length && s.players[0].inv.wall === inv,
        'walls crumble in two dawns, and nobody is given more',
      )
      .toBeTruthy();
  }
  let fair = 0;
  let n = 0;
  let dry = true;
  for (let seed = 1; seed <= 40; seed++) {
    const s = Sim.create({ players: 2 + (seed % 3), seed, human: false });
    for (const p of s.players) {
      if (p.id > 1) {
        p.alive = false;
        s.structs = s.structs.filter((b) => b.o !== p.id);
      }
    }
    s.day = F.from;
    s.t = s.day * D + 1;
    run(s, F.first - F.fall + 2.5);
    const d = s.drops.find((d) => d.k === 'siege');
    if (!d) {
      dry = false;
      continue;
    }
    const [a, b] = [0, 1].map((o) =>
      Math.min(
        ...s.structs
          .filter((b) => b.k === 'base' && b.o === o)
          .map((b) => Sim.quickest(s, b.x, b.y, d.x, d.y).cost),
      ),
    );
    n++;
    fair += Math.abs(a - b) / Math.max(a, b) < 0.15;
    dry &&= !Sim.deep(s, d.x, d.y) && b < 1e8 && a < 1e8;
  }
  expect
    .soft(
      dry && fair >= n * 0.9,
      `a siege crate lands where both sides can reach it, about equally far in ${fair} of ${n} countries`,
    )
    .toBeTruthy();
  {
    const s = stage(2, F.from);
    const told = run(s, 6).filter((e) => e.k === 'drop');
    const d = s.drops[0];
    expect
      .soft(
        told.length === 1 && told[0].kind === 'siege' && d.at - s.t > F.fall - 3,
        'it is announced well ahead',
      )
      .toBeTruthy();
    put(s, 0, 5, d.x - 20, d.y - 10);
    s.t = d.at;
    const was = Sim.troopCount(s, 0);
    const t0 = s.t;
    const open = run(s, 30, () => !s.drops.length).find((e) => e.k === 'open');
    expect
      .soft(
        open?.o === 0 &&
          Math.abs(s.t - t0 - F.open) < 0.2 &&
          Sim.troopCount(s, 0) === was + F.troops &&
          Sim.sieging(s, 0) &&
          !Sim.sieging(s, 1),
        'holding it brings troops and siege power',
      )
      .toBeTruthy();
    const at = [];
    s.troops = [];
    const rest = run(s, 3 * D, () => {
      for (const q of s.drops) if (!at.includes(q.at)) at.push(q.at);
      s.drops = s.drops.filter((q) => s.t < q.at + 5);
    });
    expect.soft(at.length === 3 && at.every((t) => t % D === 0), 'then one lands every dawn').toBeTruthy();
    expect
      .soft(
        rest.filter((e) => e.k === 'spent').length === 1 && !Sim.sieging(s, 0),
        'siege power runs out, and says so',
      )
      .toBeTruthy();
  }
  {
    const hits = (siege) => {
      const s = stage(2, 1);
      s.walls = [];
      const w = Sim.addWall(s, 1, 700, 480, 700, 520);
      if (siege) s.players[0].siege = 1e9;
      put(s, 0, 1, 680, 500);
      Sim.order(s, 0, [s.troops[0].id], 760, 500);
      s.walls.push(...[440, 400, 520, 560].map((y) => ({ ...w, id: s.next++, y1: y, y2: y + 40 })));
      let secs = 0;
      run(s, 90, () => {
        secs += 1 / 30;
        return s.walls.length < 5;
      });
      return secs;
    };
    const a = hits(false);
    const b = hits(true);
    expect
      .soft(
        a / b > 3 && a / b < 5,
        `siege power breaks a wall in ${b.toFixed(0)} s instead of ${a.toFixed(0)}`,
      )
      .toBeTruthy();
  }
  {
    const s = stage(2, F.from);
    expect
      .soft(!Sim.apply(s, 0, ['yield']) && s.players[0].alive, 'nobody can concede before the endgame')
      .toBeTruthy();
    run(s, 1.1);
    s.ev.length = 0;
    expect
      .soft(
        Sim.apply(s, 0, ['yield']) === true &&
          s.over === 1 &&
          s.ev.some((e) => e.k === 'out' && e.gave && e.who === 0) &&
          !Sim.apply(s, 1, ['yield']),
        'conceding ends the war, once',
      )
      .toBeTruthy();
    const q = stage(4, F.from, [0, 0, 1, 1]);
    run(q, 1.1);
    put(q, 0, 5, 300, 300);
    Sim.apply(q, 0, ['yield']);
    expect
      .soft(
        q.over === null &&
          !q.players[0].alive &&
          q.players[1].alive &&
          !Sim.troopCount(q, 0) &&
          !q.structs.some((b) => b.o === 0),
        'in a team the others fight on',
      )
      .toBeTruthy();
    run(q, 5);
    Sim.apply(q, 1, ['yield']);
    expect.soft(q.over !== null && Sim.ally(q, q.over, 2), 'until the last of them gives up').toBeTruthy();
  }
  {
    const s = JSON.parse(JSON.stringify(stage(2, F.from + 4)));
    delete s.final;
    delete s.siegeAt;
    Sim.fit(s);
    const blank = s.final === null;
    const a = Sim.mark(s);
    s.final = 1;
    expect
      .soft(
        blank && Sim.mark(s) !== a,
        'a war saved before the endgame existed still loads, and disagreeing about it is noticed',
      )
      .toBeTruthy();
    s.final = null;
    run(s, 2);
    expect.soft(s.final, 'and gets its endgame').not.toBe(null);
  }
});
