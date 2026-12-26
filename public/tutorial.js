'use strict';
// A small practice map and seventeen things to do on it. Each step finishes when you have done it.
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
const reds = s => s.troops.filter(t => t.o === RED && hyp(t.tx - P.foe[0], t.ty - P.foe[1]) > 150).length;
const crate = s => { const d = { id: s.next++, k: 'strike', x: P.crate[0], y: P.crate[1], at: s.t + RULES.supply.fall, capBy: -1, cap: 0 }; s.drops = [d]; s.ev.push({ k: 'drop', x: d.x, y: d.y, kind: d.k }); };
const pick = 'Hold beside your troops, or press Select all. ';

// e: {s, sel, busy, looked, foe}. enter(s) sets the scene, tick(s) keeps it going.
const STEPS = [
  { id: 'gather', say: () => 'Press and hold beside your base. Let go when the circle covers your troops.',
    view: () => near(P.me, 150), mark: () => [{ at: P.me, r: 92 }], done: e => e.sel > 0 && !e.busy },
  { id: 'send', say: e => e.sel ? 'Tap the grey barracks to send them there.' : 'Hold beside your troops to select them again, then tap the grey barracks.',
    view: () => [...near(P.me, 120), ...near(P.post, 60)], mark: () => [{ at: P.post, r: 44 }], done: e => post(e.s).o === ME || heading(e.s, P.post, RULES.barracks.attackRadius + 20) },
  { id: 'hold', say: e => post(e.s).capBy === ME ? 'The dial is filling. Keep at least one troop alive here until it is full.' : heading(e.s, P.post, 95) ? 'Troops walk through your own gate. Let them get there.' : 'Send your troops back to the grey barracks.',
    mark: e => post(e.s).capBy === ME ? [] : [{ at: P.post, r: 44 }], done: e => post(e.s).o === ME },
  { id: 'build', say: () => `It is yours. It trains troops and houses ${RULES.barracks.houses} more. Drag a second barracks onto open ground.`, tray: 'barracks',
    view: () => [...near(P.me, 130), ...near(P.spot, 50)], mark: () => [{ at: P.spot, r: 34 }], done: e => e.s.players[ME].inv.barracks < 1 },
  { id: 'wall', say: () => 'Tap the wall button, then draw along the dotted line. Only your colour can walk through.', tray: 'wall',
    view: () => [...near(P.me, 130), ...P.line], mark: () => [{ line: P.line }], done: e => e.s.players[ME].inv.wall <= 4 && !e.busy },
  { id: 'day', say: () => 'One lap of the clock is a day. Every morning brings walls and a choice, the same for everyone.', clock: true, done: e => e.s.day > 0 && !e.s.players[ME].offer },
  { id: 'castle', say: () => 'Drag this castle here. Your troops inside its circle roll an extra die in every fight.', tray: 'castle',
    enter: s => { s.players[ME].inv.castle = Math.max(1, s.players[ME].inv.castle); }, view: () => [...near(P.post, 90), ...near(P.keep, 90)], mark: () => [{ at: P.keep, r: 34 }], done: e => e.s.structs.some(b => b.k === 'castle' && b.o === ME) },
  { id: 'raid', say: e => `${e.foe} is raiding! Idle troops nearby run to help by themselves. Each clash rolls dice, and the high roll lives.`,
    enter: s => { muster(s, 10); Sim.order(s, RED, squad(s, RED, 5, P.raid), ...P.post); }, view: () => [...near(P.post, 110), ...near(P.raid, 30)], done: e => !reds(e.s) },
  { id: 'charge', say: e => reds(e.s) && e.s.troops.some(t => t.o === ME && t.moving) ? 'Tails show a charge: a run-up earns an extra die. So does hitting someone from behind.' : `${e.sel ? '' : pick}${e.sel ? 'Tap' : 'Then tap'} this camp to charge it. A long run-up earns an extra die.`,
    all: true, enter: s => { muster(s, 12); squad(s, RED, 6, P.camp, -Math.PI / 2); s.structs.push({ id: s.next++, k: 'barracks', o: RED, x: P.camp[0], y: P.camp[1] - 34, spawn: -1e6, capBy: -1, cap: 0 }); s.crown = RED; }, view: () => [...near(P.post, 90), ...near(P.camp, 70)], mark: e => e.s.troops.some(t => t.o === ME && t.moving) ? [] : [{ at: P.camp, r: 40 }], done: e => !reds(e.s) },
  { id: 'crown', say: e => camp(e.s).capBy === ME ? 'Hold it. A building taken from the crown brings you fresh troops on the spot.' : `${e.foe} wears the crown: the strongest player. ${e.sel ? 'Tap' : pick + 'Then tap'} this barracks to take it.`,
    all: true, view: () => [...near(P.post, 80), ...near(P.camp, 100)], mark: e => camp(e.s).capBy === ME ? [] : [{ at: [camp(e.s).x, camp(e.s).y], r: 44 }], done: e => camp(e.s).o === ME },
  { id: 'crate', say: e => e.s.drops[0]?.capBy === ME ? 'Keep rivals out until the dial fills. Crates bring troops, an airstrike, a burst of speed, or rivals who switch sides.' : heading(e.s, P.crate, 60) ? 'Hold the ring when it lands. Rivals will want it too.' : `A supply drop! ${e.sel ? 'Tap' : pick + 'Then tap'} the ring.`,
    all: true, enter: s => { s.crown = -1; muster(s, 10); s.players[ME].inv.strike = 0; crate(s); }, tick: s => { if (!s.drops.length && !s.players[ME].inv.strike) crate(s); },
    view: () => [...near(P.post, 80), ...near(P.crate, 80)], mark: e => e.s.drops[0]?.capBy === ME || heading(e.s, P.crate, 60) ? [] : [{ at: P.crate, r: 66 }], done: e => e.s.players[ME].inv.strike > 0 },
  { id: 'strike', say: e => e.s.bombs.length ? 'Incoming. Everyone can see where it will land, and has a moment to run.' : `You got an airstrike! Drag it onto ${e.foe}'s gate. It flattens walls and hits half of everyone inside, yours too.`, tray: 'strike',
    view: () => [...near(P.gate, 100), ...near(P.foe, 140)], mark: e => e.s.bombs.length ? [] : [{ at: P.gate, r: RULES.strike.r }], done: e => e.s.players[ME].inv.strike < 1 && !e.s.bombs.length },
  { id: 'look', say: e => `Look around. Drag the map to move, and ${e.touch ? 'pinch' : 'scroll'} to zoom.`, enter: s => muster(s, 16), done: e => e.looked },
  { id: 'wood', say: e => e.s.lured ? 'Here they come, and they cannot see you. The first blow from the trees rolls an extra die.' : heading(e.s, P.wood, 90) ? 'Nobody can charge in a forest, and rivals cannot see who is inside until they are close.' : `${e.sel ? 'Tap' : pick + 'Then tap'} the forest to hide there.`,
    all: true, enter: s => { muster(s, 12); s.lured = false; }, tick: s => { if (!s.lured && mine(s, P.wood, 80) >= 8) { s.lured = true; Sim.order(s, RED, squad(s, RED, 5, P.bait), ...P.lure); } },
    view: () => [...near(P.wood, 110), P.bait, P.post], mark: e => heading(e.s, P.wood, 90) ? [] : [{ at: P.wood, r: 60 }], done: e => e.s.lured && !reds(e.s) },
  { id: 'hill', say: e => heading(e.s, P.hill, 80) ? 'Wait for them to climb up.' : `This is high ground. Whoever stands higher rolls an extra die, so hold the top. ${e.sel ? 'Tap' : pick + 'Then tap'} the hill.`,
    all: true, enter: s => muster(s, 12), view: () => [...near(P.hill, 110), ...near(P.me, 100)], mark: e => heading(e.s, P.hill, 80) ? [] : [{ at: P.hill, r: 78 }], done: e => mine(e.s, P.hill, 78) >= 5 },
  { id: 'bridge', say: e => heading(e.s, P.over, 70) ? 'They go round by the bridge, because it is quicker.' : `Rivers slow troops to a third and end a charge. Bridges do neither. ${e.sel ? 'Tap' : pick + 'Then tap'} across the river.`,
    all: true, enter: s => muster(s, 16), view: () => [...near(P.post, 80), ...near(P.over, 70)], mark: e => heading(e.s, P.over, 70) ? [] : [{ at: P.over, r: 50 }], done: e => mine(e.s, P.over, 90) >= 5 },
  { id: 'take', say: e => red(e.s).capBy === ME ? 'Hold on until the dial fills. Anyone who loses their last base is out.' : e.sel || heading(e.s, P.foe, 150) ? `Tap ${e.foe}'s base. This is a last stand: outnumbered at a last base, troops near it roll an extra die. Take it to win.` : 'Press Select all to call up everyone.',
    all: true, enter: s => { s.players[RED].stand = true; }, view: () => [...near(P.post, 60), ...near(P.foe, 150)], mark: e => red(e.s).capBy === ME ? [] : [{ at: P.foe, r: 56 }], done: () => false }, // ends when the base falls
];
root.Lesson = { build, STEPS };
})(self);
globalThis.build?.('b2e7b570'); // written by test/stamp.js
