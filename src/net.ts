// @ts-nocheck
// Online play. Everyone runs the same exact simulation; only commands travel.
// The relay keeps the clock (worker/war.ts): it puts everyone's commands in order, ten turns a second, and nobody steps
// past a turn they have not received. It waits for nobody. A phone that loses its connection stops alone, asks for the turns
// it missed as soon as it is back (sync), and runs through them; after a while without it the computer plays its colour.
// Before the war everything rides on presence (see relay-client.ts), which always delivers the latest value.
// Only a copy of the war that no longer fits, because it is too old or out of step, is replaced by another player's (fall, seek, feed, load).
import * as AI from './ai.ts';
import { Relay } from './relay-client.ts';
import * as Sim from './sim.ts';

  // What this plays with. Everything here goes through it, so that a test can put something else in the place of a part.
  const parts = { AI, Relay, Sim };

  const STEPS = 3,
    V = 3,
    SEATS = 8,
    COLORS = 8,
    LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ',
    CHOOSE = 15,
    MODES = ['free', 'sides', 'coop'];
  const now = () => performance.now() / 1000,
    size = (v) => JSON.stringify(v).length;
  const clean = (v) =>
    String(v ?? '')
      .replace(/[\p{C}\p{Z}]+/gu, ' ')
      .trim()
      .slice(0, 14);
  const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);

  let R = null,
    status = 'idle',
    G = null,
    code = '',
    phase = 'idle',
    host = false,
    boss = null,
    order = [],
    opts = { bots: 1, level: 'normal', mode: 'free' },
    mine = { name: '', color: 0 },
    P = null,
    begun = -9,
    seenBoss = 0; // V: pages with another number cannot play together
  let prior = null; // in the lobby of a rematch: the war before it, { id, seats }. Who was in that one has a seat only after asking for it (`again`)
  let side = null,
    sat = new Map(); // the side I asked for, and as host, the side everyone is on
  const cb = { change() {}, start() {}, wait() {}, lost() {}, back() {}, seat() {} };
  const peers = () => (G ? G.peers() : []),
    self = () => peers().find((p) => p.sameTab)?.peer;
  const say = (o) => G?.presence(o).catch(() => {});

  async function open() {
    if (status === 'ready' || status === 'wait') return;
    clearTimeout(retry);
    status = 'wait';
    cb.change();
    try {
      R = await parts.Relay.find();
      status = R ? 'ready' : 'none';
      tries = 0;
    } catch {
      status = 'down';
      retry = setTimeout(open, Math.min(60, 4 * 2 ** tries++) * 1000);
    } // no network, perhaps. It may be back soon
    cb.change();
  }
  let retry = 0,
    tries = 0;
  function quit(why) {
    if (G) G.why = why;
    const was = phase,
      cold = P?.cold;
    if (cold) P.cold = null;
    close();
    if (cold) cold.no(new Error(why));
    else if (was === 'play' || was === 'lobby') cb.lost(why, was);
  }
  let entry = 0;
  function close() {
    entry++;
    post.length = 0;
    const g = G,
      cold = P?.cold;
    G = null;
    P = null;
    phase = 'idle';
    host = false;
    boss = null;
    order = [];
    code = '';
    told = '';
    side = null;
    sat = new Map();
    prior = null;
    opts.want = undefined;
    if (g) {
      g.presence({ bye: 1 }).catch(() => {});
      setTimeout(() => g.leave().catch(() => {}), 400);
    }
    cold?.no(new Error('left'));
  }
  async function enter(c, key) {
    const mineNow = ++entry,
      g = await R.join('skirmish-' + c.toLowerCase(), key).catch((e) => {
        throw mineNow === entry ? e : new Error('left');
      });
    if (mineNow !== entry) {
      g.leave();
      throw new Error('left');
    }
    G = g;
    code = c;
    seenBoss = now();
    G.onWords((m) => {
      if (G === g) word(m);
    });
    G.onPost((from, m) => {
      if (G === g) mail(from, m);
    });
    G.onPeers(hear, (why) => {
      if (G === g) quit(why === 'moved' ? why : 'gone');
    });
    return g;
  }
  const nap = (ms) => new Promise((r) => setTimeout(r, ms)),
    same = (g) => {
      if (G !== g) throw new Error(g.why || 'left');
    }; // whoever gave up on a room may be on the way into another one already

  async function create(me) {
    mine = me;
    if (!R) throw new Error('none');
    for (let i = 0; i < 6; i++) {
      const c = Array.from(
        crypto.getRandomValues(new Uint32Array(4)),
        (n) => LETTERS[n % LETTERS.length],
      ).join('');
      const g = await enter(c);
      await nap(900);
      same(g);
      if (G.war || peers().some((p) => !p.sameTab && !p.presence.bye)) {
        G = null;
        g.leave().catch(() => {});
        continue;
      } // somebody has this code
      host = true;
      boss = self();
      phase = 'lobby';
      lobby();
      return code;
    }
    throw new Error('busy');
  }
  // What a host's browser keeps, so that a page that was reloaded, or closed by the phone, finds the way back to its own room: the same person to those waiting there.
  const lodge = () =>
    phase === 'lobby' && host ? { code, key: G.key, opts, side, order, sat: [...sat], prior } : null;
  async function reopen(t, me) {
    await online();
    const g = await enter(t.code, t.key);
    mine = me;
    boss = self();
    if (
      G.war
        ? !G.war.go
        : peers().some((p) => !p.sameTab && p.presence.lead && !p.presence.set?.closed && !p.presence.bye)
    ) {
      close();
      throw new Error('taken');
    }
    const o = t.opts || {};
    opts = {
      bots: int(o.bots, 0, SEATS - 1, 1),
      level: Object.hasOwn(parts.AI.LEVELS, o.level) ? o.level : 'normal',
      mode: MODES.includes(o.mode) ? o.mode : 'free',
    };
    side = int(t.side, 0, 1, null);
    order = Array.isArray(t.order) ? t.order : [];
    sat = new Map(
      Array.isArray(t.sat) ? t.sat.filter((x) => Array.isArray(x) && int(x[1], 0, 1, -1) >= 0) : [],
    );
    prior = t.prior && Array.isArray(t.prior.seats) ? t.prior : null;
    host = true;
    phase = 'lobby';
    if (g.war) word({ war: g.war });
    if (phase === 'lobby') lobby(); // the page may have gone just after it started the war
  }
  async function join(c, me) {
    mine = me;
    if (!R) throw new Error('none');
    c = c.toUpperCase();
    const g = await enter(c);
    say({ v: V, name: clean(me.name), color: me.color, again: 1 });
    for (let i = 0; i < 800; i++) {
      // two minutes. A host who is just sending the code to somebody has left the page, and phones then drop the connection
      await nap(150);
      same(g);
      if (i === 30) cb.wait();
      const b = leader() || peers().find((p) => p.presence.lead && !p.presence.bye);
      if (!b && !G.war) continue;
      const why =
        G.war || b.presence.set?.closed
          ? 'started'
          : b.presence.v !== V
            ? 'version'
            : b.presence.set?.seats?.length >= SEATS && !b.presence.set.seats.some((x) => x[0] === self())
              ? 'full'
              : b.presence.set
                ? ''
                : 'started';
      if (why) {
        close();
        throw new Error(why);
      }
      host = false;
      boss = b.peer;
      phase = 'lobby';
      seenBoss = now();
      hear();
      return c;
    }
    close();
    throw new Error('nobody');
  }
  // The same people once more, in the same room and with the same settings. The first who asks is the host, whoever that was before. If two ask at
  // once, both see it and the earlier seat of the war before it stays host.
  const leader = () => {
    const rank = (p) => {
      const i = prior ? prior.seats.indexOf(p.peer) : -1;
      return i < 0 ? SEATS : i;
    };
    return peers()
      .filter((p) => p.presence.lead && p.presence.set?.seats && !p.presence.bye)
      .sort((a, b) => rank(a) - rank(b))[0];
  };
  function rematch(me) {
    if (phase !== 'play' || !P.s || P.s.over === null || !G || !R.connected()) return false;
    G.order({ a: P.at, over: 1 });
    const { go, seat } = P;
    prior = { id: P.id, seats: go.seats.map((x) => x[0]) };
    P = null;
    post.length = 0;
    phase = 'lobby';
    view = null;
    told = '';
    begun = -9;
    order = [];
    mine = { ...me, color: go.seats[seat][1] };
    opts = { bots: go.bots, level: go.level, mode: go.mode, want: go.bots };
    side = go.mode === 'sides' ? go.seats[seat][3] : null;
    sat = new Map(go.seats.map((x) => [x[0], x[3]]));
    const l = leader();
    host = !l;
    boss = l ? l.peer : self();
    seenBoss = now();
    say({ v: V, name: clean(mine.name), color: mine.color, side, again: 1, lead: null, set: null });
    hear();
    return true;
  }
  const asking = () =>
    phase === 'play' && P.s && P.s.over !== null
      ? peers()
          .filter(
            (p) =>
              !p.sameTab && p.presence.again && p.presence.v === V && !p.presence.bye && seated(p.peer) >= 0,
          )
          .map((p) => clean(p.presence.name) || 'Someone')
      : []; // who would like a rematch
  // ---- before the war: who is in, which colours, how many computers -----------------
  // free: everyone for themselves. sides: people pick one of two teams, and computers fill up the smaller. coop: people against computers.
  // The team of every player, people first and then computers, or null without teams. Every browser works this out from the same numbers.
  function teams(v) {
    if (v.mode === 'coop') return [...v.seats.map(() => 0), ...Array(v.bots).fill(1)];
    if (v.mode !== 'sides') return null;
    const t = v.seats.map((x) => x[3]);
    for (let i = 0; i < v.bots; i++) {
      const ones = t.reduce((n, k) => n + k, 0);
      t.push(ones < t.length - ones ? 1 : 0);
    }
    return t;
  }
  const fair = (v) => {
    const t = teams(v);
    return !t || (t.includes(0) && t.includes(1));
  }; // somebody to fight
  function lobby() {
    const here = peers().filter((p) => !p.presence.bye),
      me = self();
    if (!me) return;
    order = order.filter((id) => here.some((p) => p.peer === id));
    if (!order.includes(me)) order.unshift(me);
    for (const p of here)
      if (
        !order.includes(p.peer) &&
        order.length < SEATS &&
        p.presence.name !== undefined &&
        p.presence.v === V &&
        (p.presence.again || !prior?.seats.includes(p.peer))
      )
        order.push(p.peer);
    const stale = here.find((p) => p.peer !== me && p.presence.name !== undefined && p.presence.v !== V);
    const used = new Set(),
      seats = order.map((id) => {
        const d = id === me ? mine : here.find((p) => p.peer === id).presence;
        let c = int(d.color, 0, COLORS - 1, 0);
        while (used.has(c)) c = (c + 1) % COLORS;
        used.add(c);
        return [
          id,
          c,
          clean(d.name) || 'Player ' + (order.indexOf(id) + 1),
          seatSide(id, id === me ? side : d.side),
        ];
      });
    for (const id of sat.keys()) if (!order.includes(id)) sat.delete(id);
    opts.bots = Math.min(
      SEATS - seats.length,
      Math.max(seats.length < 2 || opts.mode === 'coop' ? 1 : 0, opts.want ?? opts.bots),
    ); // want: as many as in the war before, whatever it takes while people are still coming in
    const o = {
        v: V,
        lead: 1,
        name: clean(mine.name),
        color: mine.color,
        set: { seats, bots: opts.bots, level: opts.level, mode: opts.mode },
      },
      j = JSON.stringify([o, stale]);
    if (j === told) return;
    told = j;
    say(o);
    view = { seats, ...opts, stale: stale ? clean(stale.presence.name) || 'Someone' : '' };
    cb.change();
  }
  // Whoever has not picked a side joins the smaller one, and stays there.
  function seatSide(id, asked) {
    if (int(asked, 0, 1, -1) >= 0) sat.set(id, asked);
    else if (!sat.has(id)) {
      const ones = [...sat.values()].reduce((n, k) => n + k, 0);
      sat.set(id, ones < sat.size - ones ? 1 : 0);
    }
    return sat.get(id);
  }
  let view = null,
    told = '';
  function profile(me) {
    mine = me;
    if (phase !== 'lobby') return;
    host ? lobby() : say({ name: clean(me.name), color: me.color });
  }
  function take(k) {
    side = k;
    if (phase !== 'lobby') return;
    host ? lobby() : say({ side: k });
  }
  function setup(o) {
    if ('bots' in o) opts.want = undefined;
    Object.assign(opts, o);
    if (host && phase === 'lobby') lobby();
  }
  let wanted = -99;
  function start(still) {
    // the war begins for everyone, this page too, when the relay says so
    if (!host || phase !== 'lobby' || now() - begun < 3) return;
    if (!still) wanted = now();
    lobby();
    if (!fair(view)) return;
    const { seats, bots, level, mode } = view,
      go = { seed: crypto.getRandomValues(new Uint32Array(1))[0] % 1e9, seats, bots, level, mode };
    if (G.order({ open: { w: idOf(go), go, seats: seats.map((x) => x[0]) } })) begun = now();
  }
  function good(go) {
    return (
      go &&
      Number.isInteger(go.seed) &&
      Array.isArray(go.seats) &&
      go.seats.length <= SEATS &&
      int(go.bots, 0, SEATS - 1, -1) >= 0 &&
      go.seats.length + go.bots >= 2 &&
      go.seats.length + go.bots <= SEATS &&
      Object.hasOwn(parts.AI.LEVELS, go.level) &&
      go.seats.every(
        (x) => Array.isArray(x) && int(x[1], 0, COLORS - 1, -1) >= 0 && int(x[3], 0, 1, -1) >= 0,
      ) &&
      MODES.includes(go.mode) &&
      fair(go)
    );
  }

  // ---- the war --------------------------------------------------------------------------
  function play(go) {
    const seat = go.seats.findIndex((x) => x[0] === self());
    if (seat < 0) return quit('started');
    prior = null;
    opts.want = undefined;
    say({ again: null, ...(host && { set: { closed: 1 } }) });
    P = make(go, seat);
    phase = 'play';
    cb.start({ seat, seed: go.seed, level: go.level, bots: go.bots, teams: teams(go), seats: people(go) });
  }
  const people = (go) => go.seats.map((x) => ({ color: x[1], name: clean(x[2]) }));
  const idOf = (go) =>
    go.seats
      .map((x) => x[0])
      .join('')
      .slice(0, 16) + go.seed.toString(36).padStart(6, '0'); // the same for everyone in the war
  // recv: the last turn received, at: the last one played. hist: the commands of all turns after floor. q: my commands that have no turn yet.
  // live: turns are coming in. pad: how many turns to stay behind the clock, more on a jittery line. low: the fewest that were in hand lately, wait: for how long before pad may shrink.
  function make(go, seat) {
    const t = now();
    return {
      id: idOf(go),
      go,
      seat,
      s: null,
      live: false,
      asked: -1e9,
      said: -1e9,
      turnAt: t,
      back: null,
      cold: null,
      lost: 0,
      ended: 0,
      falls: [],
      fed: {},
      recv: 0,
      at: 0,
      sub: 0,
      acc: 0,
      floor: 0,
      hist: [],
      eras: [],
      q: [],
      qAt: 0,
      seq: 0,
      done: Array(go.seats.length).fill(0),
      gone: new Set(),
      mark: null,
      run: false,
      pad: 2,
      eased: t,
      low: 9,
      wait: 15,
      trust: 2.5,
    };
  }
  const seated = (id) => P.go.seats.findIndex((x) => x[0] === id);
  function hear() {
    // someone came, went or changed something
    if (!G || phase !== 'lobby') return;
    const l = leader();
    if (host) {
      if (!prior || !l || l.peer === self()) return lobby();
      host = false;
      told = '';
      say({ lead: null, set: null });
    } // somebody asked for the rematch at the same moment
    if (l && (prior || !peers().find((p) => p.peer === boss)?.presence.lead)) boss = l.peer;
    const b = peers().find((p) => p.peer === boss)?.presence;
    if (!b) return cb.change();
    seenBoss = now();
    if (b.bye) return quit('host');
    if (b.set?.closed) return quit('started'); // without us: we were out of touch just then
    if (b.set?.seats) {
      view = {
        seats: b.set.seats
          .filter((x) => Array.isArray(x))
          .slice(0, SEATS)
          .map((x) => [x[0], int(x[1], 0, COLORS - 1, 0), clean(x[2]), int(x[3], 0, 1, 0)]),
        mode: MODES.includes(b.set.mode) ? b.set.mode : 'free',
        bots: int(b.set.bots, 0, SEATS - 1, 0),
        level: String(b.set.level),
      };
      cb.change();
    }
  }
  function word(m) {
    // from the relay
    if (m.no && phase === 'lobby' && host && now() - wanted < 15) {
      begun = -9;
      return void setTimeout(() => start(true), 1000);
    } // somebody is still playing the last moments of the war before
    if (
      m.war &&
      phase === 'lobby' &&
      good(m.war.go) &&
      idOf(m.war.go) !== prior?.id &&
      (m.war.by === boss ||
        (m.war.go.seats.some((x) => x[0] === m.war.by) && view?.seats.some((x) => x[0] === m.war.by)))
    )
      return play(m.war.go);
    if (phase !== 'play') return;
    if (m.up) {
      P.live = false;
      P.asked = -1e9;
    } // a new connection knows nothing about us yet
    else if (m.t) turn(m);
    else if (m.sync) synced(m.sync);
    else if (m.none) {
      if (P.live) {
        P.live = false;
        P.asked = -1e9;
      }
    } else if (m.old) {
      if (!P.back) fall();
    } else if (m.off) {
      console.warn('Skirmish: seat', P.seat, 'drifted at turn', P.mark?.[0]);
      fall(m.off);
    } else if (m.need !== undefined) {
      if (!P.back) G.order({ open: whole(int(m.need, 0, P.recv, P.recv)) });
    } else if (m.no) {
      if (!P.ended) quit(P.cold ? 'nobody' : 'over');
    } // once it has ended, the others may have begun another
  }
  function turn(m) {
    if (!P.live) return;
    if (m.t !== P.recv + 1) {
      P.live = false;
      return;
    }
    P.recv = m.t;
    P.turnAt = now();
    P.trust = 2.5;
    for (const [i, c] of m.l || []) {
      P.hist.push([m.t, i, c]);
      if (c[0] === 'ai') {
        P.gone.add(i);
        if (i === P.seat) {
          P.q = [];
          P.seq = P.done[i];
        } else cb.seat(i, true);
      } else if (c[0] === 'me') {
        P.gone.delete(i);
        if (i !== P.seat) cb.seat(i, false);
      } else {
        P.done[i]++;
        if (i === P.seat) P.q = P.q.filter((x) => x[0] > P.done[i]);
      }
    }
    if (P.hist.length > 800) {
      P.floor = Math.max(P.floor, Math.min(P.at, P.recv - 600));
      P.hist = P.hist.filter((h) => h[0] > P.floor);
    }
  }
  function synced(o) {
    // everything we missed, and from now on every turn as it comes
    if ((P.back && !P.back.open) || o.w !== P.id || seated(o.by) < 0 || o.from > P.recv || o.turn < P.recv)
      return;
    P.hist = P.hist.concat(o.log.filter((h) => h[0] > P.recv));
    P.recv = o.turn;
    P.done = o.done;
    P.gone = seatsIn(o.gone);
    P.eras = o.eras;
    P.live = true;
    P.back = null;
    P.turnAt = now();
    const mine = P.done[P.seat];
    P.q = P.gone.has(P.seat) ? [] : P.q.filter((c) => c[0] > mine).map((c, k) => [mine + 1 + k, c[1]]);
    P.seq = mine + P.q.length;
    press();
    if (P.cold) landed();
  }
  const seatsIn = (l) => new Set(l.filter((i) => int(i, 0, P.go.seats.length - 1, -1) >= 0));
  function send(cmd) {
    if (!P || P.back || P.gone.has(P.seat)) return false;
    const c = JSON.parse(JSON.stringify(cmd));
    if (size(c) > 3800 || P.q.length > 40) return false;
    P.q.push([++P.seq, c]);
    if (P.live) {
      if (P.q.length === 1) P.qAt = now();
      G.order({ c: P.q.at(-1) });
    }
    return true; // without a connection it waits in q for the next one
  }
  function press() {
    P.qAt = now();
    if (P.live) for (const c of P.q.slice(0, 20)) G.order({ c });
  }
  let beaten = 0;
  function beat() {
    // runs on a timer, so it survives a hidden tab
    if (!G) return;
    const t = now(),
      up = R.connected();
    if (t - beaten > 3) {
      seenBoss = t;
      if (P) P.turnAt = t;
    } // this phone was asleep: that others were quiet meanwhile says nothing about them
    credit = Math.min(20, credit + (t - beaten) * 20);
    beaten = t;
    while (up && post.length && credit >= 1) {
      credit--;
      G.post(...post.shift());
    }
    if (phase === 'lobby') {
      if (!host && up) {
        if (!peers().some((p) => p.peer === boss)) {
          if (t - seenBoss > 120) quit('host');
        } else seenBoss = t;
      }
      return;
    } // a host may well leave the page for a moment, to send the code to someone
    if (phase === 'play') follow(t, up);
  }
  function follow(t, up) {
    P.ended = P.s && P.s.over !== null ? P.ended || t : 0;
    if (P.ended && t - P.ended > 10) {
      P.lost = 0;
      return;
    } // over: say no more, so that the clock stops. Not at once, as only a word from us can show that our copy was wrong about it
    if (document.hidden) {
      P.lost = 0;
      P.turnAt = t;
      return;
    } // say nothing: the computer may as well play until someone looks
    const mine = !P.gone.has(P.seat),
      behind = P.recv - P.at;
    P.lost = up && P.live && mine && behind < 50 && G.quiet() < 1.5 ? 0 : P.lost || t;
    if (!up) return;
    if (G.quiet() > P.trust) {
      P.trust = Math.min(10, P.trust * 1.5);
      return G.redial();
    } // turns come ten times a second, so this line is dead, whatever the browser thinks. Or so slow that no answer can be back yet: trust the next one a little longer
    const ready = P.live && !mine && behind < 15; // caught up: please give me my colour back
    if (t - P.said >= (ready ? 0.3 : 1)) {
      P.said = t;
      if (P.live) {
        G.order({
          a: P.at,
          ...(P.ended && { over: 1 }),
          ...(P.mark && { k: P.mark }),
          ...(ready && { me: 1 }),
        });
        P.mark = null;
      } else G.ping();
    }
    if (P.back) return seek(t);
    if (P.live && t - P.turnAt > 6) P.live = false;
    if (!P.live) {
      if (t - P.asked > 2.5) {
        P.asked = t;
        G.order({
          sync: { w: P.id, era: P.eras.at(-1)?.[0] || '', at: P.recv, n: P.go.seats.length - P.gone.size },
        });
      }
      return;
    }
    if (P.q.length && t - P.qAt > 2) press();
  }
  // Called every frame. Plays received turns at an even pace, a little behind the clock to hide jitter.
  function drive(s, dt, each) {
    if (!P) return 1;
    P.s = s;
    if (P.back) return 1;
    const t = now(),
      have = P.recv - P.at,
      rest = () => {
        P.acc = Math.min(1 / 30, P.acc + dt);
        return P.acc * 30;
      }; // rest: finish the last step, and stand still there
    if (!P.run) {
      if (have < P.pad) return rest();
      P.run = true;
    }
    if (have < 1 && !P.sub) {
      P.run = false;
      P.pad = Math.min(5, P.pad + 1);
      P.eased = t;
      P.low = 9;
      P.wait = Math.min(60, P.wait * 2);
      return rest();
    } // ran dry: keep a little more in hand
    if (t - P.eased > P.wait) {
      if (P.low > 1) P.pad = Math.max(1, P.pad - 1);
      P.eased = t;
      P.low = 9;
      P.wait = Math.max(15, P.wait / 2);
    } // always one to spare: an order may as well take less long
    const rush = have > 25,
      until = performance.now() + (have > 100 ? 30 : 12);
    P.acc +=
      dt *
      (have > P.pad + 8 ? 2 : have > P.pad + 3 ? 1.4 : have > P.pad + 1 ? 1.08 : have < P.pad - 1 ? 0.92 : 1); // rush: run through what we missed as fast as this phone can while still drawing
    while (rush ? P.recv - P.at > P.pad && performance.now() < until : P.acc >= 1 / 30) {
      if (!P.sub) {
        if (P.at >= P.recv) {
          P.acc = 1 / 30;
          break;
        }
        P.low = Math.min(P.low, P.recv - P.at);
        if (P.at && P.at % 40 === 0) P.mark = [P.at, parts.Sim.mark(s)];
        P.at++;
        for (const h of P.hist)
          if (h[0] === P.at)
            h[2]?.[0] === 'ai' || h[2]?.[0] === 'me'
              ? s.players[h[1]] && (s.players[h[1]].ai = h[2][0] === 'ai')
              : parts.Sim.apply(s, h[1], h[2]);
      }
      P.sub = (P.sub + 1) % STEPS;
      P.acc = rush ? 0 : P.acc - 1 / 30;
      tick(s, 1 / 30, P.go.level);
      each();
      if (!P) return 1;
      if (have > 100) s.ev.length = 0; // old news
    }
    return Math.min(1, P.acc * 30);
  }
  // The world holds still each morning until every person has chosen, or time runs out.
  function tick(s, dt, level) {
    const slow = s.players.filter((p) => !p.ai && p.alive && p.offer);
    if (slow.length && s.over === null) {
      s.hold = (s.hold || 0) + dt;
      parts.AI.step(s, 0, level);
      if (s.hold < CHOOSE) return;
      for (const p of slow) parts.Sim.choose(s, p.id, 0);
    }
    s.hold = 0;
    parts.Sim.step(s, dt);
    parts.AI.step(s, dt, level);
  }
  // ---- a copy of the war from another player -----------------------------------------------
  // Zipped, as a few letters. P.back is set while we need it: { since, at: last asked or heard, n: number of the request, who: we asked, parts, open: going on with our own }.
  const LETTER = 3800,
    zips = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
  const post = [];
  let credit = 20,
    asked = 0;
  function fall(who) {
    // what we have is no use any more. who: somebody whose copy is good
    const t = now();
    P.falls = P.falls.filter((x) => t - x < 60).concat(t);
    if (P.falls.length > 8) return quit('drift');
    P.back = { since: t, at: -1e9, n: 0, who: '', first: who, parts: [] };
    P.live = false;
    P.q = [];
    P.mark = null;
  }
  function seek(t) {
    const B = P.back;
    if (t - B.at < 4) return;
    B.at = t;
    B.parts = [];
    const all = peers()
      .filter((p) => !p.sameTab && !p.presence.bye && seated(p.peer) >= 0)
      .map((p) => p.peer);
    if (P.s && t - B.since > (all.length ? 12 : 3)) {
      B.open = true;
      G.order({ open: whole(P.recv) });
    } // nobody has it any more: go on from what we last saw. The relay refuses if somebody does
    else if (!P.s && t - B.since > 15) return quit('nobody');
    if (all.length) {
      B.who = all.includes(B.first) ? B.first : all[(all.indexOf(B.who) + 1) % all.length];
      B.first = null;
      B.n = asked = Math.max(asked + 1, Date.now() % 1e9);
      G.post(B.who, `want.${B.n}.${zips ? 1 : 0}`);
    }
  }
  function whole(low) {
    // what the relay needs to open this war again, with everything after a turn
    low = Math.max(low, P.floor);
    let log = P.hist.filter((h) => h[0] > low);
    if (size(log) > 2e5) {
      low = P.recv;
      log = [];
    }
    return {
      w: P.id,
      go: P.go,
      seats: P.go.seats.map((x) => x[0]),
      turn: P.recv,
      low,
      log,
      done: P.done,
      gone: [...P.gone],
      eras: P.eras,
    };
  }
  function landed() {
    const cold = P.cold;
    P.cold = null;
    cb.back({ state: P.s, seat: P.seat, level: P.go.level, seats: people(P.go), cold: !!cold });
    cold?.ok();
  }
  const shot = () => ({
    s: { ...P.s, ev: [] },
    at: P.at,
    sub: P.sub,
    recv: P.recv,
    hist: P.hist.filter((h) => h[0] > P.at),
    eras: P.eras,
    done: P.done,
    gone: [...P.gone],
  });
  async function feed(to, n, zip) {
    // hand over the war
    const w = P,
      g = G,
      t = now();
    if (!P.s || !P.live || P.back || t - P.fed[to] < 1.5) return;
    P.fed[to] = t;
    zip = zip && zips ? 1 : 0;
    const raw = new TextEncoder().encode(JSON.stringify(shot())),
      bytes = zip ? await through(raw, new CompressionStream('gzip')) : raw;
    if (P !== w || G !== g || P.fed[to] !== t) return;
    let bin = '';
    for (let k = 0; k < bytes.length; k += 8192) bin += String.fromCharCode(...bytes.subarray(k, k + 8192));
    const text = btoa(bin),
      of = Math.ceil(text.length / LETTER);
    for (let k = post.length; k--;) if (post[k][0] === to) post.splice(k, 1); // an older copy, half sent
    for (let k = 0; k < of; k++)
      post.push([to, [n, k, of, zip, text.slice(k * LETTER, (k + 1) * LETTER)].join('.')]);
  }
  async function through(bytes, stream, most = 8e6) {
    // zip or unzip, but never without end
    const r = new Blob([bytes]).stream().pipeThrough(stream).getReader(),
      all = [];
    let n = 0;
    for (;;) {
      const { done, value } = await r.read();
      if (done) break;
      n += value.length;
      if (n > most) {
        r.cancel().catch(() => {});
        throw new Error('too big');
      }
      all.push(value);
    }
    const out = new Uint8Array(n);
    n = 0;
    for (const a of all) {
      out.set(a, n);
      n += a.length;
    }
    return out;
  }
  async function mail(from, m) {
    if (phase !== 'play' || typeof m !== 'string' || from === self() || seated(from) < 0) return;
    const want = m.match(/^want\.(\d+)\.([01])$/);
    if (want) return feed(from, +want[1], +want[2]);
    const B = P.back;
    if (!B || from !== B.who) return;
    const [, n, k, of, zip, d] = m.match(/^(\d+)\.(\d+)\.(\d+)\.([01])\.([\w+/=]+)$/) || [];
    if (+n !== B.n || +of > 300 || +k >= +of) return;
    B.at = now();
    B.parts[+k] = d;
    if (Object.keys(B.parts).length < +of) return;
    const w = P,
      text = B.parts.join('');
    B.parts = [];
    try {
      const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0)),
        o = JSON.parse(
          new TextDecoder().decode(+zip ? await through(bytes, new DecompressionStream('gzip')) : bytes),
        );
      if (P === w && P.back === B && B.n === +n && sane(o)) {
        load(o);
        if (!P.cold) landed();
      }
    } catch (e) {
      console.warn('Skirmish: could not read the war', e);
    }
  }
  // Never trust a state that came from outside: right shape, plain words, real numbers. (Some of it ends up on the page.)
  const plain = (v, deep = 0) =>
    v === null ||
    typeof v === 'boolean' ||
    typeof v === 'number' ||
    (typeof v === 'string'
      ? /^\w{0,20}$/.test(v)
      : typeof v === 'object' &&
        deep < 8 &&
        Object.keys(v).every((k) => /^\w{1,20}$/.test(k) && k !== '__proto__' && plain(v[k], deep + 1)));
  function sane(o) {
    const n = P.go.seats.length,
      s = o?.s,
      sides = teams(P.go),
      big = (v) => int(v, 0, 1e8, -1) >= 0;
    return (
      !!s &&
      plain(s) &&
      !s.mission &&
      !s.scripted &&
      [
        'players',
        'troops',
        'structs',
        'walls',
        'river',
        'woods',
        'hills',
        'bridges',
        'coast',
        'lakes',
        'drops',
        'bombs',
      ].every((k) => Array.isArray(s[k])) &&
      ['w', 'h', 't', 'n', 'day', 'rng'].every((k) => Number.isFinite(s[k])) &&
      [s.w, s.h].every((v) => v >= 100 && v <= 20000) && // sim.ts sets memory aside by the size of the map
      s.players.length === n + P.go.bots &&
      !s.teams === !sides &&
      s.players.every(
        (p, i) =>
          p?.id === i &&
          p.team === (sides ? sides[i] : i) &&
          int(p.color, 0, COLORS - 1, -1) >= 0 &&
          int(p.by ?? -1, -1, n + P.go.bots - 1, -2) >= -1 &&
          ['kills', 'lost', 'taken'].every((k) => Number.isFinite(p[k])) &&
          ['barracks', 'castle', 'wall'].every((k) => Number.isFinite(p.inv?.[k])),
      ) &&
      big(o.at) &&
      big(o.recv) &&
      o.recv >= o.at &&
      int(o.sub, 0, STEPS - 1, -1) >= 0 &&
      Array.isArray(o.hist) &&
      o.hist.every(Array.isArray) &&
      Array.isArray(o.done) &&
      o.done.length === n &&
      o.done.every(big) &&
      Array.isArray(o.gone) &&
      Array.isArray(o.eras) &&
      o.eras.every((e) => Array.isArray(e) && typeof e[0] === 'string' && big(e[1]))
    );
  }
  function load(o) {
    // from here the relay can bring us up to date
    P.s = parts.Sim.fit(o.s);
    P.s.ev = [];
    Object.assign(P, {
      at: o.at,
      sub: o.sub,
      recv: o.recv,
      floor: o.at,
      hist: o.hist,
      eras: o.eras,
      done: o.done,
      gone: seatsIn(o.gone),
      acc: 0,
      run: false,
      q: [],
      seq: o.done[P.seat],
      mark: null,
      back: null,
      live: false,
      asked: -1e9,
    });
  }
  // What to keep so that this browser can come back later, even after closing the page. null when there is nothing worth it.
  const ticket = () =>
    phase === 'play' && P.s && !P.cold ? { code, key: G.key, go: P.go, seat: P.seat, shot: shot() } : null;
  async function online() {
    // leave whatever we were in, and find the server
    if (phase !== 'idle') close();
    const mineNow = ++entry;
    open();
    for (let i = 0; status === 'wait' && i < 100; i++) await nap(150);
    if (mineNow !== entry) throw new Error('left');
    if (status !== 'ready') throw new Error('server');
  }
  async function resume(t) {
    if (!good(t?.go) || !t.go.seats[t.seat]) throw new Error('nobody');
    await online();
    await enter(t.code, t.key);
    if (self() !== t.go.seats[t.seat][0]) {
      close();
      throw new Error('nobody');
    }
    P = make(t.go, t.seat);
    try {
      if (sane(t.shot)) load(t.shot);
    } catch {
      P.s = null;
    }
    phase = 'play';
    if (!P.s) fall();
    return new Promise((ok, no) => {
      P.cold = { ok, no };
    });
  }
  setInterval(beat, 40);
  export const Net = {
    parts,
    open,
    resume,
    reopen,
    get ticket() {
      return ticket();
    },
    get lodge() {
      return lodge();
    },
    get away() {
      return P?.lost ? now() - P.lost : 0;
    }, // seconds since we lost touch
    rematch,
    get asking() {
      return asking();
    },
    get again() {
      return !!prior;
    },
    create,
    join,
    close,
    profile,
    pick: take,
    teams,
    fair,
    setup,
    start,
    send,
    drive,
    cb,
    SEATS,
    CHOOSE,
    get status() {
      return status;
    },
    get phase() {
      return phase;
    },
    get host() {
      return host;
    },
    get hostAway() {
      return phase === 'lobby' && !host && R.connected() && !peers().some((p) => p.peer === boss);
    },
    get code() {
      return code;
    },
    get view() {
      return view;
    },
    get me() {
      return self();
    },
    get warId() {
      return P && P.id;
    },
    get debug() {
      return P;
    },
  };
