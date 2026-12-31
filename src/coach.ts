// The first war: a real one, on a small hand-made map against one easy rival, with somebody looking over your shoulder. Five prompts
// (BASICS) teach picking up, sending, taking and building while the rival sleeps. After that it is a war like any other, and a prompt
// (CUES) comes up only when there is something to use it on, once each. Everything it remembers is in s.coach, as plain data, so that it is saved with the war.
import type {
  Basic,
  Card,
  CoachView,
  Cue,
  CueView,
  FirstWarOptions,
  LearnerView,
  LineCue,
  PlaceCue,
  Screen,
  SlipKind,
} from './coach/types.ts';
import * as Sim from './sim.ts';
import type { Circle, CoachedWar, Piece, PlayerId, Point, State, Struct, Troop } from './sim/types.ts';

export type * from './coach/types.ts';

const { RULES, sin, cos } = Sim;
const hyp = (x: number, y: number) => Math.sqrt(x * x + y * y);
const ME = 0;
const FOE = 1;
const DAY = RULES.daySeconds;
const WIDE = 1400;
const HIGH = 1000; // lying down. Standing up, for a phone, it is turned so that you start at the bottom
const REST = 10;
const AGAIN = 30; // seconds of quiet between prompts, and before the same one may come back
const CALM = [0.7, 0.7, 0.85]; // how fast the first days go by
const QUIET = 70; // seconds of war before the first crate
const FIRST = 2;
const VISIT = 0.4;
const BAND = 5;
const MORE = 3; // from this day (0 is the first) the rival comes once a day at this time, with so many, and so many more each day

/** A new first war, on its own map. */
function build({
  portrait = false,
  colors = [0, 1],
  seed = 1,
  again = false,
}: FirstWarOptions = {}): CoachedWar {
  // again: they have played this one before, so go straight to the war
  const on = (x: number, y: number): Point => (portrait ? [y, WIDE - x] : [x, y]);
  const s = Sim.blank({ players: 2, w: portrait ? HIGH : WIDE, h: portrait ? WIDE : HIGH, seed, colors });
  const G = RULES.gate;
  const turn = (Math.PI * 2) / G.segments;
  const post = on(540, 700);
  const spot = on(250, 850);
  const hill = (x: number, y: number): Circle => [...on(x, y), 82];
  const wood = (x: number, y: number) =>
    [
      [0, 0, 52],
      [44, 12, 38],
      [-42, 14, 36],
    ].map(([u, v, r]): Circle => {
      const [X, Y] = on(x + u, y + v);
      return [X, Y, r];
    });
  s.hills = [hill(440, 370), hill(960, 630)];
  s.woods = [...wood(700, 810), ...wood(700, 190)]; // the same ground for both, turned half way round
  [on(240, 600), on(1160, 400)].forEach(([x, y], o) => {
    Sim.addStruct(s, 'base', o, x, y);
    for (let i = 0; i < G.segments; i++) {
      Sim.addWall(
        s,
        o,
        x + cos(i * turn) * G.radius,
        y + sin(i * turn) * G.radius,
        x + cos((i + 1) * turn) * G.radius,
        y + sin((i + 1) * turn) * G.radius,
      );
    }
    for (let i = 0; i < RULES.startTroops; i++) {
      const a = (i * Math.PI * 2) / RULES.startTroops;
      Sim.addTroop(s, o, x + cos(a) * 58, y + sin(a) * 58);
    }
  });
  Sim.addStruct(s, 'barracks', -1, ...post);
  Sim.addStruct(s, 'barracks', -1, ...on(860, 300));
  Sim.addStruct(s, 'castle', -1, ...on(700, 500));
  s.nextDrop = 1e9;
  Object.assign(s.players[FOE], { ai: false, mind: 'novice', sharp: 0.7, pace: 0.7 }); // asleep until the basics are done
  s.coach = {
    i: again ? BASICS.length : 0,
    post,
    spot,
    well: false,
    told: {},
    now: null,
    from: 0,
    rest: 0,
  };
  return s as CoachedWar; // it has its `coach` since just now
}

const near = ([x, y]: Point, r: number): Point[] => [
  [x - r, y - r],
  [x + r, y + r],
];
/** Whatever stands somewhere. */
type Place = { x: number; y: number };
const at = (b: Place): Point => [b.x, b.y];
// Theirs stands until the war is over and yours until you lose, so only `next` and `step` have to look whether it is there.
const home = (s: State, o: PlayerId) => s.structs.find((b) => b.k === 'base' && b.o === o) as Struct;
const mine = (s: State) => s.troops.filter((t) => t.o === ME);
const foes = (s: State) => s.troops.filter((t) => t.o === FOE);
const heading = (s: State, [x, y]: Point, r: number, n = 1) =>
  mine(s).filter((t) => hyp(t.tx - x, t.ty - y) < r).length >= n;
// It can change hands, but it always stands
const post = (s: CoachedWar) =>
  s.structs.find((b) => b.k === 'barracks' && b.x === s.coach.post[0] && b.y === s.coach.post[1])!;
const dist = (a: Place, b: Place) => hyp(a.x - b.x, a.y - b.y);
const closest = <T extends Place>(list: T[], to: Place) =>
  list.reduce<T | null>((m, b) => (!m || dist(b, to) < dist(m, to) ? b : m), null);
const pick = (e: LearnerView) => (e.sel ? 'Tap' : 'Select all your troops, then tap');
const name = (b: Struct) => (b.k === 'base' ? 'base' : b.k);

// What they are made of is in coach/types.ts: `Basic`, and `CoachView` for `e`.
const BASICS: Basic[] = [
  {
    id: 'gather',
    say: (e) =>
      `These dots are your troops. Hold ${e.touch ? 'a finger' : 'the mouse button'} down on the star until the circle covers them all, then let go.`,
    hand: 'hold',
    view: (s) => [...near(at(home(s, ME)), 130), ...near(s.coach.post, 50)],
    mark: (e) => [{ at: at(home(e.s, ME)), r: 92, tag: 'Hold here' }],
    done: (e) => (e.sel > 0 && !e.busy) || heading(e.s, e.s.coach.post, 95),
  },
  {
    id: 'send',
    say: (e) =>
      e.sel
        ? `Got them! Now ${e.touch ? 'tap' : 'click'} the grey barracks to take it.`
        : 'Pick up your troops again, or press Select all. Then tap the grey barracks.',
    all: true,
    mark: (e) => [{ at: e.s.coach.post, r: 44, tag: 'Barracks' }],
    done: (e) => post(e.s).o === ME || heading(e.s, e.s.coach.post, RULES.barracks.attackRadius + 20),
  },
  {
    id: 'hold',
    say: (e) =>
      post(e.s).capBy === ME
        ? 'You are taking it. Stay close until the dial is full.'
        : heading(e.s, e.s.coach.post, 95)
          ? 'On their way! They walk there by themselves.'
          : 'Send your troops back to the grey barracks.',
    mark: (e) =>
      post(e.s).capBy === ME || heading(e.s, e.s.coach.post, 95) ? [] : [{ at: e.s.coach.post, r: 44 }],
    done: (e) => post(e.s).o === ME,
    well: (e) =>
      `It is yours! A barracks trains new troops for you. Take your time: ${e.foe} is asleep until you have tried everything.`,
  },
  {
    id: 'build',
    say: () => 'Now build a barracks of your own. Drag it from below into the ring.',
    tray: 'barracks',
    view: (s) => [...near(at(home(s, ME)), 130), ...near(s.coach.spot, 60)],
    mark: (e) => [{ at: e.s.coach.spot, r: 34, tag: 'Here' }],
    done: (e) => e.s.players[ME].inv.barracks < 1,
    well: () =>
      'Well built! New troops will come out of it from time to time. The more barracks you have, the faster your army grows.',
  },
  {
    id: 'look',
    say: (e) =>
      `Last one: look around. Drag the map to move it, and ${e.touch ? 'pinch' : 'scroll'} to zoom.`,
    hand: 'pan',
    mark: (e) => [{ at: at(home(e.s, FOE)), r: 56, tag: `${e.foe}'s base` }],
    done: (e) => (e.looked && !e.busy && e.wait > 6) || e.wait > 25,
    well: (e) =>
      `This is ${e.foe}'s base. Take it and you win! But build up an army first. You will be told when it is big enough.`,
    show: (s) => near(at(home(s, FOE)), 170),
  },
];

// A band of rivals on its way to something of yours, and still some way off
const target = (s: State, t: Troop) => s.structs.find((b) => b.o === ME && hyp(t.tx - b.x, t.ty - b.y) < 110);
const raiders = (s: State) =>
  foes(s).filter((t) => {
    const b = t.moving && target(s, t);
    return b && dist(t, b) > 190;
  });
// Where a wall would stop them: a straight line across their way, in front of what they are after
function across(s: State): [Point, Point] | null {
  const band = raiders(s);
  const b = target(s, band[0])!; // which made it one of the band
  const n = band.length;
  const dx = band.reduce((q, t) => q + t.x, 0) / n - b.x;
  const dy = band.reduce((q, t) => q + t.y, 0) / n - b.y;
  const d = hyp(dx, dy);
  const u = dx / d;
  const v = dy / d;
  const L = RULES.wall.length;
  for (let r = b.k === 'base' ? RULES.gate.radius + 40 : 90; r < d - 60; r += 15) {
    const x = b.x + u * r;
    const y = b.y + v * r;
    const p = (k: number): Point => [x - v * k * L, y + u * k * L]; // k: pieces from the middle
    if (
      [-1.5, -0.5, 0.5].every(
        (k) => !Sim.wallBlockedAt(s, ME, { x1: p(k)[0], y1: p(k)[1], x2: p(k + 1)[0], y2: p(k + 1)[1] }),
      )
    ) {
      return [p(-1.5), p(1.5)];
    }
  }
  return null;
}
// Open ground for a building, near what you have. A castle goes on the side the rival comes from.
function ground(s: State, k: 'barracks' | 'castle') {
  const foe = home(s, FOE);
  const own = s.structs.filter((b) => b.o === ME);
  const b = k === 'castle' ? closest(own, foe)! : home(s, ME);
  let best: Point | null = null;
  let score = 1e9;
  for (let r = 50; r < 260; r += 15) {
    for (let i = 0; i < 16; i++) {
      const x = b.x + cos((i * Math.PI) / 8) * r;
      const y = b.y + sin((i * Math.PI) / 8) * r;
      if (Sim.blockedAt(s, ME, k, x, y)) continue;
      const q = r + hyp(x - foe.x, y - foe.y) * (k === 'castle' ? 0.5 : -0.3);
      if (q < score) {
        score = q;
        best = [x, y];
      }
    }
  }
  return best;
}
const attacked = (s: State) => s.structs.find((b) => b.o === ME && b.capBy === FOE);
const falling = (s: State) => s.structs.find((b) => b.k === 'base' && b.o === FOE && b.capBy === ME);
const crate = (s: State) => s.drops.find((d) => d.k !== 'siege');
const grey = (s: State) =>
  closest(
    s.structs.filter((b) => b.o < 0 && b.capBy < 0),
    home(s, ME),
  );
const idle = (s: State) => mine(s).filter((t) => !t.moving).length;
const siege = (s: State) => s.drops.find((d) => d.k === 'siege');
const sieging = (s: State, o: PlayerId) => s.players[o].siege! > s.t;
// Can everyone you have take their base? A few more than they have is not enough: you arrive in a long line, at a gate, their barracks go on training, and a castle or a
// last stand gives them an extra die. Measured by first-war.test.ts, which sends everybody once when told to. The endgame makes it easier, and siege power easier still.
function strong(s: State) {
  const b = home(s, FOE);
  const held =
    s.players[FOE].stand ||
    s.structs.some((c) => c.k === 'castle' && c.o === FOE && dist(c, b) < RULES.castle.aura);
  const [times, more] = sieging(s, ME) ? [1.2, 6] : s.final !== null ? [2, 10] : [2.2, 22];
  return mine(s).length >= foes(s).length * times * (held ? 1.4 : 1) + more;
}
// A building of theirs, away from their base, with few people about
const weak = (s: State) => {
  const b = home(s, FOE);
  const free = idle(s);
  return closest(
    s.structs.filter(
      (q) =>
        q.k !== 'base' &&
        q.o === FOE &&
        q.capBy < 0 &&
        dist(q, b) > 230 &&
        foes(s).filter((t) => hyp(t.x - q.x, t.y - q.y) < 200).length * 2 + 8 <= free,
    ),
    home(s, ME),
  );
};
const summit = (s: State) =>
  closest(
    s.hills.map((h) => ({ x: h[0], y: h[1] })),
    home(s, ME),
  );
const has = (k: Piece) => (s: State) => s.players[ME].inv[k] > 0;
const used = (k: Piece) => (e: CueView<unknown>) => e.s.players[ME].inv[k] < e.s.coach.n[k];

// In order of importance. What they are made of is in coach/types.ts: `Cue`, and `CueView` for `e`.
const CUES: Cue[] = [
  {
    id: 'home',
    now: true,
    again: true,
    all: true,
    pace: 0.6,
    when: (s) => attacked(s),
    find: (s) => at(attacked(s)!),
    mark: (e) => [{ at: e.s.coach.at, r: 56 }],
    done: (e) => !attacked(e.s),
    say: (e) => {
      const b = attacked(e.s);
      return `${e.foe} is taking your ${b ? name(b) : 'building'}! ${pick(e)} it to throw them out.`;
    },
  },
  {
    id: 'win',
    now: true,
    again: true,
    most: 30,
    when: (s) => falling(s),
    done: (e) => !falling(e.s),
    say: (e) => `You are taking ${e.foe}'s base! Keep them there until the dial is full, and the war is won.`,
  },
  {
    id: 'raid',
    now: true,
    look: true,
    pace: 0.45,
    most: 16,
    tray: 'wall',
    when: (s) => s.players[ME].inv.wall > 2 && raiders(s).length > 2 && across(s),
    find: (s) => across(s)!,
    mark: (e) => [{ line: e.s.coach.at }],
    done: (e) => (used('wall')(e) && !e.busy) || !raiders(e.s).length,
    say: (e) =>
      `${e.foe} is coming! ${e.touch ? 'Tap' : 'Click'} the wall button and draw a wall across their way. Your own troops walk through it.`,
  },
  {
    id: 'dice',
    note: 'dice',
    still: true,
    most: 5,
    when: (s) => s.players[ME].kills + s.players[ME].lost > 0,
    done: () => false,
    say: () =>
      'Troops fight by themselves. Each rolls a die and the higher number lives, so bring more than they have.',
  },
  {
    id: 'strike',
    again: true,
    tray: 'strike',
    most: 25,
    when: has('strike'),
    done: used('strike'),
    say: (e) => `You have an airstrike! Drag it onto a crowd of ${e.foe}'s troops, and keep your own away.`,
  },
  {
    id: 'siege',
    note: 'siege',
    again: true,
    all: true,
    most: 45,
    when: siege,
    find: (s) => at(siege(s)!),
    mark: (e) => (heading(e.s, e.s.coach.at, 80) ? [] : [{ at: e.s.coach.at, r: RULES.final.r }]),
    done: (e) => !siege(e.s),
    say: (e) =>
      heading(e.s, e.s.coach.at, 80)
        ? `Hold the ring until it opens, and keep ${e.foe} out. For a day, walls will fall much faster to you.`
        : `A siege crate: ${RULES.final.troops} troops, and the power to break walls! ${pick(e)} its ring.`,
  },
  {
    id: 'crate',
    note: 'crate',
    all: true,
    most: 40,
    when: (s) => crate(s),
    find: (s) => at(crate(s)!),
    mark: (e) => (heading(e.s, e.s.coach.at, 80) ? [] : [{ at: e.s.coach.at, r: RULES.supply.r }]),
    done: (e) => !e.s.drops.some((d) => d.x === e.s.coach.at[0] && d.y === e.s.coach.at[1]),
    say: (e) =>
      heading(e.s, e.s.coach.at, 80)
        ? 'Stay in the ring until it opens, and keep rivals out. It may hold troops, speed or an airstrike.'
        : `A supply crate is falling! ${pick(e)} its ring before ${e.foe} gets there.`,
  },
  {
    id: 'castle',
    again: true,
    tray: 'castle',
    most: 25,
    when: (s) => has('castle')(s) && ground(s, 'castle'),
    find: (s) => ground(s, 'castle')!,
    mark: (e) => [{ at: e.s.coach.at, r: 34 }],
    done: used('castle'),
    say: () => 'Your troops roll an extra die near a castle. Drag it to where you expect a fight.',
  },
  {
    id: 'more',
    again: true,
    tray: 'barracks',
    most: 25,
    when: (s) => has('barracks')(s) && ground(s, 'barracks'),
    find: (s) => ground(s, 'barracks')!,
    mark: (e) => [{ at: e.s.coach.at, r: 34 }],
    done: used('barracks'),
    say: () =>
      `Build your barracks! Each one trains troops and makes room for ${RULES.barracks.houses} more.`,
  },
  {
    id: 'gate',
    note: 'walls',
    still: true,
    most: 9,
    when: (s) => s.troops.some((t) => t.o === ME && t.wall),
    done: () => false,
    say: (e) =>
      `${e.foe}'s walls stop you, so your troops break them. The more you send, the faster it goes.`,
  },
  {
    id: 'charge',
    still: true,
    most: 8,
    when: (s) => mine(s).filter((t) => t.moving && Sim.charging(s, t)).length > 4,
    done: () => false,
    say: () =>
      'See the tails? Troops with a long run-up roll an extra die. So does anyone who hits from behind.',
  },
  {
    id: 'attack',
    again: true,
    all: true,
    most: 30,
    when: (s) => s.day > 0 && strong(s) && !heading(s, at(home(s, FOE)), 190, 5),
    find: (s) => at(home(s, FOE)),
    mark: (e) => [{ at: e.s.coach.at, r: 56 }],
    done: (e) => heading(e.s, e.s.coach.at, 190, 5),
    say: (e) =>
      sieging(e.s, ME)
        ? `Siege power! Walls fall fast for a day. ${pick(e)} ${e.foe}'s base.`
        : `You can take ${e.foe}'s base now. Go for the win! ${pick(e)} it.`,
  },
  {
    id: 'grey',
    all: true,
    when: (s) => idle(s) > 9 && grey(s) && !heading(s, at(grey(s)!), 95),
    find: (s) => at(grey(s)!),
    mark: (e) => [{ at: e.s.coach.at, r: 44 }],
    done: (e) =>
      heading(e.s, e.s.coach.at, 95) ||
      !e.s.structs.some((b) => b.o < 0 && b.x === e.s.coach.at[0] && b.y === e.s.coach.at[1]),
    say: (e) => `Nobody owns this one yet. ${pick(e)} it before ${e.foe} does.`,
  },
  {
    id: 'rob',
    again: true,
    all: true,
    when: (s) => s.day > 0 && weak(s),
    find: (s) => at(weak(s)!),
    mark: (e) => [{ at: e.s.coach.at, r: 44 }],
    done: (e) =>
      heading(e.s, e.s.coach.at, 95, 5) ||
      !e.s.structs.some((b) => b.o === FOE && b.x === e.s.coach.at[0] && b.y === e.s.coach.at[1]),
    say: (e) => `${e.foe}'s base is still too strong. ${pick(e)} this building, which has few guards.`,
  },
  {
    id: 'hill',
    note: 'hill',
    all: true,
    when: (s) => s.day > 0 && idle(s) > 9 && summit(s) && !heading(s, at(summit(s)!), 90),
    find: (s) => at(summit(s)!),
    mark: (e) => [{ at: e.s.coach.at, r: 34 }],
    done: (e) => heading(e.s, e.s.coach.at, 90, 5),
    say: (e) =>
      `Whoever stands higher rolls an extra die, and climbing is slow. ${pick(e)} the top before ${e.foe} does.`,
  },
] satisfies (PlaceCue | LineCue)[];

/** Whether the learner is still at the basics. No in any war without a coach. */
const learning = (s: State): boolean => !!s.coach && s.coach.i < BASICS.length;
const rest = (s: CoachedWar) => {
  s.coach.rest = s.t + REST;
};
const on = (s: CoachedWar) => {
  const q = s.coach;
  q.i++;
  q.well = false;
  if (!learning(s)) rest(s);
}; // on to the next of the basics, or to the war
const praise = (b: Basic): Card => ({
  id: b.id + 'Well',
  next: true,
  say: b.well!, // `next` has seen that there is one
  view: b.show,
  mark: b.show && b.mark,
});
/** What to say now, if anything. Called every frame, and moves on when you have done it. */
function next(s: CoachedWar, e: CoachView): Card | null {
  const q = s.coach;
  if (learning(s)) {
    if (!q.well && !e.unread && BASICS[q.i].done(e)) {
      if (BASICS[q.i].well) q.well = true;
      else on(s);
    }
    const b = BASICS[q.i];
    return q.well ? praise(b) : b || null;
  }
  if (!home(s, ME) || !home(s, FOE)) return null;
  const cue = CUES.find((c) => c.id === q.now);
  const end = () => {
    q.told[q.now!] = s.t; // called only with a cue up
    q.now = null;
    rest(s);
  };
  const fresh = (c: Cue) => q.told[c.id] === undefined || (c.again && s.t > q.told[c.id] + AGAIN);
  if (cue && !e.unread && (cue.done(e) || s.t - q.from > (cue.most || 20))) {
    end();
    return null;
  }
  const c = !cue?.now && CUES.find((c) => (c.now || (!cue && s.t >= q.rest)) && fresh(c) && c.when(s));
  if (c) {
    q.now = c.id;
    q.from = s.t;
    q.n = { ...s.players[ME].inv };
    q.at = c.find ? c.find(s) : null;
    return c;
  } // one that is cut short may come back
  return cue || null;
}
/** The button on the card: read that, enough of the basics, or away with this prompt. */
function skip(s: CoachedWar): void {
  const q = s.coach;
  if (learning(s)) {
    if (!q.well) q.i = BASICS.length - 1;
    on(s);
  } else if (q.now) {
    q.told[q.now] = s.t;
    q.now = null;
    rest(s);
  }
}
/** The screen fills up as things are needed. */
function screen(s: CoachedWar): Screen {
  const q = s.coach;
  const i = learning(s) ? q.i : BASICS.length;
  const more = i === BASICS.length && (s.day > 0 || q.now === 'raid' || q.told.raid !== undefined);
  return { all: i > 0, barracks: i > 2, powers: i > 3, date: i > 4, castle: more, wall: more };
}
/** How fast the war goes now: times. */
const pace = (s: CoachedWar): number =>
  learning(s) ? 1 : Math.min(CALM[s.day] || 1, CUES.find((c) => c.id === s.coach.now)?.pace || 1);

/** The rival's part, after Sim.step. They sleep while you learn, and the clock stops well before the first morning. Then they wake up, and come for a visit. */
function step(s: State): void {
  const q = s.coach;
  if (!q || s.over !== null) return;
  if (learning(s)) {
    s.t = Math.min(s.t, DAY * 0.55);
    return;
  }
  if (!q.free) {
    q.free = s.t || 0.01;
    s.players[FOE].ai = true;
    s.nextDrop = s.t + QUIET;
  }
  if (s.day === 1 && s.players[ME].offer && !q.card) {
    q.card = true;
    s.players[ME].offer = ['barracks', 'castle'];
  }
  if (s.day >= FIRST && s.day > (q.visit || 0) && s.t > Math.max((s.day + VISIT) * DAY, q.free + 20)) {
    const b: Struct | undefined = home(s, FOE);
    const to =
      b &&
      closest(
        s.structs.filter((x) => x.o === ME),
        b,
      );
    if (!to) return;
    if (mine(s).some((t) => dist(t, b) < 260)) {
      q.visit = s.day;
      return;
    } // you are at their door
    const idle = foes(s)
      .filter((t) => !t.moving)
      .sort((a, c) => dist(a, to) - dist(c, to) || a.id - c.id);
    const n = Math.min(BAND + MORE * (s.day - FIRST), idle.length - 6); // somebody stays at home
    if (n >= BAND) {
      q.visit = s.day;
      Sim.order(
        s,
        FOE,
        idle.slice(0, n).map((t) => t.id),
        to.x,
        to.y,
      );
    }
  }
}
/**
 * What to say when something else happened than the learner meant. Nothing means carry on as before. The practice map uses it too, so `st` is a
 * card of either. `why`: what keeps a piece from standing there, for a `spot`.
 */
function slip(
  k: SlipKind,
  e: Pick<LearnerView, 'sel' | 'touch'>,
  st: Pick<Card, 'id' | 'tray' | 'all'>,
  why?: string,
): string {
  if (k === 'spot') {
    return `${why}. ${st.tray === 'barracks' || st.tray === 'castle' ? 'Try the dotted ring.' : 'Try another place.'}`;
  }
  if (k === 'off') return 'That is off the map. Tap somewhere on it.';
  if (e.sel || !(st.all || st.id === 'gather')) return '';
  if (k === 'free') return 'You let your troops go. Pick them up again, then click where they should go.';
  if (k === 'tap') {
    return `Nearly! ${e.touch ? 'Keep your finger down' : 'Keep the button down'} beside your troops. A circle grows and picks up everyone inside it.`;
  }
  if (k === 'drag' && st.id === 'gather') {
    return 'Dragging moves the map. To pick up troops, hold still beside them until the circle covers them.';
  }
  return '';
}
export { build, step, next, skip, slip, screen, pace, learning, BASICS, CUES };
