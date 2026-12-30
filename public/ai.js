'use strict';
// Rival players. They only use the same commands a person has.
((root) => {
  const Sim = typeof module !== 'undefined' ? require('./sim.js') : root.Sim;
  const { RULES, ally, rnd, sin, cos, atan2 } = Sim,
    hyp = (x, y) => Math.sqrt(x * x + y * y),
    TAU = Math.PI * 2;

  // lurk: how often it slips a squad into a forest.
  // think: seconds between decisions. nerve: how much of an edge it wants before attacking.
  // keep: how many stay at every outpost while there are three sides or more. fort: builds around its castles.
  // wing: this share of a big attack goes round and comes in from the side. flee: breaks off an attack when outnumbered this many times. fronts: how many attacks
  // it may start at a time. mass: how full its houses must be before it marches on a rival, with three sides or more. grudge: how much more it fancies whoever last took something from it. tally: counts who is
  // on the way, not only who has arrived: its own people running to a building in trouble, and rivals making for a crate. Without it, thinking often means sending too many
  // again and again. It also goes for a siege crate only with enough to take it: when everyone feeds in whoever they have, nobody ever opens it and the war never ends.
  // posts: builds no more barracks once it has this many, so that whoever swallows a neighbour does not also outgrow everyone left.
  // alarm: how many it sends for each attacker. reach: how far it goes for a crate. temper: is somebody, see TEMPERS.
  // mission: laid over the level in the campaign and the first war, whose characters have their own ways. real: the same for missions in which everyone plays by their temper.
  const PLAIN = {
    wing: 0,
    flee: 0,
    fronts: 1,
    grudge: 1,
    tally: false,
    alarm: 1.4,
    reach: 900,
    temper: false,
  };
  const FOES = { think: 2.6, nerve: 1.5, guard: 7, firstRaid: 0.6, share: 0.75, posts: undefined }; // the campaign sets its difficulty with `push`, against rivals this sharp
  const LEVELS = {
    easy: {
      think: 6,
      nerve: 3,
      guard: 14,
      firstRaid: 2.5,
      share: 0,
      posts: 3,
      loot: 0.3,
      aim: 0.25,
      crowd: 14,
      ...PLAIN,
      grudge: 1.3,
      temper: true,
      mission: PLAIN,
    }, // cautious, and never builds much
    normal: {
      think: 3.6,
      nerve: 1.8,
      guard: 9,
      firstRaid: 1,
      share: 0.6,
      posts: 3,
      loot: 0.8,
      aim: 0.5,
      crowd: 9,
      lurk: 0.12,
      wing: 0,
      flee: 2.2,
      fronts: 1,
      grudge: 1.5,
      temper: true,
      mission: { ...PLAIN, ...FOES },
      real: FOES,
    }, // halfway between the other two, for a person
    hard: {
      think: 1.2,
      nerve: 1.2,
      guard: 4,
      firstRaid: 0,
      share: 0.75,
      loot: 1,
      aim: 0.9,
      crowd: 8,
      lurk: 0.15,
      keep: 3,
      fort: true,
      want: { barracks: 3, castle: 0, wall: 0, strike: 0 },
      wing: 0.4,
      flee: 1.6,
      fronts: 2,
      mass: 0,
      tally: true,
      alarm: 1.2,
      reach: 450,
      grudge: 1.3,
      temper: true,
      mission: { ...PLAIN, keep: 0, fort: false },
    },
  };
  // Campaign characters, foes and friends, have a mind of their own: these are laid over the level. stay: never sets out by itself, campaign.js
  // decides when it marches. shy: gives up anything but its base. want: what it fancies more of in the morning.
  const MINDS = {
    mason: { guard: 10, stay: true, posts: 2, loot: 0, lurk: 0, want: { wall: 1.4, castle: 0.8 } },
    magpie: {
      guard: 6,
      stay: true,
      shy: true,
      posts: 3,
      loot: 0,
      lurk: 0,
      want: { strike: 0.6, castle: -1, wall: -0.6 },
    },
    bees: {
      guard: 8,
      stay: true,
      shy: true,
      posts: 2,
      loot: 0,
      lurk: 0,
      want: { barracks: 0.8, strike: -1.5, castle: -0.6 },
    },
    major: { guard: 8, stay: true, posts: 2, loot: 0, lurk: 0, want: { strike: 1, wall: -1 } },
    duchess: { guard: 14, stay: true, posts: 2, loot: 0, lurk: 0, want: { castle: 0.6 } },
    post: { guard: 8, stay: true, posts: 3, loot: 0, lurk: 0, want: { barracks: 0.6, strike: -0.6 } },
    // The rival in the first war (coach.js), who only comes when sent
    novice: { guard: 14, stay: true, posts: 2, loot: 0.3, lurk: 0, want: { castle: -0.6 } },
  };
  // Who the rivals in an ordinary war are. Everyone at a table is somebody else, so no two wars have the same cast. `is` and `way` are what the player reads about
  // them, and test/cast.js checks that each really plays that way and wins its share. A number multiplies what the level says (guard frees six at most, or a warlord would run wild among easy rivals); `want` is added to it, and so is
  // `from`, days before the first raid; `early` multiplies those. likes: what they would rather attack. sly: how much a guard puts them off. mass: how full their houses must be before they march
  // on a rival. shy: only defends its base. raids: how many small squads it has out at a time after badly guarded outposts. near: how far from a rival's base its camp is. haul, rob: how keen it is on a wagon nobody has, and on somebody else's. saves: pieces that `lay` places, not the usual builder. lay(s, p, L, mine) builds, act(s, p, L, k) gives orders before the usual attacks, first(s, p, L, k)
  // before the crates and guards too; k is made in command.
  const TEMPERS = {
    raider: {
      is: 'a raider',
      way: 'Steals land with small squads, several at once, and never stays to defend it',
      early: 0.4,
      guard: 0.3,
      share: 0,
      nerve: 0.95,
      sly: 2.5,
      likes: { grey: 0.4, barracks: 2, castle: 2, base: 0.5 },
      want: { barracks: 0.4 },
      shy: true,
      raids: 2,
      haul: 0,
      rob: 1.6,
    },
    warlord: {
      is: 'a warlord',
      way: 'Gathers its army in a camp near your door and comes for your base early',
      early: 0.4,
      guard: 0.2,
      share: 1.3,
      likes: { base: 3.5, barracks: 1.5 },
      want: { barracks: 3, wall: -1 },
      saves: ['barracks'],
      near: 340,
      haul: 0,
      rob: 0,
      lay: camp,
      act: muster,
    },
    builder: {
      is: 'a builder',
      way: 'Grabs land first and marches late, with a big army',
      from: 1.4,
      guard: 1.2,
      share: 1.2,
      mass: 0.6,
      likes: { grey: 2.5 },
      want: { barracks: 1.5 },
      haul: 1.6,
      rob: 0,
    },
    warden: {
      is: 'a warden',
      way: 'Walls in what it holds, and digs in with castles',
      guard: 0.4,
      share: 1.2,
      nerve: 0.9,
      want: { castle: 0.4, wall: 0.8 },
      saves: ['wall'],
      haul: 0,
      rob: 0,
      lay: ring,
    },
    prowler: {
      is: 'a prowler',
      way: 'Hides its army in forests and strikes from there',
      sly: 2,
      guard: 0.6,
      lurk: 0,
      haul: 0,
      rob: 1.6,
      act: prowl,
    },
    engineer: {
      is: 'an engineer',
      way: 'Pushes castles forward, on hills if it can, and fights beside them',
      guard: 0.4,
      share: 1.2,
      nerve: 0.9,
      want: { castle: 0.75, barracks: 0.3 },
      saves: ['castle'],
      haul: 0,
      rob: 0,
      lay: advance,
    },
    looter: {
      is: 'a looter',
      way: 'Drops everything to be first at a crate, and in force',
      guard: 0.4,
      loot: 0,
      first: loot,
    },
  };
  const nearestTo = (list, x, y) => {
    let m = null,
      d = 1e9;
    for (const b of list) {
      const q = hyp(b.x - x, b.y - y);
      if (q < d) {
        d = q;
        m = b;
      }
    }
    return m;
  };
  const nearestRival = (s, p, x, y) =>
    nearestTo(
      s.structs.filter((b) => b.k === 'base' && !ally(s, b.o, p.id)),
      x,
      y,
    );
  // The raider sends a squad to every rival outpost hardly anyone is watching, the nearest first, as many at a time as `raids` says
  function raid(s, p, L, k) {
    if (s.t < L.firstRaid * RULES.daySeconds) return;
    const far = (b) => {
      const m = nearestTo(k.mine, b.x, b.y);
      return hyp(m.x - b.x, m.y - b.y);
    };
    const soft = k.others
      .filter((b) => b.o >= 0 && b.k !== 'base')
      .map((b) => ({ b, n: k.foes(b.x, b.y, 170), d: far(b) }))
      .filter((q) => q.n <= 6 && q.d < 1000)
      .sort((a, b) => a.d - b.d);
    let out = (p.plans || []).length;
    for (const { b, n } of soft) {
      if (out++ >= L.raids) return;
      const squad = Math.ceil(n * 1.3) + 4;
      if (k.free.length < squad) return;
      if (!s.troops.some((t) => t.o === p.id && t.moving && hyp(t.tx - b.x, t.ty - b.y) < 60))
        march(s, p, L, b, k.closest(b.x, b.y, squad));
    }
  }
  // The warlord's barracks go up as close to the nearest rival base as is safe: not so close to a last rival, who has nobody else to watch
  function camp(s, p, L, mine) {
    const home = mine.find((b) => b.k === 'base') || mine[0],
      goal = nearestRival(s, p, home.x, home.y);
    if (!goal || !p.inv.barracks) return;
    const d = hyp(goal.x - home.x, goal.y - home.y),
      at = Math.max(
        0.3,
        1 -
          (L.near * (s.structs.filter((b) => b.k === 'base' && !ally(s, b.o, p.id)).length > 1 ? 1 : 1.5)) /
            d,
      ),
      x = home.x + (goal.x - home.x) * at,
      y = home.y + (goal.y - home.y) * at;
    for (let i = 0; i < 12 && p.inv.barracks > 0; i++) {
      const a = rnd(s) * TAU,
        r = 18 * i;
      Sim.place(s, p.id, 'barracks', x + cos(a) * r, y + sin(a) * r);
    }
  }
  // The warlord keeps half its army at the camp, and storms the base next to it with everyone once it has twice what that takes. Against a last rival waiting only helps the other
  function muster(s, p, L, k) {
    if (s.structs.filter((b) => b.k === 'base' && !ally(s, b.o, p.id)).length < 2) return;
    const home = k.mine.find((b) => b.k === 'base') || k.mine[0],
      goal = nearestRival(s, p, home.x, home.y),
      at =
        goal &&
        nearestTo(
          k.mine.filter((b) => b.k !== 'base'),
          goal.x,
          goal.y,
        );
    if (!at || hyp(at.x - goal.x, at.y - goal.y) > 560) return;
    const n = k.free.length,
      away = (t) => hyp(t.x - at.x, t.y - at.y) > 130;
    if (n >= k.need(goal) * 2) {
      march(s, p, L, goal, k.closest(goal.x, goal.y, n));
      return;
    }
    if (k.free.filter(away).length < 4) return;
    const ids = new Set(k.closest(at.x, at.y, Math.ceil(n * 0.5)));
    Sim.order(
      s,
      p.id,
      s.troops.filter((t) => ids.has(t.id) && away(t)).map((t) => t.id),
      at.x,
      at.y,
    );
  }
  // The warden puts a ring of walls round each outpost, those nearest a rival first
  function ring(s, p, L, mine) {
    const n = 10,
      r = 58;
    if (p.inv.wall < 6) return;
    const open = mine.filter(
      (b) =>
        b.k !== 'base' &&
        s.walls.filter(
          (w) => w.o === p.id && Math.abs(hyp((w.x1 + w.x2) / 2 - b.x, (w.y1 + w.y2) / 2 - b.y) - r) < 14,
        ).length < 7,
    );
    let b = null,
      d = 1e9;
    for (const c of open) {
      const f = nearestRival(s, p, c.x, c.y),
        q = f ? hyp(f.x - c.x, f.y - c.y) : 1e8;
      if (q < d) {
        d = q;
        b = c;
      }
    }
    if (!b) return;
    for (let i = 0; i < n; i++)
      Sim.placeWall(s, p.id, {
        x1: b.x + cos((i * TAU) / n) * r,
        y1: b.y + sin((i * TAU) / n) * r,
        x2: b.x + cos(((i + 1) * TAU) / n) * r,
        y2: b.y + sin(((i + 1) * TAU) / n) * r,
      });
  }
  // The prowler goes from forest to forest: whoever passes one is ambushed, and it sets out from under the trees once there are enough for something near
  function prowl(s, p, L, k) {
    if (!s.woods.length) return;
    const men = s.troops.filter((t) => t.o === p.id && !t.moving && t.land === Sim.WOOD);
    let best = null,
      near = 1e9;
    for (const [x, y, r] of s.woods) {
      const hid = men.filter((t) => hyp(t.x - x, t.y - y) < r + 30);
      if (hid.length < 5) continue;
      const pass = s.troops.find(
        (t) => k.foe(t) && t.moving && hyp(t.x - x, t.y - y) < r + 110 && !Sim.hidden(s, t, p.id),
      );
      if (pass && hid.length >= k.foes(pass.x, pass.y, 70)) {
        Sim.order(
          s,
          p.id,
          hid.map((t) => t.id),
          pass.x,
          pass.y,
        );
        return;
      }
      const b = nearestTo(
        k.others.filter((b) => hyp(b.x - x, b.y - y) < 430 && hid.length >= k.need(b)),
        x,
        y,
      );
      if (b) {
        march(
          s,
          p,
          L,
          b,
          hid.map((t) => t.id),
        );
        return;
      }
    }
    for (const [x, y] of s.woods)
      for (const b of k.others) {
        const q = hyp(b.x - x, b.y - y);
        if (q > 330 || b.o < 0) continue;
        const m = nearestTo(k.mine, x, y),
          d = q + hyp(m.x - x, m.y - y) * 0.6;
        if (d < near) {
          near = d;
          best = [x, y];
        }
      }
    if (best && k.free.length >= 8)
      Sim.order(s, p.id, k.closest(best[0], best[1], Math.ceil(k.free.length * 0.7)), best[0], best[1]);
  }
  // The engineer's castles go up between its foremost building without one and the nearest rival base
  function advance(s, p, L, mine) {
    const forts = mine.filter((b) => b.k === 'castle'),
      bare = mine.filter((b) => !forts.some((c) => hyp(b.x - c.x, b.y - c.y) < RULES.castle.aura));
    if (!p.inv.castle) return;
    let b = null,
      goal = null,
      d = 1e9;
    for (const c of bare.length ? bare : mine) {
      const f = nearestRival(s, p, c.x, c.y),
        q = f ? hyp(f.x - c.x, f.y - c.y) : 1e9;
      if (q < d) {
        d = q;
        b = c;
        goal = f;
      }
    }
    if (!goal) return;
    const step = Math.min(b.k === 'base' ? 190 : 100, Math.max(60, d - 200)) / d,
      x = b.x + (goal.x - b.x) * step,
      y = b.y + (goal.y - b.y) * step,
      top = nearestTo(
        s.hills.map(([x, y]) => ({ x, y })).filter((h) => hyp(h.x - b.x, h.y - b.y) < 230),
        x,
        y,
      );
    for (const [u, v, wide] of top
      ? [
          [top.x, top.y, 60],
          [x, y, 130],
        ]
      : [[x, y, 130]])
      for (let i = 0; i < 12 && p.inv.castle > 0; i++) {
        const a = rnd(s) * TAU,
          r = (wide * i) / 12;
        if (Sim.place(s, p.id, 'castle', u + cos(a) * r, v + sin(a) * r)) return;
      }
  }
  // The looter sets out as soon as a crate is announced, before it looks after anything but a building under attack. Whoever is marching past turns round for it too,
  // but for those on their way home, to another crate, or busy taking a building
  function loot(s, p, L, k) {
    if (!s.drops.length) return;
    const mine = s.structs.filter((b) => b.o === p.id),
      taking = s.structs.filter((b) => b.capBy === p.id),
      bound = (t, l, r) => l.some((b) => hyp(t.tx - b.x, t.ty - b.y) < r);
    let out = s.troops.filter(
      (t) =>
        t.o === p.id &&
        t.moving &&
        !bound(t, mine, 90) &&
        !bound(t, s.drops, 95) &&
        !taking.some((b) => hyp(t.x - b.x, t.y - b.y) < 120),
    );
    for (const d of s.drops) {
      if (d.k === 'wagon') {
        wagon(s, p, { ...L, loot: 1, nerve: 1.4 }, d, k);
        continue;
      }
      const siege = d.k === 'siege',
        there = s.troops.filter((t) => t.o === p.id && hyp(t.tx - d.x, t.ty - d.y) < Sim.ringOf(d)).length,
        n = Math.max(siege && !there ? k.free.length >> 1 : 0, Math.ceil(k.rush(d, 200) * 1.4) + 9 - there);
      const far = (t) => hyp(t.x - d.x, t.y - d.y),
        men = [...k.free, ...out.filter((t) => far(t) < 700)];
      if (n <= 0 || men.length < (siege || L.tally ? n : Math.min(n, 9))) continue;
      const go = new Set(
          men
            .sort((a, b) => far(a) - far(b))
            .slice(0, n)
            .map((t) => t.id),
        ),
        left = k.free.filter((t) => !go.has(t.id));
      k.free.splice(0, k.free.length, ...left);
      out = out.filter((t) => !go.has(t.id));
      for (const q of p.plans || []) {
        q.ids = q.ids.filter((i) => !go.has(i));
        q.wing = q.wing.filter((i) => !go.has(i));
      }
      Sim.order(s, p.id, [...go], d.x, d.y);
    }
  }
  // Deal a temper to a computer that has none (nor a mind, but for a whole level as a mind, as the lab has), one nobody else has if there is any left.
  function cast(s, p) {
    if ((p.mind && !MINDS[p.mind]?.temper) || Object.hasOwn(TEMPERS, p.temper)) return;
    const all = Object.keys(TEMPERS),
      left = all.filter((k) => !s.players.some((q) => q.temper === k)),
      from = left.length ? left : all;
    p.temper = from[Math.floor(rnd(s) * from.length)];
  }
  function tempered(V, T) {
    const L = {
      ...V,
      likes: T.likes,
      sly: T.sly,
      mass: T.mass ?? V.mass,
      saves: T.saves,
      lay: T.lay,
      act: T.act,
      first: T.first,
      shy: T.shy,
      raids: T.raids,
      near: T.near,
      haul: T.haul,
      rob: T.rob,
      want: { ...V.want },
    };
    for (const k of ['nerve', 'share', 'fronts', 'lurk', 'loot'])
      if (T[k] !== undefined) L[k] = (V[k] || 0) * T[k];
    if (T.guard) L.guard = Math.max(V.guard - 6, Math.round(V.guard * T.guard));
    L.firstRaid = V.firstRaid * (T.early ?? 1) + (T.from || 0);
    L.share = Math.min(0.95, L.share);
    for (const k in T.want) L.want[k] = (L.want[k] || 0) + T.want[k];
    return L;
  }

  // Deal everyone theirs before the first step, for a page that wants to introduce them. step would do the same.
  const meet = (s) => {
    for (const p of s.players) if (p.ai && p.alive) cast(s, p);
  };

  // How sharp a campaign foe is: 1 thinks like normal, 1.3 like hard, 0.7 like easy, and anything between
  function honed(L, k) {
    const { easy, hard } = LEVELS,
      normal = { ...LEVELS.normal, ...LEVELS.normal.mission },
      w = Math.max(-1, Math.min(1, (k - 1) / 0.3)),
      to = w < 0 ? easy : { ...hard, ...hard.mission },
      o = { ...L };
    for (const n of ['think', 'aim', 'crowd']) o[n] = normal[n] + (to[n] - normal[n]) * Math.abs(w);
    return o;
  }
  function step(s, dt, level = 'normal') {
    if (s.over !== null) return;
    const quiet = Sim.tale(s) || s.coach || s.scripted,
      V = quiet
        ? { ...LEVELS[level], ...LEVELS[level].mission }
        : s.mission
          ? { ...LEVELS[level], ...LEVELS[level].real }
          : LEVELS[level];
    const c = (s.clocks ||= s.players.map(() => rnd(s) * V.think)); // in the state, so a war handed to someone else goes on exactly alike
    for (const p of s.players)
      if (p.ai && p.alive) {
        if (V.temper) cast(s, p);
        const due = (c[p.id] -= dt) <= 0;
        if (!due && !p.offer) continue;
        const own = p.mind ? { ...honed(V, p.sharp || 1), ...(!s.mission?.real && MINDS[p.mind]) } : V, // in a `real` mission everyone plays by their temper
          L = V.temper && Object.hasOwn(TEMPERS, p.temper) ? tempered(own, TEMPERS[p.temper]) : own;
        if (p.offer) pick(s, p, L);
        if (due) {
          c[p.id] = L.think * (0.8 + rnd(s) * 0.4);
          build(s, p, L);
          if (p.inv.strike > 0 && rnd(s) < L.aim) strike(s, p, L);
          command(s, p, L);
        }
      }
  }
  function pick(s, p, L) {
    const have = (k) => s.structs.filter((b) => b.o === p.id && b.k === k).length;
    const want = {
      barracks: 3 - have('barracks') * 0.35,
      castle: 1.9 - have('castle') * 0.8,
      wall: 1,
      strike: 1.7,
    };
    for (const k in L.want) want[k] += L.want[k];
    const [a, b] = p.offer;
    Sim.choose(s, p.id, want[a] + rnd(s) >= want[b] + rnd(s) ? 0 : 1);
  }
  // The circle of forest or hill closest to any of these buildings. The list runs in seat order, so never just take the first.
  function nearest(list, from, d) {
    let m = null;
    for (const c of list)
      for (const b of from) {
        const q = hyp(b.x - c[0], b.y - c[1]);
        if (q < d) {
          d = q;
          m = c;
        }
      }
    return m;
  }
  function build(s, p, L) {
    const mine = s.structs.filter((b) => b.o === p.id);
    if (!mine.length) return;
    if (L.lay) L.lay(s, p, L, mine);
    const kept = (L.saves || []).map((k) => [k, p.inv[k]]);
    for (const [k] of kept) p.inv[k] = 0;
    usual(s, p, L, mine);
    for (const [k, n] of kept) p.inv[k] = n;
  }
  function usual(s, p, L, mine) {
    if (L.fort) fort(s, p, mine);
    for (const k of ['barracks', 'castle'])
      if (k === 'castle' || !(mine.filter((b) => b.k === k).length >= L.posts))
        for (let i = 0; i < 14 && p.inv[k] > 0; i++) {
          const c = mine[Math.floor(rnd(s) * mine.length)],
            a = rnd(s) * TAU,
            r = (c.k === 'base' ? 175 : 85) + rnd(s) * 110;
          const top = k === 'castle' && i < 5 && nearest(s.hills, [c], 330); // a castle belongs on high ground
          if (top) Sim.place(s, p.id, k, top[0] + cos(a) * i * 12, top[1] + sin(a) * i * 12);
          else Sim.place(s, p.id, k, c.x + cos(a) * r, c.y + sin(a) * r);
        }
    // Walls: a short arc facing the closest rival, in front of something worth keeping.
    if (p.inv.wall >= 6) {
      const c = mine[Math.floor(rnd(s) * mine.length)],
        foe = nearestRival(s, p, c.x, c.y);
      if (!foe) return;
      const L = RULES.wall.length,
        r = (c.k === 'base' ? RULES.gate.radius + 34 : 92) + rnd(s) * 30,
        da = L / r;
      const mid = atan2(foe.y - c.y, foe.x - c.x),
        n = 6,
        a0 = mid - (da * n) / 2;
      for (let i = 0; i < n; i++) {
        const a = a0 + i * da,
          b = a + da;
        Sim.placeWall(s, p.id, {
          x1: c.x + cos(a) * r,
          y1: c.y + sin(a) * r,
          x2: c.x + cos(b) * r,
          y2: c.y + sin(b) * r,
        });
      }
    }
  }
  // Build like someone who knows what an extra die is worth: barracks within reach of a castle, castles where they cover the most, and all of it away from rivals.
  function fort(s, p, mine) {
    const reach = RULES.castle.aura - 25,
      theirs = s.structs.filter((b) => b.o >= 0 && !ally(s, b.o, p.id)),
      near = (a, x, y) => hyp(a.x - x, a.y - y) < reach;
    for (const k of ['castle', 'barracks'])
      while (p.inv[k] > 0) {
        const forts = mine.filter((b) => b.k === 'castle'),
          bare = mine.filter((b) => b.k !== 'castle' && !forts.some((f) => near(f, b.x, b.y)));
        let best = null,
          score = -1;
        for (let i = 0; i < 40; i++) {
          const c = mine[Math.floor(rnd(s) * mine.length)],
            a = rnd(s) * TAU,
            r = (c.k === 'base' ? 165 : 60) + rnd(s) * 90,
            x = c.x + cos(a) * r,
            y = c.y + sin(a) * r;
          if (Sim.blockedAt(s, p.id, k, x, y)) continue;
          const far = Math.min(600, ...theirs.map((b) => hyp(b.x - x, b.y - y))) / 600;
          const q =
            k === 'castle'
              ? bare.filter((b) => near(b, x, y)).length + (Sim.height(s, x, y) > 0 ? 0.7 : 0) + far * 0.5
              : (forts.some((f) => near(f, x, y)) ? 1 : 0) + far;
          if (q > score) {
            score = q;
            best = [x, y];
          }
        }
        const b = best && Sim.place(s, p.id, k, best[0], best[1]);
        if (!b) break;
        mine.push(b);
      }
  }
  // A wagon: go for one nobody has, see ours home when rivals are about, and head off a rival's where it will be by the time we get there.
  function wagon(s, p, L, d, { free, rush, closest, foe }) {
    const held = d.capBy >= 0 && s.t >= d.at,
      ours = held && ally(s, d.capBy, p.id);
    if (rnd(s) > L.loot * (ours ? 1 : held ? (L.rob ?? 1) : (L.haul ?? 1)) || !free.length) return;
    const far = (q) => {
      let m = 1e9;
      for (const t of free) m = Math.min(m, hyp(t.x - q.x, t.y - q.y));
      return m;
    };
    let q = d;
    if (held) for (let i = 0; i < 3; i++) q = Sim.whither(d, far(q) / RULES.troop.speed);
    if (far(q) > (L.reach || 900)) return;
    const there = s.troops.filter(
        (t) =>
          !foe(t) &&
          ((hyp(t.x - d.x, t.y - d.y) < 80 && !t.moving) || (t.moving && hyp(t.tx - q.x, t.ty - q.y) < 110)),
      ).length,
      need = Math.ceil(rush(d, 170) * Math.min(1.3, L.nerve)) + (ours ? 4 : 6) - there;
    if (need > (ours ? 0 : 3) && free.length >= (ours ? 1 : need))
      Sim.order(s, p.id, closest(q.x, q.y, need + 1), q.x, q.y);
  }
  // Aim an airstrike at the thickest crowd of rivals that is clear of our own troops.
  function strike(s, p, L) {
    const R = RULES.strike.r;
    let best = null,
      most = L.crowd - 1;
    const foes = s.troops.filter((t) => !ally(s, t.o, p.id) && !t.moving && !Sim.hidden(s, t, p.id));
    for (let i = 0; i < foes.length; i += 4) {
      const f = foes[i];
      let n = 0;
      for (const t of s.troops) if (hyp(t.x - f.x, t.y - f.y) < R) n += ally(s, t.o, p.id) ? -2 : 1;
      if (n > most) {
        most = n;
        best = f;
      }
    }
    if (best) Sim.place(s, p.id, 'strike', best.x + (rnd(s) - 0.5) * 40, best.y + (rnd(s) - 0.5) * 40);
  }
  // ---- attacks ----------------------------------------------------------------
  // An attack under way is plain data in p.plans: { to: the building, ids: who goes, wing: who goes round the side and has yet to turn in, at: where they turn, by }.
  // Troops face whoever they fight, so a blow from the side is worth an extra die.
  function march(s, p, L, b, ids) {
    Sim.order(s, p.id, ids, b.x, b.y);
    if ((!L.wing && !L.flee) || b.o < 0) return;
    const q = { to: b.id, ids, wing: [], at: null, by: 0 };
    (p.plans ||= []).push(q);
    if (!L.wing || ids.length < 14) return;
    const own = new Set(ids),
      men = s.troops.filter((t) => own.has(t.id));
    let cx = 0,
      cy = 0;
    for (const t of men) {
      cx += t.x / men.length;
      cy += t.y / men.length;
    }
    if (hyp(cx - b.x, cy - b.y) < 260) return;
    const a = atan2(cy - b.y, cx - b.x),
      g = rnd(s) < 0.5 ? 1 : -1;
    for (const d of [g, -g]) {
      const x = b.x + cos(a + d) * 170,
        y = b.y + sin(a + d) * 170;
      if (
        Sim.offMap(s, x, y) ||
        Sim.deep(s, x, y) ||
        !Sim.dryWay(s, x, y, b.x, b.y) ||
        !Sim.dryWay(s, cx, cy, x, y)
      )
        continue;
      q.wing = men
        .sort((t, u) => hyp(t.x - x, t.y - y) - hyp(u.x - x, u.y - y))
        .slice(0, Math.round(men.length * L.wing))
        .map((t) => t.id);
      q.at = [Math.round(x), Math.round(y)];
      q.by = s.t + 2 + (1.3 * hyp(cx - x, cy - y)) / RULES.troop.speed;
      Sim.order(s, p.id, q.wing, x, y);
      return;
    }
  }
  function follow(s, p, L, mine, foes) {
    const men = new Map();
    for (const t of s.troops) if (t.o === p.id) men.set(t.id, t);
    p.plans = p.plans.filter((q) => {
      const b = s.structs.find((b) => b.id === q.to);
      q.ids = q.ids.filter((i) => men.has(i));
      const us = q.ids.map((i) => men.get(i));
      if (!b || us.length < 3 || ally(s, b.o, p.id)) return false; // won, or as good as wiped out
      q.wing = q.wing.filter((i) => men.has(i));
      if (q.wing.length) {
        const at = q.wing.filter((i) => {
          const t = men.get(i);
          return !t.moving || hyp(t.x - q.at[0], t.y - q.at[1]) < 70;
        });
        if (at.length * 2 >= q.wing.length || s.t > q.by) {
          Sim.order(s, p.id, q.wing, b.x, b.y);
          q.wing = [];
        }
      }
      if (us.every((t) => !t.moving)) return false;
      if (
        L.flee &&
        us.some((t) => hyp(t.x - b.x, t.y - b.y) < 150) &&
        foes(b.x, b.y, 190) > us.length * L.flee + 2 &&
        !(b.capBy === p.id && b.cap > 0.7)
      ) {
        // a lost cause: live to fight another day
        const home = [...mine].sort((c, d) => hyp(c.x - b.x, c.y - b.y) - hyp(d.x - b.x, d.y - b.y))[0];
        if (home) Sim.order(s, p.id, q.ids, home.x, home.y);
        return false;
      }
      return true;
    });
    return new Set(p.plans.flatMap((q) => q.wing));
  }
  function command(s, p, L) {
    const seen = s.troops.filter((t) => !Sim.hidden(s, t, p.id)),
      near = (x, y, r, f) => seen.filter((t) => f(t) && hyp(t.x - x, t.y - y) < r);
    const foe = (t) => !ally(s, t.o, p.id),
      mine = s.structs.filter((b) => b.o === p.id),
      others = s.structs.filter(foe),
      theirs = seen.filter(foe),
      foes = (x, y, r) => {
        let n = 0;
        const q = r * r;
        for (let i = 0; i < theirs.length; i++) {
          const t = theirs[i],
            u = t.x - x,
            v = t.y - y;
          if (u * u + v * v < q) n++;
        }
        return n;
      };
    const siege = Sim.sieging(s, p.id); // a day in which walls hardly matter is a day to go for a base
    const steep = (b) =>
      (s.structs.some(
        (c) =>
          c.k === 'castle' && c.o >= 0 && ally(s, c.o, b.o) && hyp(c.x - b.x, c.y - b.y) < RULES.castle.aura,
      ) ||
      (b.k === 'base' && b.o >= 0 && s.players[b.o].stand) ||
      Sim.height(s, b.x, b.y) > 0
        ? 1.5
        : 1) * (siege ? 0.75 : 1);
    const sent = p.plans?.length ? follow(s, p, L, mine, foes) : null;
    if (L.grudge > 1) {
      for (const id of p.had || []) {
        const b = s.structs.find((b) => b.id === id);
        if (b && b.o >= 0 && !ally(s, b.o, p.id)) p.grudge = b.o;
      }
      p.had = mine.map((b) => b.id);
    } // whoever took something of ours will hear from us
    // Free hands: standing still, and not busy taking a building.
    let free = s.troops.filter(
      (t) =>
        t.o === p.id &&
        !t.moving &&
        !sent?.has(t.id) &&
        !others.some((b) => b.capBy === p.id && hyp(b.x - t.x, b.y - t.y) < RULES[b.k].attackRadius) &&
        !s.drops.some((d) => hyp(d.x - t.x, d.y - t.y) < Sim.ringOf(d)),
    );
    if (rnd(s) < 0.9) free = free.filter((t) => t.land !== Sim.WOOD); // whoever lies in wait stays there a while
    const closest = (x, y, n) => {
      free.sort((a, b) => hyp(a.x - x, a.y - y) - hyp(b.x - x, b.y - y));
      return free.splice(0, n).map((t) => t.id);
    };

    const bound = (t, x, y, r) => t.moving && hyp(t.tx - x, t.ty - y) < r; // on the way there
    for (const b of mine) {
      if (L.shy && b.k !== 'base') continue;
      const n = foes(b.x, b.y, 190);
      if (!n) continue;
      const here = s.troops.filter(
          (t) => t.o === p.id && (hyp(t.x - b.x, t.y - b.y) < 90 || (L.tally && bound(t, b.x, b.y, 90))),
        ).length,
        need = Math.ceil(n * (L.alarm || 1.4)) + 2 - here;
      if (need > 0) Sim.order(s, p.id, closest(b.x, b.y, need + (b.k === 'base' ? 6 : 0)), b.x, b.y);
      else free = free.filter((t) => hyp(t.x - b.x, t.y - b.y) > 90);
    }
    // A teammate whose base is in trouble gets whatever help their own people there lack.
    if (s.teams)
      for (const b of s.structs)
        if (b.k === 'base' && b.o !== p.id && ally(s, b.o, p.id)) {
          const n = foes(b.x, b.y, 190),
            need = Math.ceil(n * 1.2) + 2 - near(b.x, b.y, 190, (t) => !foe(t)).length;
          if (
            n &&
            need > 0 &&
            free.length >= L.guard + 4 &&
            !s.troops.some((t) => t.o === p.id && t.moving && hyp(t.tx - b.x, t.ty - b.y) < 90)
          )
            Sim.order(s, p.id, closest(b.x, b.y, Math.min(need, free.length - L.guard)), b.x, b.y);
        }
    const rush = (d, r) => {
      let n = 0;
      for (const t of theirs) if (hyp(t.x - d.x, t.y - d.y) < r || (L.tally && bound(t, d.x, d.y, 90))) n++;
      return n;
    }; // rivals at a crate
    L.first?.(s, p, L, {
      rush,
      closest,
      foe,
      get free() {
        return free;
      },
    });
    // A crate is worth a squad, if one can get there with a fair chance.
    const might = s.players.map((q) => (q.alive ? Sim.strength(s, q.id) : 0)),
      top = Math.max(...might),
      behind = might[p.id] < 0.6 * top;
    const crates = () => {
      for (const d of s.drops) {
        if (d.own === p.id) continue;
        if (d.k === 'siege') {
          // whoever gets this one probably wins, so send half of everyone, and more if that is not enough
          const there = s.troops.filter((t) => !foe(t) && hyp(t.tx - d.x, t.ty - d.y) < Sim.ringOf(d)).length,
            need = Math.ceil(rush(d, 220) * 1.2) + 10 - there;
          if (need > 0 && free.length >= (L.tally ? need : Math.min(need, 8)) && rnd(s) < L.loot)
            Sim.order(s, p.id, closest(d.x, d.y, Math.max(need, Math.ceil(free.length / 2))), d.x, d.y);
          continue;
        }
        if (d.k === 'wagon') {
          wagon(s, p, L, d, { free, rush, closest, foe });
          continue;
        }
        if (rnd(s) > L.loot || s.troops.some((t) => !foe(t) && hyp(t.tx - d.x, t.ty - d.y) < 60)) continue;
        const need = Math.ceil(rush(d, 160) * Math.min(1.2, L.nerve)) + 5,
          squad = [...free].sort((a, b) => hyp(a.x - d.x, a.y - d.y) - hyp(b.x - d.x, b.y - d.y));
        if (free.length >= need && squad.length && hyp(squad[0].x - d.x, squad[0].y - d.y) < (L.reach || 900))
          Sim.order(s, p.id, closest(d.x, d.y, need + 2), d.x, d.y);
      }
    };
    if (behind) crates(); // nothing to lose
    // Leave a guard at each base.
    for (const b of mine) if (b.k === 'base') closest(b.x, b.y, L.guard);
    // And a few at every outpost, or a third side strolls in and takes it. In a duel they are better at the front.
    const rivals = s.players.filter((q) => q.alive && !ally(s, q.id, p.id));
    if (L.keep && rivals.some((q) => !ally(s, q.id, rivals[0].id)))
      for (const b of mine)
        if (b.k !== 'base') {
          const at = (t) => hyp(t.tx - b.x, t.ty - b.y) < 90;
          let spare = s.troops.filter((t) => t.o === p.id && at(t)).length - L.keep;
          if (spare < 0) Sim.order(s, p.id, closest(b.x, b.y, -spare), b.x, b.y);
          free = free.filter((t) => !at(t) || spare-- > 0);
        }
    if (free.length < 4) return;
    if (!behind) crates();
    if (L.stay || free.length < 4) return;
    const k = {
      mine,
      others,
      foe,
      foes,
      closest,
      need: (b) => Math.ceil(foes(b.x, b.y, 170) * L.nerve * steep(b)) + 4,
      get free() {
        return free;
      },
    };
    L.act?.(s, p, L, k);
    if (L.raids && s.final === null) raid(s, p, L, k); // but not in the endgame, or wars may never end: it is time for the bases
    if (free.length < 4) return;

    if (L.lurk && free.length >= 14 && s.woods.length && rnd(s) < L.lurk) {
      // lie in wait in the trees nearest home
      const w = nearest(
        s.woods.filter((w) => !s.troops.some((t) => t.o === p.id && hyp(t.tx - w[0], t.ty - w[1]) < 90)),
        mine,
        420,
      );
      if (w) Sim.order(s, p.id, closest(w[0], w[1], 8), w[0], w[1]);
    }
    const full = Sim.troopCount(s, p.id) >= Sim.housing(s, p.id) * 0.9;
    const power = s.players.map((q) => Sim.troopCount(s, q.id));
    const cx = free.reduce((n, t) => n + t.x, 0) / free.length,
      cy = free.reduce((n, t) => n + t.y, 0) / free.length;
    // Everyone gangs up on a runaway leader.
    const second = [...might].sort((a, b) => b - a)[1],
      giant =
        s.crown >= 0 && s.crown !== p.id
          ? s.crown
          : top > second * 1.3 && top !== might[p.id]
            ? might.indexOf(top)
            : -9;
    const crowded = rivals.some((q) => !ally(s, q.id, rivals[0].id))
      ? Sim.housing(s, p.id) * (L.mass || 0)
      : 0; // in a duel waiting only helps the other
    for (let k = 0; k < L.fronts && free.length >= 4; k++) {
      let best = null,
        score = 0;
      const going = s.troops.filter((t) => t.o === p.id && t.moving);
      for (const b of others) {
        if (b.o >= 0 && s.t < L.firstRaid * RULES.daySeconds) continue;
        if (going.some((t) => hyp(t.tx - b.x, t.ty - b.y) < 60)) continue;
        if (b.o < 0 && b.capBy >= 0 && b.capBy !== p.id && ally(s, b.capBy, p.id)) continue; // a teammate is already taking it
        if (b.o >= 0 && power[p.id] < crowded && s.final === null && !siege) continue;
        const def = foes(b.x, b.y, 170);
        if (
          def * L.nerve * (siege ? 0.75 : 1) + 4 > free.length &&
          !(full && L.share && free.length > 20 && power[p.id] > power[b.o])
        )
          continue; // not worth counting walls
        const walls = s.walls.filter((w) => foe(w) && Sim.cross(cx, cy, b.x, b.y, w)).length;
        const need = Math.ceil(def * L.nerve * steep(b)) + 4 + walls * (siege ? 0.5 : 2);
        if (free.length < need && !(full && L.share && free.length > 20 && power[p.id] > power[b.o]))
          continue;
        // Go for the throat once clearly stronger; otherwise nibble at outposts.
        const ahead = b.o >= 0 ? power[p.id] / (power[b.o] + 8) : 1;
        const worth =
          { base: siege || ahead > 1.25 ? 5 : 1.4, barracks: 1.5, castle: 0.9 }[b.k] *
          (L.likes?.[b.o < 0 ? 'grey' : b.k] || 1) *
          (b.o >= 0 && b.o === p.grudge ? L.grudge : 1);
        const q =
          (worth * (b.o === giant ? 1.8 : 1) * (0.7 + rnd(s) * 0.6)) /
          (hyp(b.x - cx, b.y - cy) + 260) /
          (1 + def * 0.04 * (L.sly || 1));
        if (q > score) {
          score = q;
          best = { b, n: b.o < 0 ? need + 2 : Math.max(need * 1.3, free.length * L.share) };
        }
      }
      if (!best) break;
      march(s, p, L, best.b, closest(best.b.x, best.b.y, Math.ceil(best.n)));
    }
  }
  const AI = { step, meet, LEVELS, MINDS, TEMPERS };
  if (typeof module !== 'undefined') module.exports = AI;
  else root.AI = AI;
})(typeof self !== 'undefined' ? self : globalThis);
