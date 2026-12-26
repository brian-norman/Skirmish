'use strict';
// The campaign: rivals with a character, and maps made by hand. A mission is an ordinary solo war with s.mission set.
// Its progress lives there as plain data, so saving works; the functions here are found again by its id.
(root => {
const Sim = typeof module !== 'undefined' ? require('./sim.js') : root.Sim;
const { RULES, sin, cos, atan2 } = Sim, hyp = (x, y) => Math.sqrt(x * x + y * y), TAU = Math.PI * 2, DAY = RULES.daySeconds;
const ME = 0, FOE = 1;

const RIVALS = {
  mason: { name: 'The Mason', short: 'Mason', colors: [6, 1], // the second is for a player who has taken the first
    about: 'Patient, exact, and proud of every wall. What you break by day stands again at dawn. The Mason musters at nine, marches at noon, and has never once been late.',
    gift: 'mends', prize: 'You learned to build like the Mason: in campaign missions, your broken walls now stand again at dawn.' },
};
// How many the rival starts with and sends, and how fast they train more
const PUSH = { easy: 0.7, normal: 1, hard: 1.3 };

// ---- laying out a map ---------------------------------------------------------
const crowd = (s, o, n, x, y) => { for (let i = 0; i < n; i++) { const r = 14 + Math.sqrt(i) * 11, a = i * 2.39996; Sim.addTroop(s, o, x + cos(a) * r, y + sin(a) * r); } };
// Wall pieces along part of a circle. Angles in degrees: 0 is east, 90 is south.
function arc(cx, cy, r, from, to) {
  const n = Math.round((to - from) / 360 * TAU * r / 39), at = i => { const a = (from + (to - from) * i / n) * TAU / 360; return [cx + cos(a) * r, cy + sin(a) * r]; };
  return Array.from({ length: n }, (_, i) => { const [x1, y1] = at(i), [x2, y2] = at(i + 1); return { x1, y1, x2, y2 }; });
}
const wall = (s, o, segs) => { for (const w of segs) Sim.addWall(s, o, w.x1, w.y1, w.x2, w.y2); };
const grove = (x, y, r) => [[x, y, r], [x + r * 0.9, y + r * 0.35, r * 0.75], [x - r * 0.85, y + r * 0.45, r * 0.7], [x + r * 0.1, y - r * 0.85, r * 0.65]].map(c => c.map(Math.round));
function start(id, w, h, color, seed, push) {
  const M = MISSIONS.find(m => m.id === id), R = RIVALS[M.rival];
  const s = Sim.blank({ players: 2, w, h, seed, colors: [color, R.colors.find(c => c !== color)] });
  s.scripted = true; s.nextDrop = 1e9; s.mission = { id, said: [] };
  Object.assign(s.players[FOE], { mind: M.rival, mends: true, pace: push, name: R.name, short: R.short });
  return s;
}
const base = (s, o, x, y, n) => { Sim.addStruct(s, 'base', o, x, y); wall(s, o, arc(x, y, RULES.gate.radius, 0, 360)); crowd(s, o, n, x, y); };

// ---- what a rival does by the script -------------------------------------------
const hour = s => s.t / DAY % 1 * 24, count = (s, o, x, y, r) => s.troops.reduce((n, t) => n + (t.o === o && hyp(t.x - x, t.y - y) < r), 0);
const home = s => s.structs.find(b => b.k === 'base' && b.o === FOE);
const say = (s, text, o = FOE, big = false) => s.ev.push({ k: 'say', text, o, big });
const once = (s, key, f) => { const M = s.mission; if (!M.said.includes(key)) { M.said.push(key); f(); } };
// The Mason keeps hours: gather at nine, march at noon. `where` says how many, where to and where to meet, or nothing today.
function raid(s, where) {
  const M = s.mission, h = hour(s);
  if (h >= 9 && h < 12 && M.muster !== s.day) {
    M.muster = s.day; const w = where(); M.band = []; if (!w) return;
    const h0 = home(s); if (!h0) return;
    const idle = s.troops.filter(t => t.o === FOE && !t.moving && hyp(t.x - w.x, t.y - w.y) > 170 && !(w.keep || []).some(([x, y, r]) => hyp(t.x - x, t.y - y) < r)).sort((a, b) => hyp(a.x - h0.x, a.y - h0.y) - hyp(b.x - h0.x, b.y - h0.y) || a.id - b.id);
    M.band = idle.slice(0, Math.max(0, Math.min(Math.round(w.n), idle.length - (w.home || 6)))).map(t => t.id); // someone always stays at home
    if (M.band.length) { Sim.order(s, FOE, M.band, ...w.meet); M.off = [w.x, w.y, w.x2 ?? w.x, w.y2 ?? w.y]; }
  }
  if (h >= 12 && M.band?.length && M.muster === s.day) {
    const [x, y, x2, y2] = M.off, half = x2 === x && y2 === y ? M.band.length : Math.ceil(M.band.length * 0.6);
    Sim.order(s, FOE, M.band.slice(0, half), x, y); Sim.order(s, FOE, M.band.slice(half), x2, y2); M.band = [];
  }
}
// One piece of wall a second, while the ground is theirs
function raise(s, segs) {
  if (s.n % 30) return; const p = s.players[FOE], had = p.inv.wall;
  for (const w of segs) { p.inv.wall = 1; if (Sim.placeWall(s, FOE, w)) break; } p.inv.wall = had;
}
const end = (s, won, why) => { if (s.over !== null) return; s.mission.why = why; s.over = won ? ME : FOE; s.ev.push({ k: 'over', who: s.over }); };
const owns = (s, o, [x, y]) => s.structs.some(b => b.o === o && b.x === x && b.y === y);
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`, left = d => d < 1 ? 'less than a day' : plural(Math.ceil(d), 'day');

// ---- the missions ---------------------------------------------------------------
const HILL = [800, 550], HOLD = 4, TOWER = 3, top = arc(...HILL, 128, 115, 245);
const NEAR = [700, 525], FAR = [1015, 525], DAWN = 6;
const KEEP = [1480, 540];
const MISSIONS = [
  { id: 'hill', rival: 'mason', name: 'The high ground', task: `Hold the hilltop for ${HOLD} days`,
    brief: `The Mason has found a fine hill for a watchtower, and it looks straight down on your base. Take the top and hold it for ${HOLD} days. If the Mason's crew gets ${TOWER} clear days up there, the tower stands and the valley is theirs.`,
    hint: 'Their wall only faces you. Walk round it.', quote: 'A good hill. It only wants a wall.',
    build(color, seed, push) {
      const s = start('hill', 1600, 1100, color, seed, push); s.hills = [[...HILL, 168], [905, 625, 105]]; s.woods = [...grove(600, 270, 50), ...grove(990, 860, 50)];
      base(s, ME, 240, 640, 14); base(s, FOE, 1370, 440, 16 * push); crowd(s, FOE, 9 * push, ...HILL); wall(s, FOE, top.slice(0, -2));
      for (const [o, x, y] of [[-1, 440, 280], [-1, 520, 890], [FOE, 1130, 230], [FOE, 1160, 800]]) Sim.addStruct(s, 'barracks', o, x, y);
      Object.assign(s.mission, { held: 0, built: 0, zone: { x: HILL[0], y: HILL[1], r: 92 } }); return s;
    },
    step(s, dt, push) {
      const M = s.mission, z = M.zone, mine = count(s, ME, z.x, z.y, z.r), theirs = count(s, FOE, z.x, z.y, z.r), was = M.held;
      z.who = mine && !theirs ? ME : theirs && !mine ? FOE : -1; z.mixed = mine > 0 && theirs > 0;
      if (z.who === ME) M.held += dt / DAY; else if (z.who === FOE) { M.built += dt / DAY; raise(s, top); }
      z.k = z.who === FOE ? M.built / TOWER : M.held / HOLD;
      if (z.who === ME) once(s, 'taken', () => say(s, 'The top is yours. Now keep it', ME));
      if (M.held >= HOLD / 2 && was < HOLD / 2) say(s, 'Mason: “Two sides to every hill.”');
      if (M.built > TOWER * 0.6) once(s, 'tower', () => say(s, 'The tower is more than half built. Get them off that hill'));
      if (s.day === 3 && hour(s) > 4) once(s, 'crate', () => { const d = { id: s.next++, k: 'reinforce', x: 640, y: 830, at: s.t + RULES.supply.fall, capBy: -1, cap: 0 }; s.drops.push(d); s.ev.push({ k: 'drop', x: d.x, y: d.y, kind: d.k }); });
      // Later marches split, and the second half comes up the other side
      raid(s, () => ({ n: (8 + s.day * 8) * push, x: z.x, y: z.y, x2: s.day > 2 ? 520 : z.x, y2: s.day > 2 ? 890 : z.y, meet: [1150, 540] }));
      if (M.held >= HOLD) end(s, true); else if (M.built >= TOWER) { Sim.addStruct(s, 'castle', FOE, ...HILL); end(s, false, 'The watchtower is finished, and the Mason can see everything you do.'); }
    },
    goal: s => ({ text: `Hold the hilltop: ${Math.min(HOLD, s.mission.held).toFixed(1)} of ${HOLD} days`, k: s.mission.held / HOLD, foe: s.mission.built / TOWER, foeText: 'Mason\'s tower' }),
    marks: s => s.mission.said.includes('taken') ? [] : [{ at: HILL, r: 92 }], look: HILL,
    won: 'The Mason packs up the plans and walks home. “It was only the first drawing,” they say.' },

  { id: 'bridge', rival: 'mason', name: 'Before dawn', task: 'Take both ends of the bridge before Sunday',
    brief: 'The river is in flood and nobody can wade it. The Mason holds the stone bridge at both ends, and means to pull it down at dawn on Sunday. Take both ends before then, and hold them at the same time.',
    hint: 'The Mason forgot the old footbridge up north. Woods run most of the way back.', quote: 'I built it. I may take it down again.',
    build(color, seed, push) {
      const s = start('bridge', 1700, 1050, color, seed, push); s.wade = 0.1; s.river = [[835, -80], [850, 60], [862, 200], [872, 360], [860, 525], [846, 690], [862, 860], [880, 1000], [890, 1140]];
      s.bridges = [[860, 525, 1, 0], [854, 105, 1, 0]]; s.hills = [[1090, 790, 95], [420, 520, 80]]; s.woods = [...grove(1040, 230, 58), ...grove(620, 760, 50)];
      base(s, ME, 210, 720, 20); base(s, FOE, 1490, 540, 10 * push);
      Sim.addStruct(s, 'barracks', FOE, ...NEAR); Sim.addStruct(s, 'castle', FOE, ...FAR);
      for (const [o, x, y] of [[-1, 330, 260], [-1, 470, 900]]) Sim.addStruct(s, 'barracks', o, x, y);
      wall(s, FOE, arc(...NEAR, 92, 105, 255)); wall(s, FOE, arc(...FAR, 84, 115, 245)); crowd(s, FOE, 8 * push, ...NEAR); crowd(s, FOE, 11 * push, ...FAR); crowd(s, FOE, 3, 955, 105);
      return s;
    },
    step(s, dt, push) {
      const near = owns(s, ME, NEAR), far = owns(s, ME, FAR);
      if (near) once(s, 'near', () => say(s, 'Mason: “Half a bridge is a pier.”')); if (far) once(s, 'far', () => say(s, 'Mason: “Who left the footbridge standing?”'));
      if (s.day === DAWN - 1) once(s, 'last', () => say(s, 'Saturday. The bridge comes down at dawn', FOE, true));
      raid(s, () => { const [x, y] = near ? NEAR : FAR; return { n: (6 + s.day * 3) * push, x, y, meet: [1230, 540], keep: near || far ? [] : [[...NEAR, 150], [...FAR, 150]] }; });
      if (near && far) end(s, true); else if (s.day >= DAWN) { s.bridges.shift(); end(s, false, 'Dawn on Sunday. The Mason takes out one stone, and the whole bridge follows it into the river.'); }
    },
    goal: s => { const n = owns(s, ME, NEAR) + owns(s, ME, FAR), d = DAWN - s.t / DAY; return { text: `Take both ends of the bridge: ${n} of 2`, k: n / 2, foe: 1 - d / DAWN, foeText: `Bridge falls in ${left(d)}` }; },
    marks: s => [NEAR, FAR].filter(p => !owns(s, ME, p)).map(p => ({ at: p, r: 42 })), look: [860, 525],
    won: 'The bridge stands. The Mason watches you cross it, and quietly counts the stones.' },

  { id: 'keep', rival: 'mason', name: 'The masterpiece', task: 'Take the Mason\'s base',
    brief: 'Two rings of wall on the highest hill in the country, with castles between them. The Mason has worked on it for years. Take the base at its heart. Whatever you break is whole again at dawn, unless your troops are standing in the gap.',
    hint: 'Take the two quarries outside first: they house troops. At noon a good part of the garrison marches out.', quote: 'Come and see it. Please wipe your feet.',
    build(color, seed, push) {
      const s = start('keep', 1900, 1350, color, seed, push); s.nextDrop = DAY * 0.8; s.players[FOE].pace *= 1.4;
      s.hills = [[...KEEP, 255], [1060, 850, 105]]; s.woods = [...grove(1130, 300, 60), ...grove(1500, 960, 55), ...grove(560, 760, 50)];
      base(s, ME, 240, 1080, 20); base(s, FOE, ...KEEP, 30 * push);
      const spot = (a, r) => [Math.round(KEEP[0] + cos(a * TAU / 360) * r), Math.round(KEEP[1] + sin(a * TAU / 360) * r)];
      for (const a of [75, 180, 285]) { Sim.addStruct(s, 'castle', FOE, ...spot(a, 184)); crowd(s, FOE, 6 * push, ...spot(a, 184)); }
      for (const a of [20, 340]) Sim.addStruct(s, 'barracks', FOE, ...spot(a, 184)); wall(s, FOE, arc(...KEEP, 236, 0, 360));
      for (const [x, y, a] of [[960, 520, 180], [1680, 1090, 135]]) { Sim.addStruct(s, 'barracks', FOE, x, y); crowd(s, FOE, 8 * push, x, y); wall(s, FOE, arc(x, y, 88, a - 70, a + 70)); }
      for (const [x, y] of [[300, 640], [640, 1150], [660, 480], [1130, 1130]]) Sim.addStruct(s, 'barracks', -1, x, y);
      Object.assign(s.players[ME].inv, { castle: 1, strike: 1 }); return s;
    },
    step(s, dt, push) {
      const M = s.mission, foe = home(s), mine = s.structs.filter(b => b.o === ME);
      for (const e of s.ev) if (e.k === 'mend') once(s, 'mend', () => say(s, 'Mason: “Good morning. I tidied up.”')); else if (e.k === 'take' && e.o === ME && e.was === FOE && e.b === 'barracks') once(s, 'quarry', () => say(s, 'Mason: “That was good stone.”'));
      if (foe && count(s, ME, ...KEEP, 128) > 5) once(s, 'inside', () => say(s, 'Mason: “Mind the floor!”'));
      // Marches on whatever of yours stands closest
      raid(s, () => { const [b] = [...mine].sort((a, c) => hyp(a.x - KEEP[0], a.y - KEEP[1]) - hyp(c.x - KEEP[0], c.y - KEEP[1])); return b && s.day > 0 && { n: Math.min(44, 8 + s.day * 4) * push, x: b.x, y: b.y, meet: [KEEP[0] - 290, KEEP[1] + 90], home: 32 }; });
    },
    goal: s => { const n = s.walls.reduce((k, w) => k + (w.o === FOE), 0), gone = s.players[FOE].rubble?.length || 0; return { text: 'Take the Mason\'s base', k: s.structs.find(b => b.x === KEEP[0] && b.y === KEEP[1])?.cap || 0, foe: n / Math.max(1, n + gone), foeText: gone ? `Walls: ${gone} down until dawn` : 'Walls: all standing' }; },
    marks: () => [], look: KEEP,
    won: 'The Mason walks the ruins once, then holds out a trowel. “You found the weak joint,” they say. “Nobody ever has.”' },
];

const find = id => MISSIONS.find(m => m.id === id), of = s => find(s.mission.id);
const open = (id, done) => { const i = MISSIONS.findIndex(m => m.id === id); return i === 0 || !!done[MISSIONS[i - 1].id]; };
const next = id => MISSIONS[MISSIONS.findIndex(m => m.id === id) + 1];
// A rival is beaten once their last mission is won, and their rule is yours.
const beaten = (rival, done) => MISSIONS.filter(m => m.rival === rival).every(m => done[m.id]);
function build(id, { color = 0, seed = 1, done = {}, level = 'normal' } = {}) {
  const s = find(id).build(color, seed, PUSH[level] || 1); for (const r in RIVALS) if (beaten(r, done)) s.players[ME][RIVALS[r].gift] = true; return s;
}
// The Mason has no use for other people's buildings: takes them from you, leaves them empty and goes home.
function step(s, dt, level) {
  if (s.over !== null) return; const M = s.mission; M.own ||= s.structs.filter(b => b.o === FOE).map(b => b.id);
  for (const e of [...s.ev]) if (e.k === 'take' && e.o === FOE && !M.own.includes(e.id)) { const b = s.structs.find(q => q.id === e.id); if (b) { b.o = Sim.NOBODY; b.spawn = 0; } if (home(s)) Sim.order(s, FOE, s.troops.filter(t => t.o === FOE && hyp(t.x - e.x, t.y - e.y) < 130).map(t => t.id), home(s).x, home(s).y + 60); once(s, 'shoddy', () => say(s, 'Mason: “Shoddy work. Leave it.”')); }
  of(s).step(s, dt, PUSH[level] || 1);
}
const Campaign = { MISSIONS, RIVALS, build, step, of, open, next, beaten, goal: s => of(s).goal(s), marks: s => of(s).marks(s) };
if (typeof module !== 'undefined') module.exports = Campaign; else root.Campaign = Campaign;
})(typeof self !== 'undefined' ? self : globalThis);
globalThis.build?.('18f9dd95'); // written by test/stamp.js
