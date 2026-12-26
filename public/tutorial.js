'use strict';
// A small practice map and fourteen things to do on it. Each step finishes when you have done it.
(root => {
const ME = 0, RED = 1, { RULES } = Sim, hyp = Math.hypot;
let P; // where things are on this map
function build(portrait, colors) {
  const s = JSON.parse(JSON.stringify(Sim.create({ players: 2, seed: 7, colors })));
  P = portrait ? { w: 800, h: 1240, me: [400, 940], post: [400, 600], foe: [400, 250], spot: [165, 760], line: [[320, 768], [480, 768]],
                   keep: [575, 765], raid: [620, 330], camp: [150, 590], crate: [665, 610], gate: [400, 382], river: [[-40, 452], [400, 452], [1400, 452]] }
               : { w: 1320, h: 820, me: [270, 420], post: [645, 420], foe: [1040, 420], spot: [380, 180], line: [[455, 340], [455, 500]],
                   keep: [560, 580], raid: [905, 235], camp: [640, 165], crate: [700, 645], gate: [908, 420], river: [[832, -40], [832, 410], [832, 1500]] };
  s.w = P.w; s.h = P.h; s.river = P.river; s.nextDrop = 1e9; s.scripted = true; // the only crate is the one in the lesson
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
  { id: 'day', say: () => 'One lap of the clock is a day. Every morning brings walls and a choice.', clock: true, done: e => e.s.day > 0 && !e.s.players[ME].offer },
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
  { id: 'look', say: e => `Look around. Drag the map to move, and ${e.touch ? 'pinch' : 'scroll'} to zoom. Rivers halve your speed and end a charge.`, enter: s => muster(s, 16), done: e => e.looked },
  { id: 'take', say: e => red(e.s).capBy === ME ? 'Hold on until the dial fills. Anyone who loses their last base is out.' : e.sel || heading(e.s, P.foe, 150) ? `Tap ${e.foe}'s base. This is a last stand: outnumbered at a last base, troops near it roll an extra die. Take it to win.` : 'Press Select all to call up everyone.',
    all: true, enter: s => { s.players[RED].stand = true; }, view: () => [...near(P.post, 60), ...near(P.foe, 150)], mark: e => red(e.s).capBy === ME ? [] : [{ at: P.foe, r: 56 }], done: () => false }, // ends when the base falls
];
root.Lesson = { build, STEPS };
})(self);
globalThis.build?.('ed1a4e9c'); // written by test/stamp.js
