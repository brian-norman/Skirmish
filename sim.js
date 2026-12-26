'use strict';
// Terminus simulation. No DOM, no drawing: state in, state out.
// Everything a player (or AI, or one day a network peer) can do goes through
// Sim.order, Sim.place, Sim.placeWall and Sim.choose.
(root => {

const RULES = {
  daySeconds: 45,            // one lap of the clock at normal speed
  battleTick: 0.5,           // seconds between dice rolls
  startTroops: 12,
  startKit: { barracks: 1, castle: 0, wall: 6 },
  dailyWalls: 4,             // everyone gets these each morning
  wallBundle: 12,            // the "walls" card in the daily choice
  troop: { speed: 50, contact: 20, sight: 75, leash: 115, wade: 0.5 },
  // spawnHours = X, captureHours = Y, houses = how many troops the building supports
  base:     { r: 32, spawnHours: 1.5, captureHours: 10, attackRadius: 92, houses: 30 },
  barracks: { r: 21, spawnHours: 2,   captureHours: 6,  attackRadius: 74, houses: 12 },
  castle:   { r: 23, captureHours: 6, attackRadius: 74, aura: 150, dice: 2 },
  wall:     { length: 40, hp: 80, thick: 9 },   // hp = Z, one point per attacker per tick
  gate:     { radius: 132, segments: 20 },
  river:    { on: true, width: 64 },
  neutrals: true,            // unowned posts in the middle of the map
};
const HOUR = RULES.daySeconds / 24;
const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const NOBODY = -1;

// ---- helpers ---------------------------------------------------------------
const hyp = (x, y) => Math.sqrt(x * x + y * y), TAU = Math.PI * 2;
// Online, every player runs this same simulation, so it must give identical results in every browser.
// + - * / and sqrt are exact everywhere; the built-in sin, cos, atan2 and ** are not, so use these.
const Q = Math.PI / 2;
const sinr = r => { const q = r * r; return r * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110 * (1 - q / 156)))))); };
const cosr = r => { const q = r * r; return 1 - q / 2 * (1 - q / 12 * (1 - q / 30 * (1 - q / 56 * (1 - q / 90 * (1 - q / 132))))); };
function sin(x) { const k = Math.round(x / Q), r = x - k * Q, m = ((k % 4) + 4) % 4; return m === 0 ? sinr(r) : m === 1 ? cosr(r) : m === 2 ? -sinr(r) : -cosr(r); }
const cos = x => sin(x + Q);
function atan2(y, x) {
  const ax = Math.abs(x), ay = Math.abs(y); if (!ax && !ay) return 0;
  let z = Math.min(ax, ay) / Math.max(ax, ay); for (let i = 0; i < 3; i++) z = z / (1 + Math.sqrt(1 + z * z));
  const q = z * z; let a = 8 * z * (1 - q * (1 / 3 - q * (1 / 5 - q * (1 / 7 - q * (1 / 9 - q / 11)))));
  if (ay > ax) a = Q - a; if (x < 0) a = Math.PI - a; return y < 0 ? -a : a;
}
function rnd(s) {
  s.rng = (s.rng + 0x6D2B79F5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const d6 = s => 1 + Math.floor(rnd(s) * 6);
function segDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy;
  const k = l ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l)) : 0;
  return hyp(px - x1 - dx * k, py - y1 - dy * k);
}
const side = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
const cross = (a, b, c, d, w) =>
  side(a, b, c, d, w.x1, w.y1) * side(a, b, c, d, w.x2, w.y2) < 0 &&
  side(w.x1, w.y1, w.x2, w.y2, a, b) * side(w.x1, w.y1, w.x2, w.y2, c, d) < 0;
function segSeg(a, b) {
  if (cross(a.x1, a.y1, a.x2, a.y2, b)) return 0;
  return Math.min(segDist(a.x1, a.y1, b.x1, b.y1, b.x2, b.y2), segDist(a.x2, a.y2, b.x1, b.y1, b.x2, b.y2),
                  segDist(b.x1, b.y1, a.x1, a.y1, a.x2, a.y2), segDist(b.x2, b.y2, a.x1, a.y1, a.x2, a.y2));
}
const shrink = (w, by) => {
  const l = hyp(w.x2 - w.x1, w.y2 - w.y1) || 1, ux = (w.x2 - w.x1) / l * by, uy = (w.y2 - w.y1) / l * by;
  return { x1: w.x1 + ux, y1: w.y1 + uy, x2: w.x2 - ux, y2: w.y2 - uy };
};
function riverDist(s, x, y) {
  let m = 1e9;
  for (let i = 1; i < s.river.length; i++) {
    const a = s.river[i - 1], b = s.river[i];
    m = Math.min(m, segDist(x, y, a[0], a[1], b[0], b[1]));
  }
  return m;
}

// Lookup tables live outside the state so the state stays plain JSON.
const caches = new WeakMap();
const cache = s => { let c = caches.get(s); if (!c) caches.set(s, c = { walls: null, troops: new Map() }); return c; };
const TC = 40, WC = 60, key = (i, j) => i * 4096 + j;
function wallGrid(s) {
  const c = cache(s);
  if (c.walls) return c.walls;
  const g = c.walls = { cells: new Map(), byId: new Map() };
  for (const w of s.walls) {
    g.byId.set(w.id, w);
    const p = RULES.wall.thick + 8;
    for (let i = Math.floor((Math.min(w.x1, w.x2) - p) / WC); i <= Math.floor((Math.max(w.x1, w.x2) + p) / WC); i++)
      for (let j = Math.floor((Math.min(w.y1, w.y2) - p) / WC); j <= Math.floor((Math.max(w.y1, w.y2) + p) / WC); j++) {
        const k = key(i, j), a = g.cells.get(k); a ? a.push(w) : g.cells.set(k, [w]);
      }
  }
  return g;
}
const wallsNear = (s, x, y) => wallGrid(s).cells.get(key(Math.floor(x / WC), Math.floor(y / WC))) || [];
function gridTroops(s) {
  const g = cache(s).troops; g.clear();
  for (const t of s.troops) {
    const k = key(Math.floor(t.x / TC), Math.floor(t.y / TC)), a = g.get(k); a ? a.push(t) : g.set(k, [t]);
  }
  return g;
}
function nearestEnemy(s, t, R) {
  const g = cache(s).troops; let best = null, bd = R * R;
  for (let i = Math.floor((t.x - R) / TC); i <= Math.floor((t.x + R) / TC); i++)
    for (let j = Math.floor((t.y - R) / TC); j <= Math.floor((t.y + R) / TC); j++) {
      const a = g.get(key(i, j)); if (!a) continue;
      for (const e of a) if (e.o !== t.o && !e.dead) {
        const dx = e.x - t.x, dy = e.y - t.y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = e; }
      }
    }
  return best;
}
const emit = (s, k, o) => { if (s.ev.length < 400) s.ev.push({ k, ...o }); };

// ---- new game --------------------------------------------------------------
function create({ players = 4, seed = 1, colors = null, human = true } = {}) {
  const n = players, w = Math.round(1250 + n * 160), h = Math.round(w * 0.74);
  const s = { v: 1, n: 0, seed, rng: seed | 0, t: 0, day: 0, battle: 0, w, h, next: 1, over: null,
              players: [], troops: [], structs: [], walls: [], river: [], ev: [] };
  for (let i = 0; i < n; i++) s.players.push({
    id: i, color: colors ? colors[i] : i, ai: !(human && i === 0), alive: true,
    inv: { ...RULES.startKit }, offer: null, kills: 0, lost: 0, taken: 0 });

  const a0 = rnd(s) * TAU, G = RULES.gate, cx = w / 2, cy = h / 2;
  for (let i = 0; i < n; i++) {
    const a = a0 + i * TAU / n;
    const x = cx + cos(a) * (w / 2 - 205), y = cy + sin(a) * (h / 2 - 205);
    addStruct(s, 'base', i, x, y);
    for (let k = 0; k < G.segments; k++) {
      const p = k * TAU / G.segments, q = (k + 1) * TAU / G.segments;
      addWall(s, i, x + cos(p) * G.radius, y + sin(p) * G.radius, x + cos(q) * G.radius, y + sin(q) * G.radius);
    }
    for (let k = 0; k < RULES.startTroops; k++) {
      const r = k * TAU / RULES.startTroops; addTroop(s, i, x + cos(r) * 58, y + sin(r) * 58);
    }
  }
  if (RULES.river.on) makeRiver(s, a0);
  if (RULES.neutrals) {
    scatter(s, 'castle', cx, cy, 260);
    for (let i = 0; i < n; i++) {
      const a = a0 + (i + 0.5) * TAU / n;
      scatter(s, 'barracks', cx + cos(a) * w * 0.26, cy + sin(a) * h * 0.26, 260);
    }
  }
  return s;
}
function makeRiver(s, a0) {
  const n = s.players.length, gapA = a0 + Math.PI / n, gapB = a0 + (Math.floor(n / 2) + 0.5) * TAU / n;
  const bases = s.structs.filter(b => b.k === 'base');
  for (let tries = 0; tries < 60; tries++) {
    const end = a => [s.w / 2 + cos(a) * s.w * 0.75, s.h / 2 + sin(a) * s.h * 0.8];
    const j = () => (rnd(s) - 0.5) * 300, A = end(gapA), B = end(gapB);
    const pts = [A, [(A[0] * 2 + s.w / 2) / 3 + j(), (A[1] * 2 + s.h / 2) / 3 + j()], [s.w / 2 + j(), s.h / 2 + j()],
                 [(B[0] * 2 + s.w / 2) / 3 + j(), (B[1] * 2 + s.h / 2) / 3 + j()], B];
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
      for (let k = 0; k < 9; k++) {
        const u = k / 9;
        out.push([0, 1].map(c => Math.round(0.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * u +
          (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * u * u + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * u * u * u))));
      }
    }
    out.push(B.map(Math.round));
    s.river = out;
    if (bases.every(b => riverDist(s, b.x, b.y) > RULES.gate.radius + RULES.river.width / 2 + 25)) return;
  }
  s.river = [];
}
function scatter(s, k, x, y, reach) {
  for (let i = 0; i < 90; i++) {
    const a = rnd(s) * TAU, r = reach * i / 90, px = x + cos(a) * r, py = y + sin(a) * r;
    if (!blockedAt(s, NOBODY, k, px, py) && s.structs.every(b => hyp(b.x - px, b.y - py) > 165)) return addStruct(s, k, NOBODY, px, py);
  }
}
function addStruct(s, k, o, x, y) {
  const b = { id: s.next++, k, o, x, y, spawn: 0, capBy: NOBODY, cap: 0 }; s.structs.push(b); return b;
}
function addWall(s, o, x1, y1, x2, y2) {
  const w = { id: s.next++, o, x1, y1, x2, y2, hp: RULES.wall.hp }; s.walls.push(w); cache(s).walls = null; return w;
}
function addTroop(s, o, x, y) {
  const t = { id: s.next++, o, x, y, px: x, py: y, tx: x, ty: y, a: rnd(s) * TAU, moving: false, wp: null, wall: 0, wait: 0, best: 1e9, stuck: 0 };
  s.troops.push(t); return t;
}

// ---- things players can do ---------------------------------------------------
// Why a building cannot go here, or '' when it can.
function blockedAt(s, pid, k, x, y) {
  const r = RULES[k].r;
  if (x < r + 16 || y < r + 16 || x > s.w - r - 16 || y > s.h - r - 16) return 'Off the map';
  if (s.river.length && riverDist(s, x, y) < RULES.river.width / 2 + r + 4) return 'Water';
  for (const b of s.structs) {
    const d = hyp(b.x - x, b.y - y);
    if (d < RULES[b.k].r + r + 16) return 'Something is here';
    if (b.k === 'base' && b.o !== pid && d < RULES.gate.radius + r + 14) return 'Inside a rival gate';
  }
  for (const w of s.walls) if (segDist(x, y, w.x1, w.y1, w.x2, w.y2) < r + 9) return 'A wall is here';
  for (const t of s.troops) if (t.o !== pid && hyp(t.x - x, t.y - y) < r + 4) return 'Troops are here';
  return '';
}
function wallBlockedAt(s, pid, seg) {
  const mx = (seg.x1 + seg.x2) / 2, my = (seg.y1 + seg.y2) / 2;
  if (Math.min(seg.x1, seg.x2, seg.y1, seg.y2) < 6 || Math.max(seg.x1, seg.x2) > s.w - 6 || Math.max(seg.y1, seg.y2) > s.h - 6) return 'Off the map';
  if (s.river.length && Math.min(riverDist(s, mx, my), riverDist(s, seg.x1, seg.y1), riverDist(s, seg.x2, seg.y2)) < RULES.river.width / 2) return 'Water';
  for (const b of s.structs) {
    const d = segDist(b.x, b.y, seg.x1, seg.y1, seg.x2, seg.y2);
    if (d < RULES[b.k].r + 9) return 'Something is here';
    if (b.k === 'base' && b.o !== pid && d < RULES.gate.radius + 14) return 'Inside a rival gate';
  }
  const mine = shrink(seg, 7);
  for (const w of s.walls) if (hyp((w.x1 + w.x2) / 2 - mx, (w.y1 + w.y2) / 2 - my) < 60 && segSeg(mine, shrink(w, 7)) < 9) return 'A wall is here';
  return '';
}
function place(s, pid, k, x, y) {
  const p = s.players[pid];
  if (!p.alive || !(p.inv[k] > 0) || k === 'wall' || blockedAt(s, pid, k, x, y)) return null;
  p.inv[k]--; const b = addStruct(s, k, pid, x, y); emit(s, 'build', { x, y, o: pid }); return b;
}
function placeWall(s, pid, seg) {
  const p = s.players[pid];
  if (!p.alive || p.inv.wall < 1 || wallBlockedAt(s, pid, seg)) return null;
  p.inv.wall--; return addWall(s, pid, seg.x1, seg.y1, seg.x2, seg.y2);
}
function structAt(s, x, y, pad = 12) { return s.structs.find(b => hyp(b.x - x, b.y - y) < RULES[b.k].r + pad); }
// Send troops somewhere. They fan out in a tidy disc around the spot, or a ring around a building.
function order(s, pid, ids, x, y) {
  const set = ids instanceof Set ? ids : new Set(ids), b = structAt(s, x, y);
  if (b) { x = b.x; y = b.y; }
  const r0 = b ? RULES[b.k].r + 10 : 0;
  const list = s.troops.filter(t => t.o === pid && set.has(t.id)).sort((p, q) => hyp(p.x - x, p.y - y) - hyp(q.x - x, q.y - y));
  list.forEach((t, i) => {
    const r = Math.sqrt(r0 * r0 + i * 58), a = i * 2.39996;
    t.tx = Math.max(8, Math.min(s.w - 8, x + cos(a) * r));
    t.ty = Math.max(8, Math.min(s.h - 8, y + sin(a) * r));
    t.moving = true; t.wp = null; t.best = 1e9; t.stuck = 0; t.wait = 0;
  });
  return { x, y, n: list.length };
}
function choose(s, pid, i) {
  const p = s.players[pid]; if (!p.offer) return;
  const k = p.offer[i]; p.inv[k] += k === 'wall' ? RULES.wallBundle : 1; p.offer = null;
}
// One door for every command, from a finger or from the network. Trust nothing that comes in.
const num = (...v) => v.every(n => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e5);
function apply(s, pid, c) {
  if (!Array.isArray(c) || !s.players[pid]) return null; const [k, ...v] = c;
  if (k === 'go' && num(v[0], v[1])) return order(s, pid, v[2] === '*' ? s.troops.filter(t => t.o === pid).map(t => t.id) : unpack(v[2]), v[0], v[1]);
  if (k === 'put' && (v[0] === 'barracks' || v[0] === 'castle') && num(v[1], v[2])) return place(s, pid, v[0], v[1], v[2]);
  if (k === 'wall' && Array.isArray(v[0])) { for (const w of v[0].slice(0, 60)) if (Array.isArray(w) && w.length === 4 && num(...w) && hyp(w[2] - w[0], w[3] - w[1]) < RULES.wall.length * 1.1 && hyp(w[2] - w[0], w[3] - w[1]) > 8) placeWall(s, pid, { x1: w[0], y1: w[1], x2: w[2], y2: w[3] }); return true; }
  if (k === 'pick' && (v[0] === 0 || v[0] === 1)) return choose(s, pid, v[0]);
  return null;
}
// Troop ids as base-36 gaps: a few hundred fit in one small message.
const pack = ids => { let p = 0; return [...ids].sort((a, b) => a - b).map(i => { const d = i - p; p = i; return d.toString(36); }).join('.'); };
const unpack = t => { let p = 0; return typeof t === 'string' ? t.slice(0, 4000).split('.').map(x => p += parseInt(x, 36) || 0) : []; };
// A short fingerprint of a state, to notice if two players ever drift apart.
function mark(s) { let h = s.rng ^ s.n; const f = v => { h = Math.imul(h ^ Math.round(v * 1000), 16777619); }; for (const t of s.troops) { f(t.x); f(t.y); f(t.o); } for (const w of s.walls) f(w.hp); for (const b of s.structs) { f(b.o); f(b.cap); } return h >>> 0; }

const housing = (s, pid) => s.structs.reduce((n, b) => n + (b.o === pid ? RULES[b.k].houses || 0 : 0), 0);
const troopCount = (s, pid) => s.troops.reduce((n, t) => n + (t.o === pid), 0);

// ---- one step ----------------------------------------------------------------
function step(s, dt) {
  if (s.over !== null) return;
  s.t += dt; s.n++;
  const day = Math.floor(s.t / RULES.daySeconds);
  if (day > s.day) { s.day = day; morning(s); }
  spawn(s, dt);
  gridTroops(s);
  move(s, dt);
  s.battle += dt;
  if (s.battle >= RULES.battleTick) { s.battle -= RULES.battleTick; gridTroops(s); battle(s); }
  capture(s, dt);
}
function morning(s) {
  for (const p of s.players) if (p.alive) {
    p.inv.wall += RULES.dailyWalls;
    const pool = ['barracks', 'castle', 'wall']; pool.splice(Math.floor(rnd(s) * 3), 1); p.offer = pool;
  }
  emit(s, 'day', { day: s.day });
}
function spawn(s, dt) {
  const count = s.players.map(() => 0); for (const t of s.troops) count[t.o]++;
  const room = s.players.map(p => housing(s, p.id));
  for (const b of s.structs) {
    const R = RULES[b.k]; if (b.o < 0 || !R.spawnHours || count[b.o] >= room[b.o]) continue;
    b.spawn += dt / (R.spawnHours * HOUR);
    if (b.spawn >= 1) {
      b.spawn -= 1; count[b.o]++;
      const a = rnd(s) * TAU, r = R.r + 14 + rnd(s) * 18, t = addTroop(s, b.o, b.x + cos(a) * R.r * 0.6, b.y + sin(a) * R.r * 0.6);
      t.tx = b.x + cos(a) * r; t.ty = b.y + sin(a) * r; t.a = a;
      emit(s, 'spawn', { id: b.id });
    }
  }
}
function wallInWay(s, t, nx, ny) {
  let hit = null, hd = RULES.wall.thick;
  for (const w of wallsNear(s, nx, ny)) if (w.o !== t.o) {
    const d = segDist(nx, ny, w.x1, w.y1, w.x2, w.y2);
    if (d < hd && d < segDist(t.x, t.y, w.x1, w.y1, w.x2, w.y2)) { hd = d; hit = w; }
  }
  return hit;
}
// Look a short way along a rival wall for an opening, so breaches and loose ends get used.
function findGap(s, t, w, gx, gy) {
  const l = hyp(w.x2 - w.x1, w.y2 - w.y1) || 1, ux = (w.x2 - w.x1) / l, uy = (w.y2 - w.y1) / l;
  let nx = -uy, ny = ux; if (nx * (gx - t.x) + ny * (gy - t.y) < 0) { nx = -nx; ny = -ny; }
  const foes = s.walls.filter(v => v.o !== t.o && hyp(v.x1 - t.x, v.y1 - t.y) < 190);
  const open = (a, b, c, d) => !foes.some(v => cross(a, b, c, d, v));
  for (let k = 1; k <= 7; k++) for (const g of rnd(s) < 0.5 ? [1, -1] : [-1, 1]) {
    const qx = t.x + ux * g * k * 14 - nx * 5, qy = t.y + uy * g * k * 14 - ny * 5;
    const ex = qx + nx * 36, ey = qy + ny * 36;
    // It must lead somewhere: beside a round gate, "past the end" is still outside.
    const gd = hyp(gx - ex, gy - ey) || 1, far = Math.min(80, gd);
    if (!open(ex, ey, ex + (gx - ex) / gd * far, ey + (gy - ey) / gd * far)) continue;
    if (open(t.x, t.y, qx, qy) && open(qx, qy, ex, ey) && open(qx + ux * 9, qy + uy * 9, ex + ux * 9, ey + uy * 9) && open(qx - ux * 9, qy - uy * 9, ex - ux * 9, ey - uy * 9))
      return [[qx, qy], [ex, ey]];
  }
  return null;
}
function move(s, dt) {
  const T = RULES.troop, g = cache(s).troops;
  for (const t of s.troops) {
    t.px = t.x; t.py = t.y; t.wall = 0; if (t.wait > 0) t.wait -= dt;
    // Idle troops look further afield, but only a few times a second.
    const foe = nearestEnemy(s, t, t.moving || (!t.alert && (s.n + t.id) % 6) ? T.contact : T.sight);
    if (!t.moving) t.alert = foe ? 1 : 0;
    const fd = foe ? hyp(foe.x - t.x, foe.y - t.y) : 1e9;
    let gx = t.tx, gy = t.ty, go = t.moving;
    if (fd < T.contact) { go = false; t.a = atan2(foe.y - t.y, foe.x - t.x); }
    else if (!t.moving) {
      if (foe && hyp(foe.x - t.tx, foe.y - t.ty) < T.leash) { gx = foe.x; gy = foe.y; go = true; }
      else go = hyp(gx - t.x, gy - t.y) > 14;
    } else if (t.wp) {
      if (hyp(t.wp[0][0] - t.x, t.wp[0][1] - t.y) < 5) t.wp.length > 1 ? t.wp.shift() : t.wp = null;
      if (t.wp) [gx, gy] = t.wp[0];
    }
    let vx = 0, vy = 0;
    if (go) {
      const d = hyp(gx - t.x, gy - t.y);
      if (t.moving && !t.wp && d < 4) { t.moving = false; }
      else if (d > 0.01) {
        const v = T.speed * (s.river.length && riverDist(s, t.x, t.y) < RULES.river.width / 2 ? T.wade : 1), m = Math.min(v * dt, d);
        vx = (gx - t.x) / d * m; vy = (gy - t.y) / d * m;
        const na = atan2(vy, vx); let da = na - t.a; da -= TAU * Math.round(da / TAU); t.a += da * Math.min(1, dt * 12);
      }
      if (t.moving) {
        if (d < t.best - 0.5) { t.best = d; t.stuck = 0; } else t.stuck += dt;
        if (t.stuck > 1.2 && !t.wp && d < 70) { t.moving = false; t.tx = t.x; t.ty = t.y; }
        if (t.stuck > 3 && t.wp) { t.wp = null; t.stuck = 0; t.best = 1e9; }
      }
    }
    // Personal space.
    const ci = Math.floor(t.x / TC), cj = Math.floor(t.y / TC); let sx = 0, sy = 0;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const a = g.get(key(i, j)); if (!a) continue;
      for (const e of a) if (e !== t) {
        const dx = t.x - e.x, dy = t.y - e.y, q = dx * dx + dy * dy;
        if (q < 144) { const d = Math.sqrt(q) || 0.1; const f = (12 - d) / 12; sx += (q ? dx / d : cos(t.id)) * f; sy += (q ? dy / d : sin(t.id)) * f; }
      }
    }
    const sl = hyp(sx, sy); if (sl > 1) { sx /= sl; sy /= sl; }
    if (sl > 0.12) { vx += sx * 34 * dt; vy += sy * 34 * dt; }
    if (!vx && !vy) continue;
    const nx = Math.max(6, Math.min(s.w - 6, t.x + vx)), ny = Math.max(6, Math.min(s.h - 6, t.y + vy));
    const w = wallInWay(s, t, nx, ny);
    if (!w) { t.x = nx; t.y = ny; continue; }
    if (!go) continue;
    if (t.moving && t.wait <= 0) { t.wait = 1.6; t.wp = findGap(s, t, w, t.tx, t.ty); }
    if (!t.wp) { t.wall = w.id; t.stuck = 0; }
  }
}
const inCastle = (s, t) => s.structs.some(b => b.k === 'castle' && b.o === t.o && hyp(b.x - t.x, b.y - t.y) < RULES.castle.aura);
function battle(s) {
  const seen = new Set(), wg = wallGrid(s); let broke = false, died = false;
  for (const t of s.troops) {
    if (t.dead) continue;
    const e = nearestEnemy(s, t, RULES.troop.contact);
    if (e) {
      const k = Math.min(t.id, e.id) * 1e7 + Math.max(t.id, e.id); if (seen.has(k)) continue; seen.add(k);
      // Risk dice: high roll wins. A castle adds a second die and keeps the best.
      // On a tie the side holding its ground wins; if both or neither are, nothing happens.
      const roll = u => { let r = d6(s); if (inCastle(s, u)) for (let i = 1; i < RULES.castle.dice; i++) r = Math.max(r, d6(s)); return r; };
      const a = roll(t), b = roll(e);
      const dead = a > b ? e : b > a ? t : t.moving === e.moving ? null : t.moving ? t : e;
      emit(s, 'duel', { x: (t.x + e.x) / 2, y: (t.y + e.y) / 2, a: [t.o, a], b: [e.o, b] });
      if (dead) {
        const win = dead === t ? e : t; dead.dead = died = true; s.players[win.o].kills++; s.players[dead.o].lost++;
        emit(s, 'die', { x: dead.x, y: dead.y, o: dead.o });
      }
      continue;
    }
    let w = t.wall && wg.byId.get(t.wall);
    if (!w && !t.moving) w = wallsNear(s, t.x, t.y).find(v => v.o !== t.o && segDist(t.x, t.y, v.x1, v.y1, v.x2, v.y2) < 17);
    if (w && w.hp > 0) {
      w.hp--; emit(s, 'hit', { x: t.x, y: t.y, o: w.o });
      if (w.hp <= 0) { broke = true; emit(s, 'break', { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2, o: w.o }); }
    }
  }
  if (died) s.troops = s.troops.filter(t => !t.dead);
  if (broke) { s.walls = s.walls.filter(w => w.hp > 0); cache(s).walls = null; }
}
function capture(s, dt) {
  for (const b of s.structs) {
    const R = RULES[b.k], near = s.players.map(() => 0);
    for (const t of s.troops) if (t.o !== b.o && hyp(t.x - b.x, t.y - b.y) < R.attackRadius) near[t.o]++;
    // The clock only runs while the same colour has someone alive in the radius. Zero means start over.
    if (b.capBy >= 0 && !near[b.capBy]) { b.capBy = NOBODY; b.cap = 0; }
    if (b.capBy < 0) { const m = Math.max(...near); if (m > 0) { b.capBy = near.indexOf(m); b.cap = 0; } }
    if (b.capBy < 0) continue;
    b.cap += dt / (R.captureHours * HOUR);
    if (b.cap < 1) continue;
    const was = b.o, now = b.capBy;
    b.o = now; b.capBy = NOBODY; b.cap = 0; b.spawn = 0; s.players[now].taken++;
    emit(s, 'take', { id: b.id, x: b.x, y: b.y, o: now, was, b: b.k });
    if (b.k === 'base' && was >= 0 && !s.structs.some(q => q.k === 'base' && q.o === was)) return knockOut(s, was, now);
  }
}
// Losing your last base ends you: buildings go to the victor, walls fall, troops scatter.
function knockOut(s, who, by) {
  const p = s.players[who]; p.alive = false; p.offer = null; p.inv = { barracks: 0, castle: 0, wall: 0 };
  for (const b of s.structs) { if (b.o === who) { b.o = by; b.spawn = 0; } if (b.capBy === who) { b.capBy = NOBODY; b.cap = 0; } if (b.capBy === b.o) { b.capBy = NOBODY; b.cap = 0; } }
  for (const t of s.troops) if (t.o === who) emit(s, 'die', { x: t.x, y: t.y, o: who });
  s.troops = s.troops.filter(t => t.o !== who);
  s.walls = s.walls.filter(w => w.o !== who); cache(s).walls = null;
  emit(s, 'out', { who, by });
  const left = s.players.filter(q => q.alive); if (left.length === 1) { s.over = left[0].id; emit(s, 'over', { who: s.over }); }
}

const Sim = { RULES, HOUR, DAYS, NOBODY, create, step, order, place, placeWall, choose, apply, pack, unpack, mark, sin, cos, atan2, blockedAt, wallBlockedAt, structAt,
              housing, troopCount, riverDist, segDist, cross, rnd };
if (typeof module !== 'undefined') module.exports = Sim; else root.Sim = Sim;
})(typeof self !== 'undefined' ? self : globalThis);
