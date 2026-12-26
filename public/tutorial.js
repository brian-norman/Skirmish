'use strict';
// A small practice map and seventeen things to do on it, in two parts: the basics, then tactics. Each step finishes when you have done it.
(root => {
const ME = 0, RED = 1, { RULES } = Sim, hyp = Math.hypot;
let P; // where things are on this map
function build(portrait, colors) {
  const s = JSON.parse(JSON.stringify(Sim.create({ players: 2, seed: 7, colors })));
  P = portrait ? { w: 800, h: 1240, me: [400, 940], post: [400, 600], foe: [400, 250], spot: [165, 760], line: [[320, 768], [480, 768]],
                   keep: [575, 765], raid: [620, 330], camp: [150, 590], crate: [665, 610], gate: [400, 382], river: [[-40, 452], [400, 452], [1400, 452]],
                   wood: [655, 905], bait: [735, 700], lure: [735, 1100], hill: [130, 965], bridge: [655, 452, 0, 1], over: [655, 345] }
               : { w: 1320, h: 820, me: [270, 420], post: [645, 420], foe: [1040, 420], spot: [380, 180], line: [[455, 340], [455, 500]],
                   keep: [560, 580], raid: [905, 235], camp: [640, 165], crate: [700, 645], gate: [908, 420], river: [[832, -40], [832, 410], [832, 1500]],
                   wood: [470, 715], bait: [690, 765], lure: [250, 765], hill: [150, 145], bridge: [832, 640, 1, 0], over: [945, 640] };
  s.w = P.w; s.h = P.h; s.river = P.river; s.bridges = [P.bridge]; // ground is one forest, one hill and one bridge
  s.woods = [[0, -8, 50], [42, 14, 34], [-42, 14, 34]].map(([x, y, r]) => [P.wood[0] + x, P.wood[1] + y, r]); s.hills = [[...P.hill, 78]];
  s.nextDrop = 1e9; s.scripted = true; // the only crate is the one in the lesson
  s.players[RED].ai = false;
  for (const o of [ME, RED]) {
    const b = s.structs.find(b => b.k === 'base' && b.o === o), [x, y] = o === ME ? P.me : P.foe, dx = x - b.x, dy = y - b.y;
    b.x = x; b.y = y;
    for (const w of s.walls) if (w.o === o) { w.x1 += dx; w.x2 += dx; w.y1 += dy; w.y2 += dy; }
    for (const t of s.troops) if (t.o === o) { t.x += dx; t.y += dy; t.px = t.tx = t.x; t.py = t.ty = t.y; }
    if (o === RED) b.spawn = -1e6; // Red sits still and trains nobody
  }
  const post = s.structs.find(b => b.k === 'barracks'); [post.x, post.y] = P.post;
  s.structs = s.structs.filter(b => b.k === 'base' || b === post);
  let keep = 4; s.troops = s.troops.filter(t => t.o === ME || keep-- > 0);
  return s;
}
const post = s => s.structs.find(b => b.x === P.post[0] && b.y === P.post[1]);
const camp = s => s.structs.find(b => b.x === P.camp[0] && b.y === P.camp[1] - 34);
const red = s => s.structs.find(b => b.x === P.foe[0] && b.y === P.foe[1]);
const near = ([x, y], r) => [[x - r, y - r], [x + r, y + r]];
const heading = (s, [x, y], r) => s.troops.some(t => t.o === ME && hyp(t.tx - x, t.ty - y) < r);
// Put troops on the map: a rival squad, or enough of our own that nobody gets stuck.
function squad(s, o, n, [x, y], face) {
  const proto = s.troops.find(t => t.o === ME), out = [];
  for (let i = 0; i < n; i++) { const X = x + Math.cos(i * 2.4) * Math.sqrt(i * 58), Y = y + Math.sin(i * 2.4) * Math.sqrt(i * 58);
    const t = { ...proto, id: s.next++, o, x: X, y: Y, px: X, py: Y, tx: X, ty: Y, a: face ?? proto.a, moving: false, wp: null, wall: 0, wait: 0, run: 0 }; s.troops.push(t); out.push(t.id); }
  return out;
}
const muster = (s, n, at = P.post) => { const have = s.troops.filter(t => t.o === ME && hyp(t.x - at[0], t.y - at[1]) < 240).length; if (have < n) squad(s, ME, n - have, [at[0], at[1] + 45]); };
const mine = (s, [x, y], r) => s.troops.filter(t => t.o === ME && hyp(t.x - x, t.y - y) < r).length;
const crate = s => { const d = { id: s.next++, k: 'strike', x: P.crate[0], y: P.crate[1], at: s.t + RULES.supply.fall, capBy: -1, cap: 0 }; s.drops = [d]; s.ev.push({ k: 'drop', x: d.x, y: d.y, kind: d.k }); };
const pick = 'Select all your troops, then tap';
const strays = s => s.troops.filter(t => t.o === RED && hyp(t.tx - P.foe[0], t.ty - P.foe[1]) > 150);
const reds = s => strays(s).length;
const clear = s => { const gone = new Set(strays(s)); s.troops = s.troops.filter(t => !gone.has(t)); };

// e: {s, sel, busy, looked, touch, foe, wait}. enter(s) sets the scene, tick(s) keeps it going, and
// skip(s) leaves the map as if the step had been done, so that any step can be passed over.
const STEPS = [
  { id: 'gather', say: e => (e.touch ? 'Welcome! The small dots are your troops. Hold a finger down beside your base until the circle covers them, then let go.' : 'Welcome! The small dots are your troops. Hold the mouse button down beside your base until the circle covers them, then let go.') + (e.wait > 12 ? ' Or press Select all.' : ''),
    view: () => near(P.me, 150), mark: () => [{ at: P.me, r: 92 }], done: e => e.sel > 0 && !e.busy },
  { id: 'send', say: e => e.sel ? `Got them! Now ${e.touch ? 'tap' : 'click'} the grey triangle to send them there. It is a barracks nobody owns yet.` : 'Pick up your troops again, or press Select all. Then tap the grey triangle.',
    view: () => [...near(P.me, 120), ...near(P.post, 60)], mark: () => [{ at: P.post, r: 44 }], done: e => post(e.s).o === ME || heading(e.s, P.post, RULES.barracks.attackRadius + 20) },
  { id: 'hold', say: e => post(e.s).capBy === ME ? 'You are capturing it. Stay close until the dial is full.' : heading(e.s, P.post, 95) ? 'On their way. Your own troops walk straight through your walls.' : 'Send your troops back to the grey barracks.',
    mark: e => post(e.s).capBy === ME ? [] : [{ at: P.post, r: 44 }], done: e => post(e.s).o === ME, skip: s => { const b = post(s); b.o = ME; b.capBy = -1; b.cap = 0; } },
  { id: 'build', say: () => 'It is yours! A barracks trains new troops for you. Build another: drag the triangle from below into the dotted ring.', tray: 'barracks',
    view: () => [...near(P.me, 130), ...near(P.spot, 50)], mark: () => [{ at: P.spot, r: 34 }], done: e => e.s.players[ME].inv.barracks < 1, skip: s => { Sim.place(s, ME, 'barracks', ...P.spot); s.players[ME].inv.barracks = 0; } },
  { id: 'look', say: e => `Now look around. Drag the map to move, and ${e.touch ? 'pinch' : 'scroll'} to zoom.`, done: e => e.looked },
  { id: 'wall', say: e => `Walls stop rivals, but not you. ${e.touch ? 'Tap' : 'Click'} the wall button, then draw along the dotted line.`, tray: 'wall',
    view: () => [...near(P.me, 130), ...P.line], mark: () => [{ line: P.line }], done: e => e.s.players[ME].inv.wall <= 4 && !e.busy },
  { id: 'day', say: () => 'Watch the clock: one lap is a day. Each morning everyone gets walls and picks one more thing to build.', clock: true, done: e => e.s.day > 0 && !e.s.players[ME].offer,
    skip: s => { if (s.day < 1) { s.day = 1; s.t = RULES.daySeconds + 0.01; s.players[ME].inv.wall += RULES.dailyWalls; } s.players[ME].offer = null; } },
  { id: 'castle', say: () => 'This is a castle. Troops inside its circle win more of their fights. Drag it into the dotted ring.', tray: 'castle',
    enter: s => { s.players[ME].inv.castle = Math.max(1, s.players[ME].inv.castle); }, view: () => [...near(P.post, 90), ...near(P.keep, 90)], mark: () => [{ at: P.keep, r: 34 }], done: e => e.s.structs.some(b => b.k === 'castle' && b.o === ME),
    skip: s => { s.players[ME].inv.castle = 1; Sim.place(s, ME, 'castle', ...P.keep); s.players[ME].inv.castle = 0; } },
  { id: 'raid', say: e => e.wait < 7 ? `${e.foe} is raiding! Your troops defend by themselves. Each clash is a roll of the dice, and the higher number lives.` : 'Near your castle, your troops roll an extra die and keep the best one.',
    enter: s => { muster(s, 10); Sim.order(s, RED, squad(s, RED, 5, P.raid), ...P.post); }, view: () => [...near(P.post, 110), ...near(P.raid, 30)], done: e => !reds(e.s), skip: clear },
  // ---- the basics end here ----
  { id: 'charge', part: 1, say: e => reds(e.s) && e.s.troops.some(t => t.o === ME && t.moving) ? 'See the tails? That is a charge. Hitting someone from behind earns an extra die too.' : `Troops that run a good way before they hit roll an extra die. ${e.sel ? 'Tap' : pick} this camp to charge it.`,
    all: true, enter: s => { muster(s, 12); squad(s, RED, 6, P.camp, -Math.PI / 2); s.structs.push({ id: s.next++, k: 'barracks', o: RED, x: P.camp[0], y: P.camp[1] - 34, spawn: -1e6, capBy: -1, cap: 0 }); s.crown = RED; }, view: () => [...near(P.post, 90), ...near(P.camp, 70)], mark: e => e.s.troops.some(t => t.o === ME && t.moving) ? [] : [{ at: P.camp, r: 40 }], done: e => !reds(e.s), skip: clear },
  { id: 'crown', say: e => camp(e.s).capBy === ME ? 'Stay close until the dial is full. Fresh troops will join you on the spot.' : `The crown marks the strongest player, and robbing them pays. ${e.sel ? 'Tap' : pick} this barracks to take it.`,
    all: true, view: () => [...near(P.post, 80), ...near(P.camp, 100)], mark: e => camp(e.s).capBy === ME ? [] : [{ at: [camp(e.s).x, camp(e.s).y], r: 44 }], done: e => camp(e.s).o === ME, skip: s => { const b = camp(s); b.o = ME; b.capBy = -1; b.cap = 0; } },
  { id: 'crate', say: e => e.s.drops[0]?.capBy === ME ? 'Opening. Crates bring troops, an airstrike, a burst of speed, or rivals who switch sides.' : heading(e.s, P.crate, 60) ? 'Stay in the ring when it lands. In a real war, rivals will want it too.' : `A supply crate is falling! ${e.sel ? 'Tap' : pick} the ring.`,
    all: true, enter: s => { s.crown = -1; muster(s, 10); s.players[ME].inv.strike = 0; crate(s); }, tick: s => { if (!s.drops.length && !s.players[ME].inv.strike) crate(s); },
    view: () => [...near(P.post, 80), ...near(P.crate, 80)], mark: e => e.s.drops[0]?.capBy === ME || heading(e.s, P.crate, 60) ? [] : [{ at: P.crate, r: 66 }], done: e => e.s.players[ME].inv.strike > 0, skip: s => { s.drops = []; s.players[ME].inv.strike = 1; } },
  { id: 'strike', say: e => e.s.bombs.length ? 'Incoming! Everyone sees where it will land, and has a moment to run.' : `You got an airstrike! Drag it onto ${e.foe}'s wall. It breaks walls and hits half of the troops there, even yours.`, tray: 'strike',
    view: () => [...near(P.gate, 100), ...near(P.foe, 140)], mark: e => e.s.bombs.length ? [] : [{ at: P.gate, r: RULES.strike.r }], done: e => e.s.players[ME].inv.strike < 1 && !e.s.bombs.length, skip: s => { s.players[ME].inv.strike = 0; s.bombs = []; } },
  { id: 'wood', say: e => e.s.lured ? 'Here they come, and they cannot see you! The first blow from the trees rolls an extra die.' : heading(e.s, P.wood, 90) ? 'Forests hide troops until a rival is close. Nobody can charge in there.' : `Set an ambush. ${e.sel ? 'Tap' : pick} the forest.`,
    all: true, enter: s => { muster(s, 12); s.lured = false; }, tick: s => { if (!s.lured && mine(s, P.wood, 80) >= 8) { s.lured = true; Sim.order(s, RED, squad(s, RED, 5, P.bait), ...P.lure); } },
    view: () => [...near(P.wood, 110), P.bait, P.post], mark: e => heading(e.s, P.wood, 90) ? [] : [{ at: P.wood, r: 60 }], done: e => e.s.lured && !reds(e.s), skip: clear },
  { id: 'hill', say: e => heading(e.s, P.hill, 80) ? 'Wait for them to climb up.' : `Whoever stands higher rolls an extra die. ${e.sel ? 'Tap' : pick} the hill to hold the top.`,
    all: true, enter: s => muster(s, 12), view: () => [...near(P.hill, 110), ...near(P.me, 100)], mark: e => heading(e.s, P.hill, 80) ? [] : [{ at: P.hill, r: 78 }], done: e => mine(e.s, P.hill, 78) >= 5 },
  { id: 'bridge', say: e => heading(e.s, P.over, 70) ? 'They find the bridge by themselves when it is quicker.' : `Rivers make troops slow and stop a charge. Bridges do not. ${e.sel ? 'Tap' : pick} across the river.`,
    all: true, enter: s => muster(s, 16), view: () => [...near(P.post, 80), ...near(P.over, 70)], mark: e => heading(e.s, P.over, 70) ? [] : [{ at: P.over, r: 50 }], done: e => mine(e.s, P.over, 90) >= 5 },
  { id: 'take', say: e => red(e.s).capBy === ME ? 'Stay until the dial is full. Whoever loses their last base is out.' : heading(e.s, P.foe, 150) ? `${e.foe} makes a last stand: cornered at their last base, their troops roll an extra die.` : `Now win the war! ${e.sel ? 'Tap' : pick} ${e.foe}'s base.`,
    all: true, enter: s => { s.players[RED].stand = true; }, view: () => [...near(P.post, 60), ...near(P.foe, 150)], mark: e => red(e.s).capBy === ME ? [] : [{ at: P.foe, r: 56 }], done: () => false }, // ends when the base falls
];
const BASICS = STEPS.findIndex(q => q.part);

// Keeps the lesson from coming to a dead end, whatever the learner does.
function care(s, i) {
  if (STEPS[i].id !== 'take') { const b = red(s); b.capBy = -1; b.cap = 0; } // taking the base would end the lesson early
  for (const b of s.structs) if (b.o === ME && b.capBy === RED) { b.capBy = -1; b.cap = 0; }
  if (i > 2 && s.troops.filter(t => t.o === ME).length < 6) muster(s, 10);
  if (STEPS[i].id === 'charge') return; // that camp is meant to sit still
  const idle = strays(s).filter(t => !t.moving && hyp(t.x - t.tx, t.y - t.ty) < 30);
  if (idle.length && !(s.t < s.hunt)) { // a raider with nothing to do comes looking for you
    s.hunt = s.t + 4; const r = idle[0]; let n = null, d = 1e9; for (const t of s.troops) if (t.o === ME && hyp(t.x - r.x, t.y - r.y) < d) { d = hyp(t.x - r.x, t.y - r.y); n = t; }
    if (n) Sim.order(s, RED, idle.map(t => t.id), n.x, n.y);
  }
}
// What to say when something else happened than the learner meant. Nothing means carry on as before.
function slip(k, e, st, why) {
  if (k === 'spot') return `${why}. ${st.tray === 'barracks' || st.tray === 'castle' ? 'Try the dotted ring.' : 'Try another place.'}`;
  if (e.sel || !(st.all || st.id === 'gather' || st.id === 'send')) return '';
  if (k === 'free') return 'A right-click lets your troops go. Pick them up again, then left-click where they should go.';
  if (k === 'tap') return `Nearly! ${e.touch ? 'Keep your finger down' : 'Keep the button down'} beside your troops. A circle grows and picks up everyone inside it.`;
  if (k === 'drag' && st.id === 'gather') return 'Dragging moves the map. To pick up troops, hold still beside them until the circle covers them.';
  return '';
}
root.Lesson = { build, STEPS, BASICS, care, slip };
})(self);
globalThis.build?.('36095342'); // written by test/stamp.js
