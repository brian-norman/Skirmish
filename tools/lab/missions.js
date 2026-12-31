// Can the campaign's missions be won, and lost, and do they get harder? Bots of different skill play each one: node tools/lab/missions.js [wars] [mission or foe]
//   idle   touches nothing and must always lose
//   plain  takes what is free, then throws everyone at the goal
//   keen   also flanks, spends what mornings bring, and waits for a proper army
// with whatever friends have taught you by then, at the mission's own strength (f0), after a run of losses (f-3) and on a roll (f1.5), see `form` in campaign.ts. To find the right `push`
// for a mission, try some: node tools/lab/missions.js 8 masterpiece 1.4,1.8,2.2
// A `real` mission is an ordinary war, so there the computer itself plays for you: plain is one that thinks slowly, keen one that thinks well
// test/wars/missions.test.ts plays them all and fails if one cannot be won, or the story does not get harder.
import * as Sim from '../../src/sim.ts';
import * as AI from '../../src/ai.ts';
import * as C from '../../src/campaign.ts';
import { farm, isHand, work } from './farm.ts';

const hyp = Math.hypot;
const H = 1 / 30;
const mine = (s) => s.troops.filter((t) => t.o === 0);
const go = (s, ts, x, y) =>
  ts.length &&
  Sim.order(
    s,
    0,
    ts.map((t) => t.id),
    x,
    y,
  );
const near = (s, o, x, y, r) => s.troops.filter((t) => t.o === o && hyp(t.x - x, t.y - y) < r);
function put(s, k, x, y) {
  for (let r = 0; r < 260; r += 14) {
    for (let a = 0; a < 6.3; a += 0.5) {
      if (s.players[0].inv[k] > 0 && Sim.place(s, 0, k, x + Math.cos(a) * r, y + Math.sin(a) * r)) return;
    }
  }
}
function bot(s, kind) {
  const p = s.players[0];
  if (p.ai) return;
  if (p.offer) {
    Sim.choose(
      s,
      0,
      Math.max(0, p.offer.indexOf(kind === 'keen' && s.day % 3 === 2 ? 'castle' : 'barracks')),
    );
  }
  if (kind === 'idle' || s.n % 60) return;
  const b = s.structs.find((q) => q.k === 'base' && q.o === 0);
  if (!b) return;
  put(s, 'barracks', b.x + 170, b.y);
  const id = s.mission.id;
  const free = mine(s).filter((t) => !t.moving);
  const room = Sim.housing(s, 0);
  const post = s.structs
    .filter((q) => q.o < 0)
    .sort((u, v) => hyp(u.x - b.x, u.y - b.y) - hyp(v.x - b.x, v.y - b.y))[0]; // free posts first
  if (PLANS[id]) return PLANS[id](s, kind, free, b, post);
  if (
    post &&
    !near(s, 0, post.x, post.y, 90).length &&
    !mine(s).some((t) => hyp(t.tx - post.x, t.ty - post.y) < 60)
  ) {
    go(
      s,
      free.sort((u, v) => hyp(u.x - post.x, u.y - post.y) - hyp(v.x - post.x, v.y - post.y)).slice(0, 5),
      post.x,
      post.y,
    );
    return;
  }
  const rest = free.filter((t) => !s.structs.some((q) => q.capBy === 0 && hyp(q.x - t.x, q.y - t.y) < 90));
  let at;
  let need = 12;
  let from;
  if (id === 'hill') {
    at = [800, 550];
    need = near(s, 1, ...at, 130).length * 1.5 + 6;
    from = [800, 330];
    if (kind === 'keen' && near(s, 0, ...at, 90).length > 8) put(s, 'castle', ...at);
  } else if (id === 'bridge') {
    const own = (q) => s.structs.some((v) => v.o === 0 && v.x === q[0]);
    const n = [700, 525];
    const f = [1015, 525];
    at = own(n) ? f : n;
    if (kind === 'keen') at = own(f) ? n : f;
    need = kind === 'keen' ? 26 : 24;
    const held = own(n) ? n : own(f) ? f : null;
    if (held) {
      const g = near(s, 0, ...held, 100);
      for (const t of g.slice(0, 9)) {
        const i = rest.indexOf(t);
        if (i >= 0) rest.splice(i, 1);
      }
    }
    from = at === f ? [1040, 240] : null;
  } else {
    const q = s.structs.filter((v) => v.o === 1 && v.k === 'barracks' && hyp(v.x - 1480, v.y - 540) > 300)[0];
    at = q ? [q.x, q.y] : [1480, 540];
    need = q ? 26 : kind === 'keen' ? Math.min(room * 0.92, 95) : 55;
    if (kind === 'keen' && !q) from = [1200, 700];
    if (!q && s.day < 4) return;
  }
  const there = rest.filter((t) => hyp(t.x - at[0], t.y - at[1]) < 60);
  const crew = rest.filter((t) => !there.includes(t));
  if (kind === 'keen' && from) {
    const set = crew.filter((t) => hyp(t.x - from[0], t.y - from[1]) < 110);
    if (set.length < need) {
      return void (
        crew.length + there.length >= need &&
        go(
          s,
          crew.filter((t) => !set.includes(t)),
          ...from,
        )
      );
    }
    if (p.inv.strike) Sim.place(s, 0, 'strike', at[0], at[1] + (id === 'masterpiece' ? 60 : 0));
    return void go(s, set, ...at);
  }
  if (crew.length >= (there.length > 8 ? 4 : need)) {
    if (p.inv.strike) Sim.place(s, 0, 'strike', ...at);
    go(s, crew, ...at);
  }
}
// Against the Magpie: be where the crates are, watch the doors, and do not leave home empty.
const by = (x, y) => (u, v) => hyp(u.x - x, u.y - y) - hyp(v.x - x, v.y - y);
const claim = (s, free, post) => {
  if (
    post &&
    !near(s, 0, post.x, post.y, 90).length &&
    !mine(s).some((t) => hyp(t.tx - post.x, t.ty - post.y) < 60)
  ) {
    go(s, free.sort(by(post.x, post.y)).splice(0, 5), post.x, post.y);
  }
};
function fetch(s, kind, free, share) {
  // go for loose crates with enough to matter
  for (const d of [...s.drops].filter((d) => !(d.own >= 0)).sort((u, v) => u.at - v.at)) {
    if (kind === 'plain' && s.t < d.at) continue;
    const here = mine(s).filter(
      (t) => hyp(t.tx - d.x, t.ty - d.y) < 70 || hyp(t.x - d.x, t.y - d.y) < 60,
    ).length;
    const want = kind === 'keen' ? Math.max(9, near(s, 1, d.x, d.y, 200).length * 1.5 + 4) : 9;
    if (here < want) {
      go(
        s,
        free.sort(by(d.x, d.y)).splice(0, Math.min(Math.ceil(want - here), Math.ceil(free.length * share))),
        d.x,
        d.y,
      );
    }
  }
}
// Wagons: be where it will be, with more than whoever walks it. Plain runs after it instead.
function rob(s, kind, free, share) {
  for (const d of [...s.drops]
    .filter((d) => d.k === 'wagon' && !(d.capBy === 0 && d.cap >= 1 && near(s, 0, d.x, d.y, 66).length > 7))
    .sort((u, v) => near(s, 1, u.x, u.y, 110).length - near(s, 1, v.x, v.y, 110).length)) {
    if (kind === 'plain' && s.t < d.at) continue;
    let q = d;
    const far = free.reduce((m, t) => Math.min(m, hyp(t.x - d.x, t.y - d.y)), 1e9);
    if (kind === 'keen') {
      for (let i = 0; i < 3; i++) {
        q = Sim.whither(
          d,
          free.reduce((m, t) => Math.min(m, hyp(t.x - q.x, t.y - q.y)), 1e9) / Sim.RULES.troop.speed,
        );
      }
    }
    const here = mine(s).filter(
      (t) => hyp(t.tx - q.x, t.ty - q.y) < 110 || hyp(t.x - d.x, t.y - d.y) < 60,
    ).length;
    const foes = near(s, 1, d.x, d.y, 130).length;
    const want = kind === 'keen' ? Math.max(10, foes * 1.4 + 4) : 14;
    if (kind === 'keen' && foes && free.length + here < want) continue;
    if (kind === 'keen' && foes > 6 && far < 260) Sim.place(s, 0, 'strike', q.x, q.y);
    if (here < want) {
      go(
        s,
        free.sort(by(q.x, q.y)).splice(0, Math.min(Math.ceil(want - here), Math.ceil(free.length * share))),
        q.x,
        q.y,
      );
    }
  }
}
// March on a place once enough are free: keen waits for the odds, plain only for a crowd
function storm(s, kind, crew, at, least) {
  const foes = near(s, 1, ...at, 150).length;
  const there = crew.filter((t) => hyp(t.x - at[0], t.y - at[1]) < 60);
  const rest = crew.filter((t) => !there.includes(t));
  if (there.length > 5 && !foes) return;
  if (crew.length >= (kind === 'keen' ? Math.max(least, foes * 1.5 + 6) : least)) {
    if (s.players[0].inv.strike && foes > 4) Sim.place(s, 0, 'strike', ...at);
    go(s, rest, ...at);
  }
}
const taking = (s) => (t) => !s.structs.some((q) => q.capBy === 0 && hyp(q.x - t.x, q.y - t.y) < 90);
const mineAt = (s) => (q) => s.structs.some((v) => v.x === q[0] && v.y === q[1] && Sim.ally(s, v.o, 0));
const HIVE = [
  [930, 650],
  [930, 230],
  [1240, 790],
  [1450, 230],
  [1510, 600],
];
const CAMPS = [
  [560, 620],
  [1120, 830],
  [1500, 330],
];
const PLANS = {
  honey(s, kind, free, b, post) {
    claim(s, free, post);
    const own = HIVE.filter(mineAt(s));
    const h = ((s.t / 45) % 1) * 24;
    const at = HIVE.find((q) => !own.includes(q));
    const crew = free
      .filter(taking(s))
      .filter(
        (t) => !own.some((q) => hyp(q[0] - t.x, q[1] - t.y) < 80 && near(s, 0, ...q, 80).indexOf(t) < 4),
      );
    if (!at) return;
    storm(s, kind, crew, at, kind === 'plain' ? 26 : h > Sim.RULES.evening - 2 && h < 22 ? 16 : 32);
  }, // a small party by night, a big one by day
  tea(s, kind, free, b, post) {
    const d = s.drops.find((d) => d.own === 0);
    if (!d) return;
    const by = near(s, 0, d.x, d.y, 60).length;
    const foes = near(s, 1, d.x, d.y, 260);
    if (by >= (kind === 'keen' ? 14 : 9)) claim(s, free, post);
    if (kind === 'keen' && foes.length > 8 && hyp(foes[0].x - d.x, foes[0].y - d.y) > 140) {
      Sim.place(s, 0, 'strike', foes[0].x, foes[0].y);
    }
    go(s, free.filter((t) => hyp(t.x - d.x, t.y - d.y) > 60).slice(kind === 'keen' ? 0 : 4), d.x, d.y);
  },
  stones(s, kind, free, b) {
    const Q = [
      [450, 480],
      [1120, 800],
      [1210, 290],
    ];
    const loose = free.filter((t) => !Q.some((q) => hyp(t.x - q[0], t.y - q[1]) < 90));
    for (const q of Q) {
      const here = mine(s).filter((t) => hyp(t.tx - q[0], t.ty - q[1]) < 80).length;
      const foes = near(s, 1, ...q, 170).length;
      const want = Math.max(kind === 'keen' ? 9 : 7, kind === 'keen' ? foes * 1.5 + 3 : 0);
      if (here < want) go(s, loose.sort(by(...q)).splice(0, Math.ceil(want - here)), ...q);
    }
  },
  parcels(s, kind, free, b, post) {
    rob(s, kind, free, 0.7);
    if (free.length > 8) claim(s, free, post);
  },
  mail(s, kind, free, b, post) {
    rob(s, kind, free, kind === 'keen' ? 0.75 : 1);
    if (free.length > 10) claim(s, free, post);
  },
  crowning(s, kind, free, b, post) {
    const Q = C.find('crowning')
      .marks({ ...s, t: 0 })
      .filter((m) => m.r)
      .map((m) => m.at);
    const own = Q.filter(mineAt(s));
    const n = kind === 'keen' ? 5 : 4;
    const crew = free
      .filter(taking(s))
      .filter(
        (t) => !own.some((q) => hyp(t.x - q[0], t.y - q[1]) < 80 && near(s, 0, ...q, 80).indexOf(t) < n),
      );
    const x = crew.reduce((m, t) => m + t.x, 0) / (crew.length || 1);
    const y = crew.reduce((m, t) => m + t.y, 0) / (crew.length || 1);
    const at = Q.filter((q) => !own.includes(q)).sort(
      (u, v) =>
        hyp(u[0] - x, u[1] - y) +
        near(s, 1, ...u, 150).length * 12 -
        hyp(v[0] - x, v[1] - y) -
        near(s, 1, ...v, 150).length * 12,
    )[0];
    if (at) storm(s, kind, crew, at, kind === 'keen' ? 10 : 16);
  },
  hammer(s, kind, free, b, post) {
    claim(s, free, post);
    const lock = [
      [1180, 575],
      [1180, 245],
      [1180, 905],
    ].find((q) => !mineAt(s)(q)) || [1180, 575];
    const d = s.drops.find((d) => d.k === 'siege');
    const army = mine(s).filter(
      (t) => !s.structs.some((q) => q.capBy === 0 && hyp(q.x - t.x, q.y - t.y) < 90),
    );
    if (kind === 'keen') put(s, 'castle', b.x + 80, b.y);
    if (Sim.sieging(s, 0)) {
      return go(
        s,
        army.filter((t) => hyp(t.tx - lock[0], t.ty - lock[1]) > 60),
        ...lock,
      );
    }
    if (Sim.sieging(s, 1)) {
      return go(
        s,
        army.filter((t) => hyp(t.tx - b.x, t.ty - b.y) > 90),
        b.x,
        b.y,
      );
    } // home when she has it
    if (d && s.t > d.at - 12) {
      go(
        s,
        (kind === 'keen' ? army : army.slice(8)).filter((t) => hyp(t.tx - d.x, t.ty - d.y) > 70),
        d.x,
        d.y,
      );
    }
  },
  tower(s, kind, free, b, post) {
    if (post && kind === 'keen') claim(s, free, post);
    const z = [800, 550];
    const up = near(s, 0, ...z, 90);
    if (up.length > 8) put(s, 'castle', 800, 610);
    if (s.players[0].inv.strike) {
      const c = near(s, 1, 900, 550, 90);
      if (c.length > 7) Sim.place(s, 0, 'strike', c[0].x, c[0].y);
    }
    const crew = free.filter((t) => hyp(t.x - z[0], t.y - z[1]) > 100);
    if (up.length || crew.length >= (kind === 'keen' ? 22 : 24)) go(s, crew, ...z);
  },
  medal(s, kind, free, b, post) {
    const R = [
      [1500, 330],
      [1230, 420],
      [950, 300],
      [700, 520],
      [480, 760],
      [240, 850],
    ];
    const M = s.mission;
    const crew = free.filter((t) => !s.structs.some((q) => q.capBy === 0 && hyp(q.x - t.x, q.y - t.y) < 90));
    claim(s, free, post);
    const foe = s.structs
      .filter(
        (q) => q.o === 1 && q.k === 'barracks' && R.some((r) => hyp(r[0] + 20 - q.x, r[1] - 70 - q.y) < 5),
      )
      .sort(by(M.at?.[0] ?? 1690, M.at?.[1] ?? 200))
      .pop();
    if (foe) return storm(s, kind, crew, [foe.x, foe.y], 22);
    const at = M.at || R[0];
    go(
      s,
      crew.filter((t) => hyp(t.x - at[0], t.y - at[1]) > 90),
      ...at,
    );
  },
  siege(s, kind, free, b) {
    if (kind === 'keen') {
      put(s, 'castle', b.x + 70, b.y - 40);
      put(s, 'barracks', b.x - 60, b.y);
      const st = near(s, 1, b.x, b.y, 150);
      if (st.length > 7) Sim.place(s, 0, 'strike', st[0].x, st[0].y);
    }
    go(
      s,
      free.filter((t) => hyp(t.x - b.x, t.y - b.y) > 110 && (kind === 'keen' || s.day)),
      b.x,
      b.y,
    );
  },
  orchard(s, kind, free, b, post) {
    claim(s, free, post);
    const at = CAMPS.find((q) => !mineAt(s)(q));
    if (at) storm(s, kind, free.filter(taking(s)), at, kind === 'keen' ? 24 : 26);
  },
  parade(s, kind, free, b, post) {
    claim(s, free, post);
    const at = kind === 'keen' ? [1120, 520] : [1180, 540];
    if (kind === 'keen') put(s, 'castle', 1130, 590);
    if (s.players[0].inv.strike) {
      const c = near(s, 1, 1250, 540, 70);
      if (c.length > 7) Sim.place(s, 0, 'strike', 1235, 540);
    }
    const north = kind === 'keen' && s.mission.sent > 1 ? near(s, 0, 1150, 260, 110).length : 99;
    if (north < 30) {
      go(
        s,
        [...free]
          .sort(by(1150, 260))
          .filter((t) => hyp(t.x - 1150, t.y - 260) > 110)
          .slice(0, 30 - north),
        1150,
        260,
      );
    }
    go(
      s,
      free.filter(
        (t) =>
          hyp(t.x - 1150, t.y - 260) > 120 &&
          !t.moving &&
          hyp(t.x - at[0], t.y - at[1]) > 110 &&
          !s.structs.some((q) => q.capBy === 0 && hyp(q.x - t.x, q.y - t.y) < 90),
      ),
      ...at,
    );
  },
  crates(s, kind, free, b, post) {
    if (kind === 'keen' && s.players[0].inv.strike) {
      for (const d of s.drops) {
        if (near(s, 1, d.x, d.y, 55).length > 5 && !near(s, 0, d.x, d.y, 62).length) {
          Sim.place(s, 0, 'strike', d.x, d.y);
        }
      }
    }
    fetch(s, kind, free, s.drops.length > 1 ? 0.6 : 1);
    if (!s.drops.length && free.length > 12) claim(s, free, post);
  },
  posts(s, kind, free, b) {
    const doors = [
      [490, 330],
      [1240, 390],
      [830, 1010],
    ];
    const guard = kind === 'keen' ? 8 : 12;
    for (const [x, y] of doors) {
      const own = s.structs.some((q) => q.o === 0 && q.x === x && q.y === y);
      const foes = near(s, 1, x, y, 170).length;
      const here = mine(s).filter((t) => hyp(t.tx - x, t.ty - y) < 80).length;
      const want = kind === 'keen' && (foes || !own) ? Math.max(guard, foes * 1.6 + 4) : guard;
      if (here < want) {
        go(
          s,
          free
            .filter((t) => !doors.some((d) => hyp(t.x - d[0], t.y - d[1]) < 100))
            .sort(by(x, y))
            .slice(0, Math.ceil(want - here)),
          x,
          y,
        );
      }
    }
  },
  pantry(s, kind, free, b, post) {
    claim(s, free, post);
    if (kind === 'keen') fetch(s, kind, free, 0.5);
    const home = free.filter((t) => hyp(t.x - b.x, t.y - b.y) < 200).slice(0, kind === 'keen' ? 9 : 4);
    const crew = free.filter(
      (t) => !home.includes(t) && !s.structs.some((q) => q.capBy === 0 && hyp(q.x - t.x, q.y - t.y) < 90),
    );
    const c =
      crew.length &&
      s.drops
        .filter((d) => d.own === 1)
        .sort(
          by(
            crew.reduce((n, t) => n + t.x, 0) / crew.length,
            crew.reduce((n, t) => n + t.y, 0) / crew.length,
          ),
        )[0];
    if (!c) return;
    const at = crew.filter((t) => hyp(t.x - c.x, t.y - c.y) < 66);
    const foes = near(s, 1, c.x, c.y, 130).length;
    if (at.length > 3 && !foes) return;
    if (crew.length >= (kind === 'keen' ? foes * 1.6 + 10 : 20)) {
      if (kind === 'keen' && foes > 4) Sim.place(s, 0, 'strike', c.x, c.y);
      go(s, crew, c.x, c.y);
    }
  },
};
function war(id, opts, kind, seed) {
  const done = Object.fromEntries(C.MISSIONS.slice(0, C.index(id)).map((m) => [m.id, 1]));
  const s = C.build(id, { seed, done, ...opts });
  const real = C.find(id).real;
  const most = real ? 40 : 16;
  let peak = 0;
  if (real && kind !== 'idle') {
    Object.assign(s.players[0], { ai: true, mind: 'you', sharp: kind === 'keen' ? 1.3 : 0.75 });
  }
  while (s.over === null && s.day < most) {
    Sim.step(s, H);
    AI.step(s, H);
    C.step(s, H);
    bot(s, kind);
    s.ev.length = 0;
    peak = Math.max(peak, Sim.troopCount(s, 1));
    if (s.troops.some((t) => !(t.x > 0 && t.y > 0))) throw new Error(`bad position in ${id}`);
  }
  return { win: s.over === 0, day: s.t / 45, peak, stuck: s.over === null };
}
// A job is mission, bot, how (a push such as 1.4, or a form such as f-3) and which war of these it is
const playJob = ([id, kind, how, i]) =>
  war(id, how[0] === 'f' ? { form: +how.slice(1) } : { push: +how }, kind, 11 + i * 37);

// only: a mission or a foe. sweep: values of `push` to try. The results are by mission/bot/how.
export async function playMissions({ wars = 8, only, sweep } = {}) {
  const list = C.MISSIONS.filter((m) => !only || m.id === only || m.foe === only);
  const tries = sweep
    ? sweep.split(',').flatMap((p) => ['plain/' + p, 'keen/' + p])
    : ['idle/f-3', 'plain/f0', 'plain/f-3', 'keen/f0', 'keen/f1.5'];
  const jobs = [];
  for (const m of [...list].sort((a, b) => !!b.real - !!a.real)) {
    for (const t of tries) {
      for (let i = 0; i < (t.startsWith('idle') ? Math.min(wars, 4) : wars); i++) {
        jobs.push([m.id, ...t.split('/'), i]);
      }
    }
  }
  const res = {};
  const all = await farm(import.meta.filename, jobs, { args: [] });
  all.forEach((r, i) => (res[jobs[i].slice(0, 3).join('/')] ||= []).push(r));
  return { res, list, tries };
}

const rate = (res, id, t) => res[`${id}/${t}`].filter((x) => x.win).length / res[`${id}/${t}`].length;
const percent = (x) => Math.round(x * 100) + '%';

// What must hold: [{ id: the mission, or null for the story as a whole, good, text }]
export function verdicts({ res, list }) {
  const of = (m, t) => rate(res, m.id, t);
  const each = list.flatMap((m) => {
    const idle = of(m, 'idle/f-3');
    const best = Math.max(of(m, 'plain/f0'), of(m, 'keen/f0'));
    const later = of(m, 'plain/f-3');
    return [
      { id: m.id, good: !idle, text: `doing nothing never wins (${percent(idle)})` },
      { id: m.id, good: best >= 0.6, text: `can be won (${percent(best)})` },
      {
        id: m.id,
        good: later >= 0.6,
        text: `plain play gets through after a few losses (${percent(later)})`,
      },
    ];
  });
  if (list.length < C.MISSIONS.length) return each;
  const mean = (ms) =>
    ms.reduce((n, m) => n + (of(m, 'plain/f0') + of(m, 'keen/f0') + of(m, 'keen/f1.5')) / 3, 0) / ms.length;
  const n = list.length;
  const w = [0, 1, 2].map((i) => mean(list.slice(Math.round((i * n) / 3), Math.round(((i + 1) * n) / 3))));
  const text = `the story gets harder as it goes: beginning, middle and end won ${w.map(percent).join(', ')}`;
  return [...each, { id: null, good: w[0] > w[1] && w[1] > w[2], text }];
}

function print({ res, list, tries }) {
  for (const m of list) {
    console.log(m.id, m.push);
    for (const t of tries) {
      const r = res[`${m.id}/${t}`];
      const d = r.map((x) => x.day).sort((a, b) => a - b);
      console.log(
        `  ${t.padEnd(12)} won ${r.filter((x) => x.win).length}/${r.length}  days ${d[0].toFixed(1)} / ${d[d.length >> 1].toFixed(1)} / ${d.at(-1).toFixed(1)}  rival's peak ${Math.max(...r.map((x) => x.peak))}${r.some((x) => x.stuck) ? '  UNFINISHED ' + r.filter((x) => x.stuck).length : ''}`,
      );
    }
  }
}

if (import.meta.main) {
  if (isHand) work(playJob);
  else {
    const [wars, only, sweep] = process.argv.slice(2);
    const played = await playMissions({ wars: +wars || 8, only, sweep });
    print(played);
    if (!sweep) {
      for (const { id, good, text } of verdicts(played)) {
        console.log(good ? 'ok  ' : 'FAIL', id ? `${id}: ${text}` : text);
        if (!good) process.exitCode = 1;
      }
    }
  }
}
