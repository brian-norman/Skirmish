// The catalog of strategies: plans people are likely to follow, each as a script a computer can play. `lab.ts --suite strategies` plays them
// against each other and counts how many are worth playing. .claude/rules/measuring.md says how to read it.
//
// { id, words,       what a person would say they are doing
//   uses,            the entries of RULES this plan leans on. It is left out of any game that lacks one of them or has it switched off
//   shows,           how to tell that the script really does it: a trait from TRAITS that must be clearly above ('strikes') or below ('-first') the average
//   mind,            laid over the ordinary computer (LEVELS in ai.ts). stay: it only defends and opens crates, the plan does the attacking
//   keeps,           pieces only the plan may place, so the computer does not put them somewhere random first
//   pick(k),         which morning card, 0 or 1. Without it: the computer's taste, shifted by mind.want
//   plan(k, mem),    runs about as often as the computer thinks, and gives orders before it does. k: see kit. mem: an empty object to remember things in
//   meant }          a control, not a strategy: how much of an even share it should win. It is not counted
// Orders go through the same functions as a person's. Use k.rnd(), never Math.random.
const CATALOG = [
  { id: 'allrounder', words: 'A bit of everything: the ordinary computer', uses: [], mind: {} },
  {
    id: 'rusher',
    words: 'Everyone at the nearest rival base, from the first day',
    uses: ['base', 'barracks'],
    shows: '-first',
    mind: { stay: true, guard: 0, want: { barracks: 1, strike: 1 } },
    keeps: ['barracks'],
    plan(k) {
      const goal = k.bases().sort((a, b) => k.walk(a) - k.walk(b))[0];
      if (!goal) return;
      const home = k.mine('base')[0]; // barracks go up close to the victim, and new troops with them
      if (k.me.inv.barracks) {
        const d = k.dist(home, goal);
        const at = Math.max(0.3, 1 - 330 / d);
        k.build('barracks', { x: home.x + (goal.x - home.x) * at, y: home.y + (goal.y - home.y) * at }, 220);
      }
      const hands = k.hands(0);
      if (hands.length >= Math.max(k.s.t < 60 ? 14 : 10, k.need(goal, 1.05))) k.send(hands, goal, 999);
      else {
        for (const b of k.greys()) if (!k.going(b) && k.far(b) < 450) k.send(hands, b, k.need(b, 1.2), true);
      }
    },
  },
  {
    id: 'raider',
    words: 'Small squads at badly guarded outposts, several at once',
    uses: ['barracks'],
    shows: 'outposts',
    mind: { stay: true, guard: 4, want: { barracks: 0.5 } },
    plan(k) {
      const hands = k.hands(5);
      for (const b of k
        .outposts()
        .sort((a, b) => k.far(a) * (1 + k.guards(a) / 6) - k.far(b) * (1 + k.guards(b) / 6))
        .slice(0, 4)) {
        if (!k.going(b)) k.send(hands, b, k.need(b, 1.2), true);
      }
      const prey = k.weakest();
      if (prey && hands.length >= k.need(prey, 1.5) + 10) k.send(hands, prey, 999);
    },
  },
  {
    id: 'expander',
    words: 'Grabs every grey building, then lives off the land',
    uses: ['neutrals', 'barracks'],
    shows: 'greys',
    mind: { guard: 3, firstRaid: 1.5, nerve: 1.5, want: { barracks: 1 } },
    plan(k) {
      const hands = k.hands(2);
      for (const b of k.greys().sort((a, b) => k.far(a) - k.far(b))) {
        if (!k.going(b)) k.send(hands, b, k.need(b, 1.2), true);
      }
    },
  },
  {
    id: 'boomer',
    words: 'Barracks first, fighting later, then one big army',
    uses: ['barracks'],
    shows: 'first',
    mind: { firstRaid: 2, nerve: 1.5, guard: 5, share: 0.9, want: { barracks: 3 } },
  },
  {
    id: 'castler',
    words: 'Pushes castles forward, on hills if it can, and fights beside them',
    uses: ['castle', 'hill'],
    shows: 'castles',
    mind: { guard: 4, want: { castle: 1.6 } },
    keeps: ['castle'],
    plan(k) {
      const goal = k.weakest();
      if (!goal || !k.me.inv.castle) return;
      const front =
        k
          .mine()
          .filter((b) => !k.mine('castle').some((c) => k.dist(b, c) < k.R.castle.aura))
          .sort((a, b) => k.dist(a, goal) - k.dist(b, goal))[0] || k.home(goal);
      const d = k.dist(front, goal) || 1;
      const step = Math.min(front.k === 'base' ? 190 : 100, Math.max(60, d - 200)) / d;
      const spot = { x: front.x + (goal.x - front.x) * step, y: front.y + (goal.y - front.y) * step };
      const top = k.s.hills
        .map(([x, y]) => ({ x, y }))
        .filter((h) => k.dist(h, front) < 230)
        .sort((a, b) => k.dist(a, spot) - k.dist(b, spot))[0];
      if (top && k.build('castle', top, 60)) return;
      k.build('castle', spot, 130);
    },
  },
  {
    id: 'bomber',
    words: 'Saves airstrikes for the defenders of a building, and walks in behind them',
    uses: ['strike'],
    shows: 'strikes',
    mind: { guard: 5, loot: 1, nerve: 1.6, want: { strike: 4 } },
    keeps: ['strike'],
    plan(k) {
      if (!k.me.inv.strike) return;
      const hands = k.hands(4);
      let best = null;
      let most = 0;
      for (const b of [...k.bases(), ...k.outposts(false)]) {
        const n = k.guards(b);
        const score = n * (b.k === 'base' ? 1.5 : 1) - k.far(b) / 200;
        if (n >= 7 && hands.length >= n * 0.8 + 4 && score > most) {
          most = score;
          best = b;
        }
      }
      if (!best) return;
      const crowd = k.crowd(best, 170);
      if (!crowd) return;
      k.drop(crowd);
      k.send(hands, best, 999);
    },
  },
  {
    id: 'scavenger',
    words: 'First at every crate, and in force',
    uses: ['supply'],
    shows: 'crates',
    mind: { nerve: 1.8, guard: 4, loot: 1, want: { strike: 1 } },
    plan(k) {
      const hands = k.hands(3);
      for (const d of k.s.drops) {
        if (d.k !== 'siege' && !k.going(d, 60, 6)) {
          k.send(hands, d, Math.ceil(k.rivals(d, 160) * 1.3) + 7, true);
        }
      }
    },
  },
  {
    id: 'carter',
    words: 'Goes for every wagon in force, and sees it home',
    uses: ['wagon'],
    from: 4,
    shows: 'wagons',
    mind: { nerve: 1.6, guard: 4, loot: 0.8 },
    plan(k) {
      const hands = k.hands(3);
      for (const d of k.wagons()) {
        const ours = d.capBy >= 0 && !k.foe(d.capBy);
        const to = k.meet(d);
        const n = Math.ceil(k.rivals(d, 200) * 1.3) + 8 - k.friends(d, 80);
        if (n > 0 && !k.going(to, 110, n)) k.send(hands, to, n, !ours);
      }
    },
  },
  {
    id: 'highwayman',
    words: 'Lets others load the wagon, walls off the road ahead of it, and robs them there',
    uses: ['wagon', 'wall'],
    from: 4,
    shows: 'robbed',
    mind: { nerve: 1.5, guard: 4, loot: 0.4 },
    keeps: ['wall'],
    plan(k, mem) {
      const hands = k.hands(3);
      for (const d of k.wagons()) {
        const theirs = d.capBy >= 0 && k.foe(d.capBy);
        if (theirs && k.me.inv.wall >= 4 && mem.at !== d.id && k.far(d) < 700 && hands.length > 9) {
          const q = k.Sim.whither(d, 6);
          const l = k.dist(q, d);
          if (l > 60) {
            mem.at = d.id;
            const u = (q.x - d.x) / l;
            const v = (q.y - d.y) / l;
            for (let i = -2; i < 2; i++) {
              k.Sim.placeWall(k.s, k.me.id, {
                x1: q.x - v * i * 40,
                y1: q.y + u * i * 40,
                x2: q.x - v * (i + 1) * 40,
                y2: q.y + u * (i + 1) * 40,
              });
            }
          }
        }
        const n = Math.ceil(k.rivals(d, 130) * 1.25) + (theirs ? 4 : 7) - k.friends(d, 80);
        if (n <= 0) continue;
        if (theirs) {
          const to = k.meet(d);
          if (!k.going(to, 110, n)) k.send(hands, to, n, true);
        } else if (d.capBy >= 0) k.send(hands, k.meet(d), n);
        else {
          const to = k.bases().sort((p, q) => k.dist(p, d) - k.dist(q, d))[0];
          const f = to && Math.min(0.4, 150 / k.dist(to, d));
          const lair = to && { x: d.x + (to.x - d.x) * f, y: d.y + (to.y - d.y) * f };
          if (lair && !k.going(lair, 60, 8) && k.friends(lair, 70) < 8) k.send(hands, lair, 10);
        }
      }
    },
  }, // beside the road it will most likely take
  {
    id: 'ambusher',
    words: 'Hides the army in a forest near the front and strikes from there',
    uses: ['wood', 'charge', 'flank'],
    shows: 'woods',
    mind: { guard: 4, lurk: 0.3 },
    plan(k) {
      // from forest to forest: those near a building we want hold the squad until it is big enough, and it sets out from under the trees
      const hands = k.hands(3);
      const woods = k.s.woods.map(([x, y, r]) => ({ x, y, r }));
      const goals = [...k.bases(), ...k.outposts()];
      let best = null;
      let near = 1e9;
      for (const w of woods) {
        const hid = hands.filter((t) => k.dist(t, w) < w.r + 40);
        if (hid.length < 5) continue;
        const pass = k.crowd(w, w.r + 120);
        if (pass && hid.length >= k.rivals(pass, 70)) {
          k.send(hid, pass, 999);
          return;
        }
        const b = goals
          .filter((b) => k.dist(b, w) < 420 && hid.length >= k.need(b, 1.1))
          .sort((a, b) => k.dist(a, w) - k.dist(b, w))[0];
        if (b) {
          k.send(hid, b, 999);
          return;
        }
      }
      for (const w of woods) {
        for (const b of goals) {
          const d = k.dist(w, b) + k.far(w) * 0.6;
          if (k.dist(w, b) < 330 && k.far(w) < 800 && d < near) {
            near = d;
            best = w;
          }
        }
      }
      if (best) {
        k.send(
          hands.filter((t) => k.dist(t, best) > best.r + 40),
          best,
          999,
          false,
          7,
        );
      }
    },
  },
  {
    id: 'kingslayer',
    words: 'Grows quietly and hits whoever wears the crown, for the reward',
    uses: ['crown'],
    shows: 'crowned',
    mind: { firstRaid: 1.5, nerve: 1.7, guard: 5, want: { barracks: 1 } },
    plan(k) {
      const o = k.s.crown;
      if (o < 0 || !k.foe(o)) return;
      const hands = k.hands(3);
      const theirs = k.s.structs
        .filter((b) => b.o === o)
        .sort((a, b) => k.far(a) * (1 + k.guards(a) / 8) - k.far(b) * (1 + k.guards(b) / 8));
      for (const b of theirs) if (hands.length >= k.need(b, 0.9)) return k.send(hands, b, k.need(b, 1.4));
    },
  },
  {
    id: 'vulture',
    words: "Waits until a rival's army is away or hurt, then takes their base",
    uses: ['base'],
    shows: '-outposts',
    mind: { stay: true, guard: 4, want: { barracks: 1 } },
    plan(k) {
      const hands = k.hands(4);
      for (const b of k.greys()) if (!k.going(b)) k.send(hands, b, k.need(b, 1.2), true);
      const open = k
        .bases()
        .filter((b) => hands.length >= k.need(b, 1.3) + 4)
        .sort((a, b) => k.guards(a) * 40 + k.far(a) - k.guards(b) * 40 - k.far(b))[0];
      if (open) k.send(hands, open, 999);
      else if (k.full()) {
        const b = k.outposts(false).sort((a, b) => k.need(a, 1) - k.need(b, 1))[0];
        if (b && hands.length >= k.need(b, 1.2)) k.send(hands, b, k.need(b, 1.5));
      }
    },
  },
  {
    id: 'warden',
    words: 'Rings its outposts with walls, so that nearly everyone can go and fight',
    uses: ['wall'],
    shows: 'walls',
    mind: { guard: 2, share: 0.9, nerve: 1.3, want: { wall: 3 } },
    keeps: ['wall'],
    plan(k) {
      const open = [...k.mine('barracks'), ...k.mine('castle')]
        .filter((b) => k.ringed(b) < 7)
        .sort((a, b) => k.threat(a) - k.threat(b))[0];
      if (open && k.me.inv.wall >= 6) k.ring(open, 58);
      else if (k.me.inv.wall >= 24) k.ring(k.mine('base')[0], k.R.gate.radius + 30);
    },
  },
  {
    id: 'finisher',
    words: 'Stays strong and out of trouble, and wins the endgame with the siege crate',
    uses: ['final', 'castle'],
    shows: 'sieges',
    mind: { firstRaid: 2, nerve: 1.6, guard: 7, want: { barracks: 1, castle: 0.5 } },
    plan(k) {
      if (k.s.final === null) return;
      const hands = k.hands(3);
      const crate = k.s.drops.find((d) => d.k === 'siege');
      const goal = k.weakest();
      if (crate) return k.send(hands, crate, 999);
      if (k.sieging() && goal && hands.length >= 8) k.send(hands, goal, 999);
    },
  },
  // Controls.
  {
    id: 'turtle',
    words: 'Sits at home behind walls. Must be a poor plan, but not a hopeless one',
    uses: ['wall', 'castle'],
    meant: [0.2, 0.9],
    mind: { firstRaid: 4, nerve: 3, guard: 18, loot: 0.3, want: { castle: 0.9, wall: 0.9 } },
  },
  {
    id: 'aimless',
    words: 'Any card, and any troops to any building. If this does well, choices do not matter',
    uses: [],
    meant: [0, 0.5],
    mind: { stay: true, guard: 0, loot: 0, lurk: 0, aim: 0.2 },
    pick: (k) => (k.rnd() < 0.5 ? 0 : 1),
    plan(k) {
      if (k.rnd() < 0.3) {
        const all = k.s.structs;
        const b = all[Math.floor(k.rnd() * all.length)];
        k.send(
          k.hands(0).filter(() => k.rnd() < 0.5),
          b,
          999,
        );
      }
    },
  },
];
// Entries of RULES that nobody can build a plan on, and why. A new rule must be used by a strategy or stand here: `lab.ts check` insists.
const AMBIENT = {
  daySeconds: 'pace',
  evening: "a picture, and the campaign's bees",
  battleTick: 'pace',
  startTroops: 'the same for all',
  startKit: 'the same for all',
  dailyWalls: 'the same for all',
  wallBundle: 'size of a card',
  troop: 'how everyone moves and fights',
  mostDice: 'a limit',
  behind: 'happens to you',
  stand: 'happens to you',
  mend: 'campaign only',
  gate: 'everyone has one',
  river: 'part of the map',
  bridge: 'part of the map',
  water: 'part of the map',
};
const has = (R, k) => R[k] !== undefined && R[k] !== false && R[k].on !== false;
// Those that can be played under these rules, and any that come with a rule tried by --mod.
// `from`: a plan for that many players or more.
const playable = (R, more = []) => [...CATALOG, ...more].filter((c) => c.uses.every((k) => has(R, k)));

// What a plan can see and do: only what a person could. Lists of troops are eaten up by send.
function kit(Sim, s, me) {
  const R = Sim.RULES;
  const dist = (a, b) => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
  const foe = (o) => !Sim.ally(s, o, me.id);
  const walks = new Map();
  const k = {
    Sim,
    s,
    me,
    R,
    dist,
    foe,
    rnd: () => Sim.rnd(s),
    mine: (kind) => s.structs.filter((b) => b.o === me.id && (!kind || b.k === kind)),
    bases: () => s.structs.filter((b) => b.k === 'base' && b.o >= 0 && foe(b.o)),
    greys: () => s.structs.filter((b) => b.o < 0),
    outposts: (grey = true) => s.structs.filter((b) => b.k !== 'base' && (b.o >= 0 ? foe(b.o) : grey)),
    home: (p) => k.mine().sort((a, b) => dist(a, p) - dist(b, p))[0],
    far: (p) => {
      let d = 1e9;
      for (const b of s.structs) if (b.o === me.id) d = Math.min(d, dist(b, p));
      return d;
    }, // from our nearest building, as the crow flies
    walk: (b) => {
      if (!walks.has(b.id)) {
        const h = k.mine('base')[0] || b;
        walks.set(b.id, Sim.quickest(s, h.x, h.y, b.x, b.y).cost);
      }
      return walks.get(b.id);
    }, // from our base, round the water
    rivals: (p, r) =>
      s.troops.reduce((n, t) => n + (foe(t.o) && dist(t, p) < r && !Sim.hidden(s, t, me.id)), 0),
    guards: (b) => k.rivals(b, 170),
    need: (b, nerve) =>
      Math.ceil(
        k.guards(b) *
          nerve *
          (s.structs.some((c) => c.k === 'castle' && c.o >= 0 && foe(c.o) && dist(c, b) < R.castle.aura)
            ? 1.4
            : 1),
      ) +
      4 +
      (b.k === 'base' && b.o >= 0 && !k.sieging() ? 4 : 0),
    weakest: (outposts) =>
      [...k.bases(), ...(outposts ? k.outposts(false) : [])].sort(
        (a, b) => k.guards(a) * 25 + k.far(a) - k.guards(b) * 25 - k.far(b),
      )[0],
    wagons: () => s.drops.filter((d) => d.k === 'wagon'),
    friends: (p, r) => s.troops.reduce((n, t) => n + (!foe(t.o) && !t.moving && dist(t, p) < r), 0),
    meet: (d) => {
      let q = d;
      if (d.capBy >= 0 && s.t >= d.at) {
        for (let i = 0; i < 3; i++) q = Sim.whither(d, k.far(q) / R.troop.speed);
      }
      return { x: q.x, y: q.y };
    }, // where a wagon will be by the time we get there
    threat: (p) => Math.min(1e9, ...k.bases().map((b) => dist(b, p))),
    sieging: () => Sim.sieging(s, me.id),
    full: () => Sim.troopCount(s, me.id) >= Sim.housing(s, me.id) * 0.9,
    // Troops with nothing to do, less a guard of n for each base of ours. Whoever is capturing, opening a crate or, unless `hidden`, lying in the woods, is busy.
    hands(n, hidden = true) {
      let free = s.troops.filter(
        (t) =>
          t.o === me.id &&
          !t.moving &&
          (hidden || t.land !== Sim.WOOD) &&
          !s.structs.some((b) => b.capBy === me.id && dist(b, t) < R[b.k].attackRadius) &&
          !s.drops.some((d) => dist(d, t) < Sim.ringOf(d)),
      );
      for (const b of k.mine('base')) {
        const stay = new Set(
          [...free]
            .sort((p, q) => dist(p, b) - dist(q, b))
            .slice(0, Math.max(n, k.rivals(b, 190) ? k.rivals(b, 190) + 3 : 0)),
        );
        free = free.filter((t) => !stay.has(t));
      }
      return free;
    },
    going: (p, r = 70, n = 1) =>
      s.troops.reduce(
        (m, t) => m + (t.o === me.id && t.moving && Math.sqrt((t.tx - p.x) ** 2 + (t.ty - p.y) ** 2) < r),
        0,
      ) >= n || s.structs.some((b) => b.id === p.id && b.capBy === me.id),
    // The n nearest of these go there. whole: all n or nobody. least: not worth it for fewer.
    send(list, p, n, whole = false, least = 1) {
      if ((whole && list.length < n) || list.length < least) return 0;
      list.sort((a, b) => dist(a, p) - dist(b, p));
      const go = list.splice(0, n);
      if (go.length) {
        Sim.order(
          s,
          me.id,
          go.map((t) => t.id),
          p.x,
          p.y,
        );
      }
      return go.length;
    },
    build(kind, p, wide) {
      for (let i = 0; i < 12 && me.inv[kind] > 0; i++) {
        const a = k.rnd() * 6.283;
        const r = (wide * i) / 12;
        if (Sim.place(s, me.id, kind, p.x + Sim.cos(a) * r, p.y + Sim.sin(a) * r)) return true;
      }
      return false;
    },
    crowd(p, r) {
      let best = null;
      let most = 3;
      const all = s.troops.filter((t) => dist(t, p) < r + R.strike.r && !Sim.hidden(s, t, me.id));
      for (const f of all) {
        if (foe(f.o) && dist(f, p) < r) {
          let n = 0;
          for (const t of all) if (dist(t, f) < R.strike.r) n += foe(t.o) ? 1 : -2;
          if (n > most) {
            most = n;
            best = { x: f.x, y: f.y };
          }
        }
      }
      return best;
    },
    drop: (p) => Sim.place(s, me.id, 'strike', p.x, p.y),
    ringed: (b) =>
      s.walls.reduce(
        (n, w) =>
          n + (w.o === me.id && Math.abs(dist({ x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2 }, b) - 58) < 14),
        0,
      ),
    ring(b, r) {
      if (!b) return;
      const n = Math.ceil((6.2832 * r) / R.wall.length);
      const at = (i) => [b.x + Sim.cos((i * 6.28318) / n) * r, b.y + Sim.sin((i * 6.28318) / n) * r];
      for (let i = 0; i < n; i++) {
        const [x1, y1] = at(i);
        const [x2, y2] = at(i + 1);
        Sim.placeWall(s, me.id, { x1, y1, x2, y2 });
      }
    },
  };
  return k;
}

// ---- what somebody really did -----------------------------------------------------
// Seen from outside, so it also shows whether a script does what its words say, and which two plans are really one.
const TRAITS = {
  first: 'min to 1st attack',
  abroad: '% away from home',
  barracks: 'barracks/day',
  castles: 'castles/day',
  walls: 'walls/day',
  strikes: 'strikes/day',
  crates: 'crates and wagons/day',
  wagons: 'wagons brought home/day',
  robbed: 'wagons robbed/day',
  greys: 'greys in 2 days',
  outposts: 'outposts/day',
  bases: 'bases taken',
  crowned: "rewards per day of a rival's crown",
  woods: '% in woods',
  sieges: 'siege crates per endgame',
  fronts: 'attacks at once',
};
function watcher(Sim, s) {
  const did = s.players.map(() => ({
    first: null,
    abroad: 0,
    woods: 0,
    seen: 0,
    barracks: 0,
    castles: 0,
    walls: 0,
    strikes: 0,
    crates: 0,
    wagons: 0,
    robbed: 0,
    greys: 0,
    outposts: 0,
    bases: 0,
    crowned: 0,
    sieges: 0,
    king: 0,
    fronts: 0,
  }));
  const dist = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
  let last = s.next;
  return {
    event(e) {
      // before the list is emptied
      if (e.k === 'aim') did[e.o].strikes++;
      else if (e.k === 'open') {
        did[e.o][e.kind === 'siege' ? 'sieges' : 'crates']++;
        if (e.kind === 'wagon') did[e.o].wagons++;
      } else if (e.k === 'haul') {
        if (e.was >= 0 && !Sim.ally(s, e.was, e.o)) did[e.o].robbed++;
      } else if (e.k === 'build') {
        const b = s.structs.find((b) => b.x === e.x && b.y === e.y);
        if (b) did[e.o][b.k === 'castle' ? 'castles' : 'barracks']++;
      } else if (e.k === 'take') {
        const d = did[e.o];
        if (e.b === 'base') d.bases++;
        else if (e.was < 0) d.greys += s.t < 90;
        else d.outposts++;
        if (e.prize) d.crowned++;
      }
    },
    look() {
      // every few seconds
      for (const w of s.walls) if (w.id >= last && did[w.o]) did[w.o].walls++;
      last = s.next;
      for (const p of s.players) {
        if (p.alive) {
          const d = did[p.id];
          const mine = s.troops.filter((t) => t.o === p.id);
          const own = s.structs.filter((b) => b.o === p.id);
          const theirs = s.structs.filter((b) => b.k === 'base' && b.o >= 0 && !Sim.ally(s, b.o, p.id));
          d.seen++;
          d.king += s.crown >= 0 && !Sim.ally(s, s.crown, p.id);
          if (!mine.length) continue;
          d.woods += mine.filter((t) => t.land === Sim.WOOD).length / mine.length;
          d.fronts += s.structs.filter(
            (b) =>
              b.o >= 0 &&
              !Sim.ally(s, b.o, p.id) &&
              mine.filter((t) => t.moving && Math.abs(t.tx - b.x) < 60 && Math.abs(t.ty - b.y) < 60).length >=
                3,
          ).length;
          d.abroad += mine.filter((t) => own.every((b) => dist(b, t) > 220)).length / mine.length;
          if (d.first === null && theirs.some((b) => mine.filter((t) => dist(t, b) < 200).length >= 6)) {
            d.first = s.t / 60;
          }
        }
      }
    },
    done: () =>
      did.map((d) => {
        const out = {};
        const days = Math.max(1, (d.seen * 5) / 45);
        const r = (v) => Math.round(v * 1000) / 1000;
        for (const t in TRAITS) {
          out[t] =
            t === 'first'
              ? r(d.first ?? Math.max(6, s.t / 60))
              : t === 'abroad' || t === 'woods' || t === 'fronts'
                ? r(((t === 'fronts' ? 1 : 100) * d[t]) / Math.max(1, d.seen))
                : t === 'bases' || t === 'greys'
                  ? d[t]
                  : t === 'sieges'
                    ? s.final === null
                      ? null
                      : d[t]
                    : t === 'crowned'
                      ? d.king < 3
                        ? null
                        : r((d[t] * 9) / d.king)
                      : r(d[t] / days);
        }
        return out;
      }),
  };
}
export { CATALOG, AMBIENT, TRAITS, playable, kit, watcher };
