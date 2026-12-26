'use strict';
// Rival players. They only use the same commands a person has.
(root => {
const Sim = typeof module !== 'undefined' ? require('./sim.js') : root.Sim;
const { RULES, rnd, sin, cos, atan2 } = Sim, hyp = (x, y) => Math.sqrt(x * x + y * y), TAU = Math.PI * 2;

// think: seconds between decisions. nerve: how much of an edge it wants before attacking.
const LEVELS = {
  easy:   { think: 6,   nerve: 3,   guard: 14, firstRaid: 2.5, share: 0, posts: 3 },  // cautious, and never builds much
  normal: { think: 2.6, nerve: 1.5, guard: 7,  firstRaid: 0.6, share: 0.75 },
  hard:   { think: 1.2, nerve: 1.2, guard: 4,  firstRaid: 0, share: 0.75 },
};
const clocks = new WeakMap();

function step(s, dt, level = 'normal') {
  if (s.over !== null) return;
  const L = LEVELS[level]; let c = clocks.get(s);
  if (!c) clocks.set(s, c = s.players.map(() => rnd(s) * L.think));
  for (const p of s.players) if (p.ai && p.alive) {
    if (p.offer) pick(s, p);
    if ((c[p.id] -= dt) <= 0) { c[p.id] = L.think * (0.8 + rnd(s) * 0.4); build(s, p, L); command(s, p, L); }
  }
}
function pick(s, p) {
  const have = k => s.structs.filter(b => b.o === p.id && b.k === k).length;
  const want = { barracks: 3 - have('barracks') * 0.35, castle: 1.9 - have('castle') * 0.8, wall: 1 };
  const [a, b] = p.offer; Sim.choose(s, p.id, want[a] + rnd(s) >= want[b] + rnd(s) ? 0 : 1);
}
function nearestRival(s, p, x, y) {
  let m = null, d = 1e9;
  for (const b of s.structs) if (b.k === 'base' && b.o !== p.id) { const q = hyp(b.x - x, b.y - y); if (q < d) { d = q; m = b; } }
  return m;
}
function build(s, p, L) {
  const mine = s.structs.filter(b => b.o === p.id); if (!mine.length) return;
  for (const k of ['barracks', 'castle']) if (k === 'castle' || !(mine.filter(b => b.k === k).length >= L.posts)) for (let i = 0; i < 14 && p.inv[k] > 0; i++) {
    const c = mine[Math.floor(rnd(s) * mine.length)], a = rnd(s) * TAU, r = (c.k === 'base' ? 175 : 85) + rnd(s) * 110;
    Sim.place(s, p.id, k, c.x + cos(a) * r, c.y + sin(a) * r);
  }
  // Walls: a short arc facing the closest rival, in front of something worth keeping.
  if (p.inv.wall >= 6) {
    const c = mine[Math.floor(rnd(s) * mine.length)], foe = nearestRival(s, p, c.x, c.y); if (!foe) return;
    const L = RULES.wall.length, r = (c.k === 'base' ? RULES.gate.radius + 34 : 92) + rnd(s) * 30, da = L / r;
    const mid = atan2(foe.y - c.y, foe.x - c.x), n = 6, a0 = mid - da * n / 2;
    for (let i = 0; i < n; i++) { const a = a0 + i * da, b = a + da;
      Sim.placeWall(s, p.id, { x1: c.x + cos(a) * r, y1: c.y + sin(a) * r, x2: c.x + cos(b) * r, y2: c.y + sin(b) * r }); }
  }
}
function command(s, p, L) {
  const near = (x, y, r, f) => s.troops.filter(t => f(t) && hyp(t.x - x, t.y - y) < r);
  const mine = s.structs.filter(b => b.o === p.id), others = s.structs.filter(b => b.o !== p.id);
  // Free hands: standing still, and not busy taking a building.
  let free = s.troops.filter(t => t.o === p.id && !t.moving && !others.some(b => b.capBy === p.id && hyp(b.x - t.x, b.y - t.y) < RULES[b.k].attackRadius));
  const closest = (x, y, n) => { free.sort((a, b) => hyp(a.x - x, a.y - y) - hyp(b.x - x, b.y - y)); return free.splice(0, n).map(t => t.id); };

  for (const b of mine) {
    const foes = near(b.x, b.y, 190, t => t.o !== p.id).length; if (!foes) continue;
    const here = near(b.x, b.y, 90, t => t.o === p.id).length, need = Math.ceil(foes * 1.4) + 2 - here;
    if (need > 0) Sim.order(s, p.id, closest(b.x, b.y, need + (b.k === 'base' ? 6 : 0)), b.x, b.y);
    else free = free.filter(t => hyp(t.x - b.x, t.y - b.y) > 90);
  }
  // Leave a guard at each base.
  for (const b of mine) if (b.k === 'base') closest(b.x, b.y, L.guard);
  if (free.length < 4) return;

  const full = Sim.troopCount(s, p.id) >= Sim.housing(s, p.id) * 0.9;
  const power = s.players.map(q => Sim.troopCount(s, q.id));
  const cx = free.reduce((n, t) => n + t.x, 0) / free.length, cy = free.reduce((n, t) => n + t.y, 0) / free.length;
  let best = null, score = 0;
  for (const b of others) {
    if (b.o >= 0 && s.t < L.firstRaid * RULES.daySeconds) continue;
    if (s.troops.some(t => t.o === p.id && t.moving && hyp(t.tx - b.x, t.ty - b.y) < 60)) continue;
    const def = near(b.x, b.y, 170, t => t.o !== p.id).length;
    const castle = s.structs.some(c => c.k === 'castle' && c.o === b.o && c.o >= 0 && hyp(c.x - b.x, c.y - b.y) < RULES.castle.aura);
    const walls = s.walls.filter(w => w.o !== p.id && Sim.cross(cx, cy, b.x, b.y, w)).length;
    const need = Math.ceil(def * L.nerve * (castle ? 1.5 : 1)) + 4 + walls * 2;
    if (free.length < need && !(full && L.share && free.length > 20 && power[p.id] > power[b.o])) continue;
    // Go for the throat once clearly stronger; otherwise nibble at outposts.
    const ahead = b.o >= 0 ? power[p.id] / (power[b.o] + 8) : 1;
    const worth = { base: ahead > 1.25 ? 5 : 1.4, barracks: 1.5, castle: 0.9 }[b.k];
    const q = worth * (0.7 + rnd(s) * 0.6) / (hyp(b.x - cx, b.y - cy) + 260) / (1 + def * 0.04);
    if (q > score) { score = q; best = { b, n: b.o < 0 ? need + 2 : Math.max(need * 1.3, free.length * L.share) }; }
  }
  if (best) Sim.order(s, p.id, closest(best.b.x, best.b.y, Math.ceil(best.n)), best.b.x, best.b.y);
}
const AI = { step, LEVELS };
if (typeof module !== 'undefined') module.exports = AI; else root.AI = AI;
})(typeof self !== 'undefined' ? self : globalThis);
