'use strict';
// A small practice map and eight things to do on it. Each step finishes when you have done it.
(root => {
const ME = 0, RED = 1, { RULES } = Sim, hyp = Math.hypot;
let P; // where things are on this map
function build(portrait, colors) {
  const s = JSON.parse(JSON.stringify(Sim.create({ players: 2, seed: 7, colors })));
  P = portrait ? { w: 800, h: 1240, me: [400, 940], post: [400, 600], foe: [400, 250], spot: [165, 760], line: [[320, 768], [480, 768]] }
               : { w: 1320, h: 820, me: [270, 420], post: [645, 420], foe: [1040, 420], spot: [380, 180], line: [[455, 340], [455, 500]] };
  s.w = P.w; s.h = P.h; s.river = []; s.nextDrop = 1e9; // no crates here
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
const red = s => s.structs.find(b => b.x === P.foe[0] && b.y === P.foe[1]);
const near = ([x, y], r) => [[x - r, y - r], [x + r, y + r]];
const heading = (s, [x, y], r) => s.troops.some(t => t.o === ME && hyp(t.tx - x, t.ty - y) < r);
// e: {s, sel, busy, looked, foe}
const STEPS = [
  { id: 'gather', say: () => 'Press and hold beside your base. Let go when the circle covers your troops.',
    view: () => near(P.me, 150), mark: () => [{ at: P.me, r: 92 }], done: e => e.sel > 0 && !e.busy },
  { id: 'send', say: e => e.sel ? 'Tap the grey barracks to send them there.' : 'Hold beside your troops to select them again, then tap the grey barracks.',
    view: () => [...near(P.me, 120), ...near(P.post, 60)], mark: () => [{ at: P.post, r: 44 }], done: e => post(e.s).o === ME || heading(e.s, P.post, RULES.barracks.attackRadius + 20) },
  { id: 'hold', say: e => post(e.s).capBy === ME ? 'The dial is filling. Keep at least one troop alive here until it is full.' : heading(e.s, P.post, 95) ? 'Troops walk through your own gate. Let them get there.' : 'Send your troops back to the grey barracks.',
    mark: e => post(e.s).capBy === ME ? [] : [{ at: P.post, r: 44 }], done: e => post(e.s).o === ME },
  { id: 'build', say: () => 'It is yours, and it now trains troops. Drag a second barracks from the tray onto open ground.', tray: 'barracks',
    view: () => [...near(P.me, 130), ...near(P.spot, 50)], mark: () => [{ at: P.spot, r: 34 }], done: e => e.s.players[ME].inv.barracks < 1 },
  { id: 'wall', say: () => 'Tap the wall button, then draw along the dotted line. Only your colour can walk through.', tray: 'wall',
    view: () => [...near(P.me, 130), ...P.line], mark: () => [{ line: P.line }], done: e => e.s.players[ME].inv.wall <= 4 && !e.busy },
  { id: 'day', say: () => 'One lap of the clock is a day. Every morning brings walls and a choice.', clock: true, done: e => e.s.day > 0 && !e.s.players[ME].offer },
  { id: 'look', say: e => `Now find ${e.foe}. Drag the map to move, and ${e.touch ? 'pinch' : 'scroll'} to zoom.`, done: e => e.looked },
  { id: 'take', say: e => red(e.s).capBy === ME ? 'Hold on until the dial fills and the base is yours.' : e.sel || heading(e.s, P.foe, 150) ? `Tap ${e.foe}'s base. Troops break the gate, then roll dice: high roll lives.` : 'Press Select all to call up everyone.',
    all: true, view: () => [...near(P.post, 60), ...near(P.foe, 150)], mark: e => red(e.s).capBy === ME ? [] : [{ at: P.foe, r: 56 }], done: () => false }, // ends when the base falls
];
root.Lesson = { build, STEPS };
})(self);
