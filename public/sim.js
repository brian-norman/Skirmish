'use strict';
// Skirmish simulation. No DOM, no drawing: state in, state out.
// Everything a player (or AI, or one day a network peer) can do goes through
// Sim.order, Sim.place, Sim.placeWall and Sim.choose.
(root => {

const RULES = {
  daySeconds: 45,            // one lap of the clock at normal speed
  battleTick: 0.5,           // seconds between dice rolls
  startTroops: 12,
  startKit: { barracks: 1, castle: 0, wall: 6, strike: 0 },
  dailyWalls: 4,             // everyone gets these each morning
  wallBundle: 12,            // the "walls" card in the daily choice
  troop: { speed: 50, contact: 20, sight: 75, leash: 115, wade: 0.33, turn: 1,   // turn: radians a second while fighting
           help: 270, helpers: 2,    // idle troops go to trouble this close to their post, this many to each attacker
           raze: 90, slack: 2 },     // with no trouble about, they pull down rival walls this close to their post,
                                     // hitting once every `slack` ticks: an ordered attack is quicker
  // Extra dice, best one counts. A charge needs `run` units of clear running and
  // lasts for a few clashes.
  // A flank is hitting someone who is facing elsewhere (cosine of the angle below `side`).
  charge:   { run: 90, clashes: 1 },
  flank:    { side: 0.2 },
  mostDice: 3,
  // Crates that parachute onto contested ground. Seconds, except r (the ring to hold) and troop counts.
  supply:   { on: true, first: 16, every: 22, fall: 8, open: 7, life: 45, r: 66, reinforce: [10, 24], turncoat: 8, rush: 14, rushSpeed: 1.5, quick: 2 }, // quick: how much faster a `quick` player opens one
  strike:   { r: 62, delay: 1.9, wall: 80, dies: 3 }, // an airstrike hits everyone in the ring, its owner too: roll this or less and die
  // The leader wears a crown once `lead` times as strong as the next player, until below `keep` times, from `from`
  // seconds on and with three or more players left. Taking one of their buildings brings this many troops on the spot.
  crown:    { on: true, lead: 1.25, keep: 1.1, from: 40, base: 30, barracks: 14, castle: 14 },
  // Down to one base and under `under` of the strongest player: an extra die near that base, and its gate is
  // mended every morning. It lasts `days`, or until back to `until` of the strongest, which also earns another.
  stand:    { on: true, under: 0.5, until: 0.7, aura: 170, days: 1 },
  // spawnHours = X, captureHours = Y, houses = how many troops the building supports
  base:     { r: 32, spawnHours: 1.5, captureHours: 10, attackRadius: 92, houses: 30 },
  barracks: { r: 21, spawnHours: 2,   captureHours: 6,  attackRadius: 74, houses: 12 },
  castle:   { r: 23, captureHours: 6, attackRadius: 74, aura: 150, dice: 2 },
  wall:     { length: 40, hp: 80, thick: 9 },   // hp = Z, one point per attacker per tick
  mend:     { clear: 24 },   // a player who `mends` gets broken walls back at dawn, except where a rival stands this close
  gate:     { radius: 132, segments: 20 },
  river:    { on: true, width: 64 },
  bridge:   { on: true, half: 46, wide: 24 },   // dry ground over the river: half its length, half its width
  // Forest: no charging in it, rivals only see who is inside from `spot` away, and the first blow struck within `lurk`
  // seconds of the trees, at someone outside them, is an ambush: an extra die. Then `again` seconds until the next.
  wood:     { on: true, spot: 48, lurk: 3, again: 4 },
  hill:     { on: true, rings: [1, 0.7, 0.4] },    // each contour is a step up: an extra die against anyone on a lower one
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

// ---- the lie of the land ---------------------------------------------------
// Forests and hills are made of circles, [x, y, r]. A bridge is [x, y, ux, uy]: its middle, and the way across.
const WOOD = 1, within = (list, x, y, pad = 0) => { for (const c of list) { const dx = x - c[0], dy = y - c[1], r = c[2] + pad; if (dx * dx + dy * dy < r * r) return true; } return false; };
const height = (s, x, y) => { let n = 0; for (const c of s.hills) { const dx = x - c[0], dy = y - c[1], d = dx * dx + dy * dy; for (const k of RULES.hill.rings) if (d < c[2] * k * c[2] * k) n = Math.max(n, RULES.hill.rings.indexOf(k) + 1); } return n; }; // 0 on the flat
function onBridge(s, x, y) {
  const B = RULES.bridge;
  for (const [bx, by, ux, uy] of s.bridges) { const dx = x - bx, dy = y - by; if (Math.abs(dx * ux + dy * uy) <= B.half && Math.abs(dy * ux - dx * uy) <= B.wide) return true; }
  return false;
}
const inWater = (s, x, y) => s.river.length > 0 && riverDist(s, x, y) < RULES.river.width / 2 && !onBridge(s, x, y);
function fords(s, x1, y1, x2, y2) { // how often a straight walk crosses the river
  let n = 0; const v = s.river;
  for (let i = 1; i < v.length; i++) { const a = v[i - 1], b = v[i];
    if (side(x1, y1, x2, y2, a[0], a[1]) > 0 !== side(x1, y1, x2, y2, b[0], b[1]) > 0 && side(a[0], a[1], b[0], b[1], x1, y1) > 0 !== side(a[0], a[1], b[0], b[1], x2, y2) > 0) n++; }
  return n;
}
// Walk round by a bridge when that is quicker than wading.
function route(s, t) {
  if (!s.bridges.length) return; const n = fords(s, t.x, t.y, t.tx, t.ty); if (n % 2 === 0) return;
  const slow = RULES.river.width * (1 / (s.wade || RULES.troop.wade) - 1), leg = (a, b, c, d) => hyp(c - a, d - b) + fords(s, a, b, c, d) * slow, h = RULES.bridge.half, lane = (t.id % 3 - 1) * 13;
  let best = hyp(t.tx - t.x, t.ty - t.y) + n * slow;
  for (const [x, y, ux, uy] of s.bridges) for (const g of [h, -h]) {
    const ax = x + ux * g, ay = y + uy * g, zx = x - ux * g, zy = y - uy * g, c = leg(t.x, t.y, ax, ay) + 2 * h + leg(zx, zy, t.tx, t.ty);
    if (c < best) { best = c; t.wp = [[ax - uy * lane, ay + ux * lane, 16], [zx - uy * lane, zy + ux * lane, 16]]; }
  }
}
// Can this player not see that troop? Only forests hide anyone.
function hidden(s, t, pid) {
  if (t.land !== WOOD || t.o === pid) return false; const R = RULES.wood.spot;
  for (const u of s.troops) if (u.o === pid) { const dx = u.x - t.x, dy = u.y - t.y; if (dx * dx + dy * dy < R * R) return false; }
  return !s.structs.some(b => b.o === pid && hyp(b.x - t.x, b.y - t.y) < RULES[b.k].attackRadius + 40);
}

// Lookup tables live outside the state so the state stays plain JSON.
const caches = new WeakMap();
const cache = s => { let c = caches.get(s); if (!c) caches.set(s, c = { walls: null, troops: new Map() }); return c; };
const TC = 40, WC = 60, key = (i, j) => i * 4096 + j;
function wallGrid(s) {
  const c = cache(s);
  if (c.walls && c.list === s.walls) return c.walls; // a list swapped for another counts as changed
  c.list = s.walls; const g = c.walls = { cells: new Map(), byId: new Map() };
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
  const g = cache(s).troops, spot = RULES.wood.spot * RULES.wood.spot; let best = null, bd = R * R;
  for (let i = Math.floor((t.x - R) / TC); i <= Math.floor((t.x + R) / TC); i++)
    for (let j = Math.floor((t.y - R) / TC); j <= Math.floor((t.y + R) / TC); j++) {
      const a = g.get(key(i, j)); if (!a) continue;
      for (const e of a) if (e.o !== t.o && !e.dead) {
        const dx = e.x - t.x, dy = e.y - t.y, d = dx * dx + dy * dy; if (d < bd && (e.land !== WOOD || d < spot)) { bd = d; best = e; }
      }
    }
  return best;
}
const BIG = new Set(['take', 'out', 'over', 'day', 'drop', 'open', 'aim', 'boom', 'crown', 'stand']); // never dropped, however busy the moment
const emit = (s, k, o) => { if (s.ev.length < 400 || BIG.has(k)) s.ev.push({ k, ...o }); };

// ---- new game --------------------------------------------------------------
// An empty map with players and nothing else. create() fills it by chance, campaign.js by hand.
function blank({ players: n, w, h, seed = 1, colors = null, human = true }) {
  const s = { v: 1, n: 0, seed, rng: seed | 0, t: 0, day: 0, battle: 0, w, h, next: 1, over: null,
              players: [], troops: [], structs: [], walls: [], river: [], bridges: [], woods: [], hills: [], drops: [], bombs: [], nextDrop: RULES.supply.first, crown: NOBODY, morrow: null, ev: [] };
  for (let i = 0; i < n; i++) s.players.push({
    id: i, color: colors ? colors[i] : i, ai: !(human && i === 0), alive: true,
    inv: { ...RULES.startKit }, offer: null, kills: 0, lost: 0, taken: 0 });
  return s;
}
function create({ players = 4, seed = 1, colors = null, human = true } = {}) {
  const n = players, w = Math.round(1250 + n * 160), h = Math.round(w * 0.74), s = blank({ players, w, h, seed, colors, human });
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
  if (RULES.bridge.on && s.river.length) makeBridges(s);
  if (RULES.hill.on) grow(s, a0, s.hills, () => { const r = 74 + rnd(s) * 20, a = rnd(s) * TAU; return [[0, 0, r], [cos(a) * r * 0.6, sin(a) * r * 0.6, r * 0.78]]; });
  if (RULES.wood.on) for (let k = n < 3 ? 3 : n < 6 ? 2 : 1; k > 0; k--) grow(s, a0, s.woods, () => {
    const r = 40 + rnd(s) * 14, a = rnd(s) * TAU, out = [[0, 0, r]]; for (let i = 0; i < 3; i++) out.push([cos(a + i * 2.1) * r * 0.95, sin(a + i * 2.1) * r * 0.95, r * (0.6 + rnd(s) * 0.3)]); return out; });
  return s;
}
// Bridges sit evenly along the part of the river that is on the map, clear of buildings.
function makeBridges(s) {
  const v = s.river, on = []; for (let i = 1; i < v.length - 1; i++) if (v[i][0] > 70 && v[i][1] > 70 && v[i][0] < s.w - 70 && v[i][1] < s.h - 70) on.push(i);
  const n = s.players.length, want = n < 4 ? 2 : n < 6 ? 3 : 4, shift = (rnd(s) - 0.5) * 0.12;
  for (let k = 0; k < want; k++) {
    const mid = (k + 0.5) / want + (k * 2 + 1 < want ? shift : k * 2 + 1 > want ? -shift : 0), order = [...on].sort((a, b) => Math.abs(on.indexOf(a) / on.length - mid) - Math.abs(on.indexOf(b) / on.length - mid) || a - b);
    for (const i of order) {
      const [x, y] = v[i], dx = v[i + 1][0] - v[i - 1][0], dy = v[i + 1][1] - v[i - 1][1], l = hyp(dx, dy) || 1;
      if (s.structs.some(b => hyp(b.x - x, b.y - y) < (b.k === 'base' ? RULES.gate.radius + 70 : 100)) || s.bridges.some(b => hyp(b[0] - x, b[1] - y) < 260)) continue;
      s.bridges.push([x, y, -dy / l, dx / l]); break;
    }
  }
}
// One forest or hill for each player, all in the same place as seen from their base, so no seat is favoured.
// The river may be in the way of some: take the layout that fits most of them.
function grow(s, a0, list, shape) {
  const n = s.players.length, cx = s.w / 2, cy = s.h / 2; let best = [];
  for (let tries = 0; tries < 40 && best.length < n; tries++) {
    const turn = rnd(s), far = 0.13 + rnd(s) * 0.3, form = shape(), fits = [];
    for (let i = 0; i < n; i++) {
      const a = a0 + (i + turn) * TAU / n, x = cx + cos(a) * s.w * far, y = cy + sin(a) * s.h * far, c = cos(i * TAU / n), q = sin(i * TAU / n);
      const bits = form.map(([u, v, r]) => [Math.round(x + u * c - v * q), Math.round(y + u * q + v * c), Math.round(r)]);
      if (bits.every(([u, v, r]) => u > r + 18 && v > r + 18 && u < s.w - r - 18 && v < s.h - r - 18
        && (!s.river.length || riverDist(s, u, v) > r + RULES.river.width / 2 + 8) && !s.bridges.some(b => hyp(b[0] - u, b[1] - v) < r + 80)
        && s.structs.every(b => hyp(b.x - u, b.y - v) > r + (b.k === 'base' ? RULES.gate.radius + 34 : list === s.hills ? 0 : RULES[b.k].r + 18))
        && !within(s.woods, u, v, r + 22) && !within(s.hills, u, v, r + 22) && !fits.some(f => within(f, u, v, r + 22)))) fits.push(bits);
    }
    if (fits.length > best.length) best = fits;
  }
  list.push(...best.flat());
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
  const t = { id: s.next++, o, x, y, px: x, py: y, tx: x, ty: y, a: rnd(s) * TAU, moving: false, wp: null, wall: 0, wait: 0, best: 1e9, stuck: 0, run: 0, land: 0, high: 0, lurk: 0 };
  s.troops.push(t); return t;
}

// ---- things players can do ---------------------------------------------------
// Why a building cannot go here, or '' when it can.
function blockedAt(s, pid, k, x, y) {
  const r = RULES[k].r;
  if (k === 'strike') return offMap(s, x, y) ? 'Off the map' : '';
  if (x < r + 16 || y < r + 16 || x > s.w - r - 16 || y > s.h - r - 16) return 'Off the map';
  if (s.river.length && riverDist(s, x, y) < RULES.river.width / 2 + r + 4) return 'Water';
  if (within(s.woods, x, y, r - 6)) return 'Trees are in the way';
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
  p.inv[k]--;
  if (k === 'strike') { const m = { id: s.next++, o: pid, x, y, at: s.t + RULES.strike.delay }; s.bombs.push(m); emit(s, 'aim', { x, y, o: pid }); return m; }
  const b = addStruct(s, k, pid, x, y); emit(s, 'build', { x, y, o: pid }); return b;
}
function placeWall(s, pid, seg) {
  const p = s.players[pid];
  if (!p.alive || p.inv.wall < 1 || wallBlockedAt(s, pid, seg)) return null;
  p.inv.wall--; return addWall(s, pid, seg.x1, seg.y1, seg.x2, seg.y2);
}
const offMap = (s, x, y) => x < 0 || y < 0 || x > s.w || y > s.h;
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
    t.moving = true; t.wp = null; t.best = 1e9; t.stuck = 0; t.wait = 0; route(s, t);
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
  if (k === 'go' && num(v[0], v[1]) && !offMap(s, v[0], v[1])) return order(s, pid, v[2] === '*' ? s.troops.filter(t => t.o === pid).map(t => t.id) : unpack(v[2]), v[0], v[1]);
  if (k === 'put' && (v[0] === 'barracks' || v[0] === 'castle' || v[0] === 'strike') && num(v[1], v[2])) return place(s, pid, v[0], v[1], v[2]);
  if (k === 'wall' && Array.isArray(v[0])) { for (const w of v[0].slice(0, 60)) if (Array.isArray(w) && w.length === 4 && num(...w) && hyp(w[2] - w[0], w[3] - w[1]) < RULES.wall.length * 1.1 && hyp(w[2] - w[0], w[3] - w[1]) > 8) placeWall(s, pid, { x1: w[0], y1: w[1], x2: w[2], y2: w[3] }); return true; }
  if (k === 'pick' && (v[0] === 0 || v[0] === 1)) return choose(s, pid, v[0]);
  return null;
}
// Troop ids as base-36 gaps: a few hundred fit in one small message.
const pack = ids => { let p = 0; return [...ids].sort((a, b) => a - b).map(i => { const d = i - p; p = i; return d.toString(36); }).join('.'); };
const unpack = t => { let p = 0; return typeof t === 'string' ? t.slice(0, 4000).split('.').map(x => p += parseInt(x, 36) || 0) : []; };
// A short fingerprint of a state, to notice if two players ever drift apart.
const KINDS = ['barracks', 'castle', 'wall', 'strike'];
function mark(s) { let h = s.rng ^ s.n; const f = v => { h = Math.imul(h ^ Math.round(v * 1000), 16777619); }; for (const t of s.troops) { f(t.x); f(t.y); f(t.o); f(t.lurk || 0); } for (const w of s.walls) f(w.hp); for (const b of s.structs) { f(b.o); f(b.cap); } for (const d of s.drops) { f(d.x); f(d.cap); } for (const l of [s.woods, s.hills, s.bridges]) for (const c of l) for (const v of c) f(v); f(s.crown); for (const k of s.morrow || []) f(KINDS.indexOf(k)); for (const p of s.players) { f(p.stand ? 1 : 0); f(p.rubble?.length || 0); } return h >>> 0; }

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
  if (s.battle >= RULES.battleTick) { s.battle -= RULES.battleTick; gridTroops(s); battle(s); gridTroops(s); rally(s); }
  capture(s, dt);
  if (s.over === null) { supply(s, dt); bombs(s); if (s.n % 30 === 0) fortunes(s); }
}
// Two things to choose between at dawn. Everyone gets the same two, and s.morrow holds the next day's so they can plan.
function deal(s) {
  const pool = ['barracks', 'castle', 'wall']; pool.splice(Math.floor(rnd(s) * 3), 1); if (rnd(s) < 0.25) pool[Math.floor(rnd(s) * 2)] = 'strike'; return pool;
}
function morning(s) {
  const pair = s.morrow || deal(s); s.morrow = deal(s); // nothing was announced before the first dawn, or in an older save
  for (const p of s.players) if (p.alive) {
    p.inv.wall += RULES.dailyWalls; p.offer = [...pair];
    if (p.stand) mendGate(s, p.id);
    if (p.mends) mend(s, p);
  }
  emit(s, 'day', { day: s.day });
}
// Whoever mends keeps the plan of every wall they lose, and has it back at dawn. Standing in the gap prevents it.
const fell = (s, w) => { const p = s.players[w.o]; if (p?.mends) (p.rubble ||= []).push([w.x1, w.y1, w.x2, w.y2]); };
function mend(s, p) {
  let n = 0; for (const w of s.walls) if (w.o === p.id) w.hp = RULES.wall.hp;
  p.rubble = (p.rubble || []).filter(([x1, y1, x2, y2]) => {
    if (s.troops.some(t => t.o !== p.id && segDist(t.x, t.y, x1, y1, x2, y2) < RULES.mend.clear)) return true;
    if (!wallBlockedAt(s, p.id, { x1, y1, x2, y2 })) { addWall(s, p.id, x1, y1, x2, y2); n++; } return false; });
  if (n) emit(s, 'mend', { o: p.id, n });
}
function spawn(s, dt) {
  const count = s.players.map(() => 0); for (const t of s.troops) count[t.o]++;
  const room = s.players.map(p => housing(s, p.id));
  for (const b of s.structs) {
    const R = RULES[b.k]; if (b.o < 0 || !R.spawnHours || count[b.o] >= room[b.o]) continue;
    b.spawn += dt / (R.spawnHours * HOUR) * (s.players[b.o].pace || 1); // campaign rivals train to a pace
    if (b.spawn >= 1) {
      b.spawn -= 1; count[b.o]++;
      const a = rnd(s) * TAU, r = R.r + 14 + rnd(s) * 18, t = addTroop(s, b.o, b.x + cos(a) * R.r * 0.6, b.y + sin(a) * R.r * 0.6);
      t.tx = b.x + cos(a) * r; t.ty = b.y + sin(a) * r; t.a = a;
      emit(s, 'spawn', { id: b.id });
    }
  }
}
function nearestOn(w, x, y) { const dx = w.x2 - w.x1, dy = w.y2 - w.y1, k = Math.max(0, Math.min(1, ((x - w.x1) * dx + (y - w.y1) * dy) / (dx * dx + dy * dy || 1))); return [w.x1 + dx * k, w.y1 + dy * k]; }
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
    if (t.moving && !t.wp && !t.wall && !(t.wait > 0) && (s.n + t.id) % 45 === 0 && !inWater(s, t.x, t.y)) route(s, t); // put off their way by a wall or a fight
    t.px = t.x; t.py = t.y; t.wall = 0; if (t.wait > 0) t.wait -= dt;
    t.land = within(s.woods, t.x, t.y) ? WOOD : 0; t.high = height(s, t.x, t.y);
    t.lurk = t.lurk < 0 ? Math.min(0, t.lurk + dt) : t.land === WOOD ? RULES.wood.lurk : Math.max(0, (t.lurk || 0) - dt);
    // Idle troops look further afield, but only a few times a second.
    const foe = nearestEnemy(s, t, t.moving || (!t.alert && (s.n + t.id) % 6) ? T.contact : T.sight);
    if (!t.moving) t.alert = foe ? 1 : 0;
    const fd = foe ? hyp(foe.x - t.x, foe.y - t.y) : 1e9;
    let gx = t.tx, gy = t.ty, go = t.moving;
    if (fd < T.contact) { // turn to face them, which takes a moment
      go = false; let da = atan2(foe.y - t.y, foe.x - t.x) - t.a; da -= TAU * Math.round(da / TAU); const q = T.turn * dt; t.a += Math.max(-q, Math.min(q, da)); }
    else if (!t.moving) {
      if (foe && hyp(foe.x - t.tx, foe.y - t.ty) < (t.aid ? T.help : T.leash)) { gx = foe.x; gy = foe.y; go = true; }
      else if (t.aid) { [gx, gy] = t.aid; go = true; }
      else if (t.raze && wallGrid(s).byId.has(t.raze)) { const w = wallGrid(s).byId.get(t.raze); [gx, gy] = nearestOn(w, t.x, t.y); go = hyp(gx - t.x, gy - t.y) > 13; }
      else go = hyp(gx - t.x, gy - t.y) > 14;
    } else if (t.wp) {
      if (hyp(t.wp[0][0] - t.x, t.wp[0][1] - t.y) < (t.wp[0][2] || 5)) { t.wp.length > 1 ? t.wp.shift() : t.wp = null; t.best = 1e9; t.stuck = 0; }
      if (t.wp) [gx, gy] = t.wp[0];
    }
    let vx = 0, vy = 0;
    if (!go && fd >= T.contact) t.run = 0;
    if (go) {
      const d = hyp(gx - t.x, gy - t.y);
      if (t.moving && !t.wp && d < 4) { t.moving = false; }
      else if (d > 0.01) {
        const wet = inWater(s, t.x, t.y), v = T.speed * (wet ? s.wade || T.wade : 1) * (s.players[t.o].rush > s.t ? RULES.supply.rushSpeed : 1), m = Math.min(v * dt, d);
        t.run = wet || t.land === WOOD ? 0 : Math.min(RULES.charge.run * RULES.charge.clashes, (t.run || 0) + m);
        vx = (gx - t.x) / d * m; vy = (gy - t.y) / d * m;
        const na = atan2(vy, vx); let da = na - t.a; da -= TAU * Math.round(da / TAU); const q = (t.moving ? 9 : T.turn) * dt; t.a += Math.max(-q, Math.min(q, da));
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
    if (!t.wp) { t.wall = w.id; t.stuck = 0; t.run = 0; }
  }
}
const charging = (s, t) => t.run >= RULES.charge.run || s.players[t.o].rush > s.t && t.run > 0;
const lurking = t => t.lurk > 0 && t.land !== WOOD; // out of the trees, and about to surprise someone
// Idle troops look after their own: whoever stands closest goes to meet rivals who are at a building,
// a wall or a fight nearby, and walks back to their post when it is over. With no trouble about, they
// pull down rival walls within reach. Orders always come first.
function rally(s) {
  const T = RULES.troop, busy = t => s.structs.some(b => b.capBy === t.o && hyp(b.x - t.x, b.y - t.y) < RULES[b.k].attackRadius) || s.drops.some(d => d.capBy === t.o && hyp(d.x - t.x, d.y - t.y) < RULES.supply.r);
  const idle = s.players.map(() => []), foes = s.players.map(() => []);
  for (const t of s.troops) { t.aid = null; if (!t.moving) idle[t.o].push(t); }
  for (const e of s.troops) {
    const upset = new Set(), byId = wallGrid(s).byId, w = e.wall && byId.get(e.wall) || !e.moving && e.raze && byId.get(e.raze); if (w && (e.wall || segDist(e.x, e.y, w.x1, w.y1, w.x2, w.y2) < 17)) upset.add(w.o);
    for (const b of s.structs) if (b.o >= 0 && b.o !== e.o && hyp(b.x - e.x, b.y - e.y) < RULES[b.k].attackRadius + 40) upset.add(b.o);
    const n = nearestEnemy(s, e, T.contact * 1.5); if (n) upset.add(n.o);
    for (const o of upset) foes[o].push(e);
  }
  for (const p of s.players) {
    const walls = s.walls.filter(w => w.o !== p.id); if (!foes[p.id].length && !walls.length) { for (const t of idle[p.id]) t.raze = 0; continue; }
    const free = idle[p.id].filter(t => busy(t) ? t.raze = 0 : true);
    for (const e of foes[p.id]) for (let k = 0; k < T.helpers; k++) {
      let best = null, bd = 1e9; for (const t of free) if (!t.aid && hyp(t.tx - e.x, t.ty - e.y) < T.help) { const d = hyp(t.x - e.x, t.y - e.y); if (d < bd) { bd = d; best = t; } }
      if (!best) break; best.aid = [e.x, e.y];
    }
    for (const t of free) if (t.aid) t.raze = 0; else if (!(t.raze && wallGrid(s).byId.has(t.raze))) {
      let d = T.raze; t.raze = 0; // the wall nearest to where they stand, as long as it is near their post
      for (const w of walls) if (Math.abs(w.x1 - t.tx) < T.raze + 45 && Math.abs(w.y1 - t.ty) < T.raze + 45 && segDist(t.tx, t.ty, w.x1, w.y1, w.x2, w.y2) < T.raze) { const q = segDist(t.x, t.y, w.x1, w.y1, w.x2, w.y2); if (q < d) { d = q; t.raze = w.id; } }
    }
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
      // Risk dice: high roll wins. A castle, high ground, a charge or ambush, a flank and a last stand each add a die, and the best one counts.
      // On a tie a flank wins; failing that, the side holding its ground, unless it is being charged; if both or neither are, nothing happens.
      const d = hyp(e.x - t.x, e.y - t.y) || 1, ux = (e.x - t.x) / d, uy = (e.y - t.y) / d;
      const ran = (u, v) => charging(s, u) || u.lurk > 0 && v.land !== WOOD, up = (u, v) => (u.high || 0) > (v.high || 0), back = (v, side) => (cos(v.a) * ux + sin(v.a) * uy) * side < RULES.flank.side;
      const ct = ran(t, e), ce = ran(e, t), ft = back(e, -1), fe = back(t, 1), ta = ct + ft + up(t, e), eb = ce + fe + up(e, t);
      const roll = (u, extra) => { let r = d6(s); for (let i = Math.min(RULES.mostDice, 1 + extra + inCastle(s, u) + atBay(s, u)); i > 1; i--) r = Math.max(r, d6(s)); return r; };
      const a = roll(t, ta), b = roll(e, eb); for (const u of [t, e]) { u.run = Math.max(0, u.run - RULES.charge.run); if (u.lurk > 0) u.lurk = -RULES.wood.again; }
      const dead = a > b ? e : b > a ? t : ft !== fe ? (ft ? e : t) : ct || ce || t.moving === e.moving ? null : t.moving ? t : e;
      emit(s, 'duel', { x: (t.x + e.x) / 2, y: (t.y + e.y) / 2, a: [t.o, a, ta, t.id], b: [e.o, b, eb, e.id], ux, uy, w: dead ? (dead === t ? 1 : 0) : -1 });
      if (dead) {
        const win = dead === t ? e : t; dead.dead = died = true; s.players[win.o].kills++; s.players[dead.o].lost++;
        emit(s, 'die', { x: dead.x, y: dead.y, o: dead.o });
      }
      continue;
    }
    let w = t.wall && wg.byId.get(t.wall);
    if (!w && !t.moving) w = wallsNear(s, t.x, t.y).find(v => v.o !== t.o && segDist(t.x, t.y, v.x1, v.y1, v.x2, v.y2) < 17);
    if (w && w.hp > 0 && (t.moving || (Math.floor(s.n / 15) + t.id) % RULES.troop.slack === 0)) {
      w.hp--; emit(s, 'hit', { x: t.x, y: t.y, o: w.o, id: w.id, by: t.id });
      if (w.hp <= 0) { broke = true; fell(s, w); emit(s, 'break', { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2, o: w.o }); }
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
    const prize = was >= 0 && was === s.crown ? RULES.crown[b.k] : 0;
    for (let i = 0; i < prize; i++) { const a = i * 2.39996, r = R.r + 12 + Math.sqrt(i) * 9; addTroop(s, now, Math.max(8, Math.min(s.w - 8, b.x + cos(a) * r)), Math.max(8, Math.min(s.h - 8, b.y + sin(a) * r))); }
    emit(s, 'take', { id: b.id, x: b.x, y: b.y, o: now, was, b: b.k, prize });
    if (b.k === 'base' && was >= 0 && !s.structs.some(q => q.k === 'base' && q.o === was)) return knockOut(s, was, now, b);
  }
}
// ---- the crown and the last stand ---------------------------------------------
const atBay = (s, t) => !!s.players[t.o].stand && s.structs.some(b => b.k === 'base' && b.o === t.o && hyp(b.x - t.x, b.y - t.y) < RULES.stand.aura);
function fortunes(s) {
  if (s.scripted) return; // the tutorial hands these out itself
  const might = s.players.map(p => p.alive ? strength(s, p.id) : 0), top = Math.max(...might), C = RULES.crown, S = RULES.stand;
  const o = might.indexOf(top), next = Math.max(...might.filter((_, i) => i !== o)), many = s.players.filter(p => p.alive).length > 2;
  const now = !C.on || !many || s.t < C.from ? NOBODY : top >= next * (o === s.crown ? C.keep : C.lead) ? o : NOBODY;
  if (now !== s.crown) { const was = s.crown; s.crown = now; emit(s, 'crown', { o: now, was }); }
  for (const p of s.players) {
    const last = p.alive && S.on && s.structs.reduce((n, b) => n + (b.k === 'base' && b.o === p.id), 0) === 1;
    if (!last || might[p.id] >= top * S.until) p.stood = 0;
    const v = last && might[p.id] < top * (p.stand ? S.until : S.under) && (!p.stood || s.t - p.stood < S.days * RULES.daySeconds);
    if (v !== !!p.stand) { p.stand = v; if (v) p.stood = s.t; const b = s.structs.find(q => q.k === 'base' && q.o === p.id); if (p.alive) emit(s, 'stand', { o: p.id, on: v, x: b.x, y: b.y }); }
  }
}
function mendGate(s, o) {
  const b = s.structs.find(q => q.k === 'base' && q.o === o), G = RULES.gate; if (!b) return;
  for (let k = 0; k < G.segments; k++) {
    const p = k * TAU / G.segments, q = (k + 1) * TAU / G.segments, w = { x1: b.x + cos(p) * G.radius, y1: b.y + sin(p) * G.radius, x2: b.x + cos(q) * G.radius, y2: b.y + sin(q) * G.radius };
    const old = s.walls.find(v => v.o === o && hyp((v.x1 + v.x2 - w.x1 - w.x2) / 2, (v.y1 + v.y2 - w.y1 - w.y2) / 2) < 6);
    if (old) old.hp = RULES.wall.hp;
    else if (!wallBlockedAt(s, o, w) && !s.troops.some(t => t.o !== o && segDist(t.x, t.y, w.x1, w.y1, w.x2, w.y2) < 16)) addWall(s, o, w.x1, w.y1, w.x2, w.y2);
  }
}
// ---- supply drops and airstrikes -----------------------------------------------
const CRATES = ['reinforce', 'strike', 'rush', 'turncoat'];
const strength = (s, pid) => troopCount(s, pid) + 8 * s.structs.reduce((n, b) => n + (b.o === pid), 0);
function supply(s, dt) {
  const R = RULES.supply, live = s.players.filter(p => p.alive); if (!R.on) return;
  if (s.t >= s.nextDrop) {
    const spot = s.drops.length < Math.max(1, Math.round(live.length / 3)) && dropSpot(s, live);
    if (spot) { // the four kinds come round in turn, shuffled
      if (!s.crates?.length) { s.crates = [...CRATES]; for (let i = 3; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [s.crates[i], s.crates[j]] = [s.crates[j], s.crates[i]]; } }
      const d = { id: s.next++, k: s.crates.pop(), x: spot[0], y: spot[1], at: s.t + R.fall, capBy: NOBODY, cap: 0 }; s.drops.push(d); emit(s, 'drop', { x: d.x, y: d.y, kind: d.k });
      s.nextDrop = s.t + R.every * Math.max(0.6, Math.min(1.3, 4 / live.length)) * (0.8 + rnd(s) * 0.4);
    } else s.nextDrop = s.t + 2;
  }
  for (const d of s.drops) {
    if (s.t < d.at) continue; if (s.t > d.at + R.life && d.capBy < 0 && !(d.own >= 0)) { d.gone = true; continue; }
    let who = NOBODY, mixed = false;
    for (const t of s.troops) if (hyp(t.x - d.x, t.y - d.y) < R.r) { if (who < 0) who = t.o; else if (who !== t.o) { mixed = true; break; } }
    d.mixed = mixed; if (mixed) continue; // a fight stops the clock
    if (who === d.own) who = NOBODY; // somebody's hoard: they guard it, and leave it shut
    if (who !== d.capBy) { d.capBy = who; d.cap = 0; }
    if (who >= 0 && (d.cap += dt / R.open * (s.players[who].quick ? R.quick : 1)) >= 1) { d.gone = true; openCrate(s, d, who); }
  }
  s.drops = s.drops.filter(d => !d.gone);
}
// Somewhere two players can reach about equally well, leaning away from whoever is winning.
function dropSpot(s, live) {
  const power = live.map(p => strength(s, p.id)), top = live[power.indexOf(Math.max(...power))].id, low = live[power.indexOf(Math.min(...power))].id;
  let best = null, score = 1e9;
  for (let i = 0; i < 60; i++) {
    const x = 90 + rnd(s) * (s.w - 180), y = 90 + rnd(s) * (s.h - 180), luck = rnd(s) * 0.15;
    if (s.river.length && riverDist(s, x, y) < RULES.river.width / 2 + 30 || within(s.woods, x, y, 30)) continue;
    if (s.structs.some(b => hyp(b.x - x, b.y - y) < (b.k === 'base' ? RULES.gate.radius + 80 : 105))) continue;
    if (s.walls.some(w => segDist(x, y, w.x1, w.y1, w.x2, w.y2) < 45) || s.drops.some(d => hyp(d.x - x, d.y - y) < 400)) continue;
    const near = live.map(p => [Math.min(...s.structs.filter(b => b.o === p.id && b.k === 'base').map(b => hyp(b.x - x, b.y - y))), p.id]).sort((a, b) => a[0] - b[0]);
    const q = (near[1][0] - near[0][0]) / near[1][0] + luck + (near[0][1] === top ? 0.3 : 0) - (near[0][1] === low ? 0.25 : near[1][1] === low ? 0.1 : 0);
    if (q < score) { score = q; best = [Math.round(x), Math.round(y)]; }
  }
  return best;
}
function openCrate(s, d, o) {
  const R = RULES.supply, p = s.players[o]; let n = 0, from = NOBODY; p.opened = (p.opened || 0) + 1;
  if (d.k === 'reinforce') for (const most = Math.max(...s.players.map(q => troopCount(s, q.id))), all = Math.max(R.reinforce[0], Math.min(R.reinforce[1], Math.round((most - troopCount(s, o)) / 3))); n < all; n++) { // more for whoever is further behind
    const a = n * 2.39996, r = 12 + Math.sqrt(n) * 11; addTroop(s, o, d.x + cos(a) * r, d.y + sin(a) * r); }
  else if (d.k === 'strike') p.inv.strike = (p.inv.strike || 0) + 1;
  else if (d.k === 'rush') p.rush = s.t + R.rush;
  else { // a squad of the strongest rival's troops, the nearest ones, changes sides where it stands
    const foe = s.players.filter(q => q.alive && q.id !== o).sort((a, b) => strength(s, b.id) - strength(s, a.id) || a.id - b.id)[0];
    const squad = s.troops.filter(t => t.o === foe.id).sort((a, b) => hyp(a.x - d.x, a.y - d.y) - hyp(b.x - d.x, b.y - d.y) || a.id - b.id);
    from = foe.id;
    for (const t of squad.slice(0, Math.min(R.turncoat, Math.ceil(squad.length / 2)))) { n++; t.o = o; t.moving = false; t.wp = null; t.tx = t.x; t.ty = t.y; t.run = 0; emit(s, 'turn', { x: t.x, y: t.y, o }); }
  }
  emit(s, 'open', { x: d.x, y: d.y, o, kind: d.k, n, from });
}
function bombs(s) {
  const R = RULES.strike; let hit = false;
  for (const m of s.bombs) if (s.t >= m.at) {
    m.gone = hit = true; emit(s, 'boom', { x: m.x, y: m.y, o: m.o });
    for (const t of s.troops) if (hyp(t.x - m.x, t.y - m.y) < R.r && d6(s) <= R.dies) { t.dead = true; s.players[t.o].lost++; if (t.o !== m.o) s.players[m.o].kills++; emit(s, 'die', { x: t.x, y: t.y, o: t.o }); }
    for (const w of s.walls) if (segDist(m.x, m.y, w.x1, w.y1, w.x2, w.y2) < R.r) { const up = w.hp > 0; w.hp -= R.wall; if (up && w.hp <= 0) { fell(s, w); emit(s, 'break', { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2, o: w.o }); } }
  }
  if (hit) { s.bombs = s.bombs.filter(m => !m.gone); s.troops = s.troops.filter(t => !t.dead); s.walls = s.walls.filter(w => w.hp > 0); cache(s).walls = null; }
}
// Losing your last base ends you: outposts go grey for anyone to take, walls fall, troops scatter.
function knockOut(s, who, by, at) {
  const p = s.players[who]; p.alive = p.stand = false; if (s.crown === who) s.crown = NOBODY; p.offer = null; p.rubble = []; p.inv = { barracks: 0, castle: 0, wall: 0, strike: 0 };
  for (const b of s.structs) { if (b.o === who) { b.o = NOBODY; b.spawn = 0; } if (b.capBy === who) { b.capBy = NOBODY; b.cap = 0; } if (b.capBy === b.o) { b.capBy = NOBODY; b.cap = 0; } }
  for (const t of s.troops) if (t.o === who) emit(s, 'die', { x: t.x, y: t.y, o: who });
  s.troops = s.troops.filter(t => t.o !== who);
  s.walls = s.walls.filter(w => w.o !== who); cache(s).walls = null;
  emit(s, 'out', { who, by, x: at.x, y: at.y });
  const left = s.players.filter(q => q.alive); if (left.length === 1) { s.over = left[0].id; emit(s, 'over', { who: s.over }); }
}

// Wars saved before drops, or forests and hills, existed
function fit(s) { s.woods ||= []; s.hills ||= []; s.bridges ||= []; s.drops ||= []; s.bombs ||= []; s.nextDrop ??= s.t + RULES.supply.first; s.crown ??= NOBODY; s.morrow ??= null; for (const p of s.players) { p.inv.strike ||= 0; p.rubble ||= []; } return s; }

const Sim = { fit, WOOD, height, onBridge, inWater, hidden, lurking, charging, mendGate, RULES, HOUR, DAYS, NOBODY, blank, addStruct, addWall, addTroop, create, step, order, place, placeWall, choose, apply, pack, unpack, mark, sin, cos, atan2, blockedAt, wallBlockedAt, offMap, structAt,
              housing, troopCount, strength, riverDist, segDist, cross, rnd };
if (typeof module !== 'undefined') module.exports = Sim; else root.Sim = Sim;
})(typeof self !== 'undefined' ? self : globalThis);
globalThis.build?.('d48a87d0'); // written by test/stamp.js
