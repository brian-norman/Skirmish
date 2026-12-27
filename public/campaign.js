'use strict';
// The campaign: rivals with a character, and maps made by hand. A mission is an ordinary solo war with s.mission set.
// Its progress lives there as plain data, so saving works; the functions here are found again by its id.
(root => {
const Sim = typeof module !== 'undefined' ? require('./sim.js') : root.Sim;
const { RULES, sin, cos, atan2 } = Sim, hyp = (x, y) => Math.sqrt(x * x + y * y), TAU = Math.PI * 2, DAY = RULES.daySeconds;
const ME = 0, FOE = 1;

const RIVALS = {
  magpie: { name: 'The Magpie', short: 'Magpie', colors: [4, 7],
    about: 'Quick, vain, and never where you left them. The Magpie opens crates twice as fast as anyone, helps themselves to whatever you leave unguarded, and runs from a fair fight.',
    gift: 'quick', prize: 'You learned the Magpie\'s trick: in campaign missions, crates now open twice as fast for you.' },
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
  Object.assign(s.players[FOE], { mind: M.rival, [R.gift]: true, pace: push, name: R.name, short: R.short });
  return s;
}
const base = (s, o, x, y, n) => { Sim.addStruct(s, 'base', o, x, y); wall(s, o, arc(x, y, RULES.gate.radius, 0, 360)); crowd(s, o, n, x, y); };

// ---- what a rival does by the script -------------------------------------------
const hour = s => s.t / DAY % 1 * 24, count = (s, o, x, y, r) => s.troops.reduce((n, t) => n + (t.o === o && hyp(t.x - x, t.y - y) < r), 0);
const home = s => s.structs.find(b => b.k === 'base' && b.o === FOE);
// Lines in quotes are the rival speaking, with a face to match: calm, glad or cross
const say = (s, text, o = FOE, big = false, mood = /“/.test(text) ? 'calm' : null) => s.ev.push({ k: 'say', text, o, big, mood });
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
// A crate at a chosen spot. `own` makes it part of somebody's hoard, already on the ground.
function drop(s, k, [x, y], own) {
  const d = { id: s.next++, k, x, y, at: own >= 0 ? s.t : s.t + RULES.supply.fall, capBy: -1, cap: 0 }; if (own >= 0) d.own = own; else s.ev.push({ k: 'drop', x, y, kind: k }); s.drops.push(d); return d;
}
// A band runs off with part of the hoard, round and round these places until somebody catches them.
function carry(s, d, lap, n) {
  const all = s.troops.filter(t => t.o === FOE);
  if (!d.band) { d.band = all.filter(t => hyp(t.x - d.x, t.y - d.y) < 330).sort((a, b) => hyp(a.x - d.x, a.y - d.y) - hyp(b.x - d.x, b.y - d.y) || a.id - b.id).slice(0, n).map(t => t.id); d.leg = lap.reduce((m, p, i) => hyp(p[0] - d.x, p[1] - d.y) < hyp(lap[m][0] - d.x, lap[m][1] - d.y) ? i : m, 0); }
  const band = all.filter(t => d.band.includes(t.id)); if (!band.length) { d.band = []; return false; }
  const x = band.reduce((m, t) => m + t.x, 0) / band.length, y = band.reduce((m, t) => m + t.y, 0) / band.length, k = Math.min(1, 2 / (hyp(x - d.x, y - d.y) || 1)); d.x += (x - d.x) * k; d.y += (y - d.y) * k;
  if (hyp(x - lap[d.leg][0], y - lap[d.leg][1]) < 70) { d.leg = (d.leg + 1) % lap.length; d.set = s.t; } // and a short breather
  if (s.t > (d.set || 0) + 3) { d.set = s.t; Sim.order(s, FOE, d.band, ...lap[d.leg]); } return true;
}
// The Magpie works in small bands. Each has one job: a crate, or a building nobody is watching. They only come when they
// would outnumber whoever they can see there, wait in the trees first if there are any, and scatter once outnumbered.
// Troops hidden in a forest fool them. Bands grow by the day, but it is never an army.
function flock(s, push, { from = 0, most = 1, keep = 6, bold = false, cap = 11 + s.day * 4, edge = 1.5 } = {}) {
  const nest = home(s), M = s.mission; if (!nest || s.n % Math.round(45 / push / push)) return; M.jobs ||= [];
  const all = new Map(s.troops.filter(t => t.o === FOE).map(t => [t.id, t])), seen = s.troops.filter(t => t.o === ME && !Sim.hidden(s, t, FOE));
  const foes = (x, y, r = 150) => seen.reduce((n, t) => n + (hyp(t.x - x, t.y - y) < r), 0), coming = (x, y) => seen.reduce((n, t) => n + (hyp(t.x - x, t.y - y) < 150 || hyp(t.tx - x, t.ty - y) < 70), 0);
  const fly = ids => Sim.order(s, FOE, ids, nest.x + 50, nest.y + 50);
  M.jobs = M.jobs.filter(j => {
    j.ids = j.ids.filter(i => all.has(i)); if (!j.ids.length) return false;
    const band = j.ids.map(i => all.get(i)), x = band.reduce((n, t) => n + t.x, 0) / band.length, y = band.reduce((n, t) => n + t.y, 0) / band.length;
    const done = j.k === 'crate' ? !s.drops.some(d => d.id === j.id) : !s.structs.some(b => b.id === j.id && b.o !== FOE) && !foes(j.x, j.y, 400) && s.t > j.at + 40;
    const scared = foes(x, y) > band.filter(t => hyp(t.x - x, t.y - y) < 150).length * 1.25 + 1 || foes(j.x, j.y) > band.length * 1.25 + 1;
    if (done || scared) { fly(j.ids); if (scared) once(s, 'fled', () => say(s, 'Magpie: “I was just leaving.”')); return false; }
    if (j.via && hyp(x - j.via[0], y - j.via[1]) < 60) { j.via = null; Sim.order(s, FOE, j.ids, j.x, j.y); } return true;
  });
  const busy = new Set(M.jobs.flatMap(j => j.ids)), far = (t, b) => hyp(t.x - b.x, t.y - b.y);
  const idle = [...all.values()].filter(t => !t.moving && !busy.has(t.id) && !s.drops.some(d => d.own === FOE && far(t, d) < 100)).sort((a, b) => far(a, nest) - far(b, nest) || a.id - b.id).slice(Math.round(keep * push));
  const send = (k, id, x, y, n, via) => { if (idle.length < n || n > Math.round(cap * push)) return false; idle.sort((a, b) => far(a, { x, y }) - far(b, { x, y }) || a.id - b.id); const ids = idle.splice(0, n).map(t => t.id); M.jobs.push({ k, id, x, y, ids, via, at: s.t }); Sim.order(s, FOE, ids, ...(via || [x, y])); return true; };
  // On easy they only set out for a crate once it has landed
  for (const d of s.drops) if (!(d.own >= 0) && (push >= 1 || s.t >= d.at) && !M.jobs.some(j => j.id === d.id)) send('crate', d.id, d.x, d.y, Math.max(5, Math.ceil(coming(d.x, d.y) * 1.4) + 1));
  if (s.t < from * DAY) return;
  const den = s.structs.filter(b => b.k === 'base' && b.o === ME), easy = s.structs.filter(b => b.o === ME && (b.k === 'base' ? bold : !den.some(q => hyp(q.x - b.x, q.y - b.y) < 230)) && !M.jobs.some(j => j.id === b.id)).map(b => ({ b, n: coming(b.x, b.y) })).sort((a, b) => a.n - b.n || far(a.b, nest) - far(b.b, nest));
  for (const { b, n } of easy) if (M.jobs.filter(j => j.k === 'post').length < most) {
    const wood = s.woods.filter(w => w[2] > 40 && hyp(w[0] - b.x, w[1] - b.y) < 260).sort((u, v) => hyp(u[0] - b.x, u[1] - b.y) - hyp(v[0] - b.x, v[1] - b.y))[0]; send('post', b.id, b.x, b.y, Math.max(6, Math.ceil(n * edge) + 2), wood && [wood[0], wood[1]]);
  }
}
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`, left = d => d < 1 ? 'less than a day' : plural(Math.ceil(d), 'day');

// ---- the missions ---------------------------------------------------------------
const HILL = [800, 550], HOLD = 4, TOWER = 3, top = arc(...HILL, 128, 115, 245);
const NEAR = [700, 525], FAR = [1015, 525], DAWN = 6;
const KEEP = [1480, 540];
const RACE = 7, FAIR = [[620, 420], [890, 640], [560, 690], [960, 400], [760, 300], [745, 760], [1080, 590], [420, 470]];
const DOORS = [[490, 330], [1240, 390], [830, 1010]], SHUT = 5, SACK = 2;
const CACHE = [[1250, 330], [1180, 830], [1330, 560], [1480, 1040], [1690, 250], [1790, 860]], FLIT = 7, LAP = [[1250, 170], [1000, 420], [1010, 740], [1060, 1200], [1590, 1200], [1820, 700], [1560, 130]];
const MISSIONS = [
  { id: 'crates', rival: 'magpie', name: 'Finders keepers', task: `Open ${RACE} crates before the Magpie`,
    brief: `Somebody is dropping crates on the common, and the Magpie thinks they are all presents. Be the first to open ${RACE}. Stand in the ring until the dial fills. While both of you are in the ring, it stops.`,
    hint: 'A crate takes eight seconds to land. Set off while it is still in the air, with enough troops to scare them off.', quote: 'Ooh. Is that for me?',
    build(color, seed, push) {
      const s = start('crates', 1500, 1050, color, seed, push); s.hills = [[750, 525, 105]]; s.woods = [...grove(500, 215, 50), ...grove(1010, 850, 50), ...grove(330, 900, 42)];
      base(s, ME, 210, 600, 16); base(s, FOE, 1290, 450, 16 * push);
      for (const [x, y] of [[330, 250], [560, 900], [1170, 800], [940, 170]]) Sim.addStruct(s, 'barracks', -1, x, y);
      Object.assign(s.mission, { n: 0, at: 6 }); return s;
    },
    step(s, dt, push) {
      const M = s.mission, got = s.players.map(p => p.opened || 0);
      if (s.t >= M.at && s.drops.length < 2) { // the first few always fall in the same places, two at a time later on
        const free = FAIR.filter(([x, y]) => !s.drops.some(d => hyp(d.x - x, d.y - y) < 330) && (x !== M.last?.[0] || y !== M.last?.[1])), spot = M.n < 3 ? FAIR[M.n] : free[Math.floor(Sim.rnd(s) * free.length)];
        drop(s, ['reinforce', 'rush', 'strike', 'reinforce', 'turncoat', 'rush'][M.n % 6], spot); M.last = spot; M.n++; M.at = s.t + (M.n > 3 && M.n % 2 ? 3 : 19);
      }
      if (got[FOE]) once(s, 'first', () => say(s, 'Magpie: “Finders keepers.”', FOE, false, 'glad')); if (got[ME] >= 3) once(s, 'three', () => say(s, 'Magpie: “You are meant to let me have some.”', FOE, false, 'cross'));
      if (got[FOE] === RACE - 1) once(s, 'close', () => say(s, 'The Magpie needs one more crate', FOE, true));
      flock(s, push, { from: 2 }); if (got[ME] >= RACE) end(s, true); else if (got[FOE] >= RACE) end(s, false, 'The Magpie skips off with the last crate, and forgets to say thank you.');
    },
    goal: s => { const [a, b] = s.players.map(p => p.opened || 0); return { text: `Open ${RACE} crates: ${a} of ${RACE}`, k: a / RACE, foe: b / RACE, foeText: `Magpie: ${b} of ${RACE}` }; },
    marks: () => [], look: [750, 525],
    won: 'The Magpie watches you open the last one. “I didn\'t want it anyway,” they say, looking at it for a long time.' },

  { id: 'posts', rival: 'magpie', name: 'Three doors', task: 'Guard three posts until Saturday',
    brief: 'You have three posts and the Magpie has light fingers. They strip any post they hold, and once the sack is full there is nothing left to guard. Keep them out until dawn on Saturday.',
    hint: 'They come through the woods, and only when they outnumber the guards they can see. Troops hidden among trees are not seen.', quote: 'Do go out more. I would love to see the place.',
    build(color, seed, push) {
      const s = start('posts', 1700, 1200, color, seed, push); s.river = [[-120, 770], [160, 800], [420, 835], [650, 840], [840, 825], [1050, 845], [1300, 880], [1520, 860], [1820, 890]]; s.bridges = [[840, 825, 0, 1], [330, 823, 0, 1]];
      s.hills = [[1090, 620, 80], [610, 560, 80]]; s.woods = [...grove(330, 440, 55), ...grove(1390, 300, 55), ...grove(1010, 1080, 52), ...grove(620, 1070, 45)];
      base(s, ME, 850, 600, 10); base(s, FOE, 1500, 1040, 16 * push);
      for (const [x, y] of DOORS) { Sim.addStruct(s, 'barracks', ME, x, y); crowd(s, ME, 5, x, y); }
      for (const [x, y] of [[170, 200], [1540, 560], [200, 1050]]) { Sim.addStruct(s, 'barracks', FOE, x, y); crowd(s, FOE, 7 * push, x, y); }
      Object.assign(s.mission, { sack: 0 }); return s;
    },
    step(s, dt, push) {
      const M = s.mission, lost = DOORS.filter(p => owns(s, FOE, p)).length; M.sack += lost * dt / DAY;
      if (lost) once(s, 'lost', () => say(s, 'Magpie: “You weren\'t using it.”', FOE, false, 'glad')); if (M.sack > SACK * 0.6) once(s, 'sack', () => say(s, 'The Magpie\'s sack is more than half full', FOE, true));
      if (s.day === SHUT - 1) once(s, 'last', () => say(s, 'Friday. One more night', ME, true));
      flock(s, push, { from: 0.25, most: 1 + s.day, cap: 18 + s.day * 8, edge: 1.3 });
      if (M.sack >= SACK) end(s, false, 'The sack is full. The Magpie leaves the doors open, which is somehow worse.'); else if (s.day >= SHUT) end(s, true);
    },
    goal: s => { const n = DOORS.filter(p => owns(s, ME, p)).length, d = SHUT - s.t / DAY; return { text: `Guard the posts: ${n} of 3, ${left(d)} to go`, k: 1 - d / SHUT, foe: s.mission.sack / SACK, foeText: 'Magpie\'s sack' }; },
    marks: s => s.t < 8 ? DOORS.map(p => ({ at: p, r: 42 })) : DOORS.filter(p => !owns(s, ME, p)).map(p => ({ at: p, r: 42 })), look: [850, 640],
    won: 'Saturday. The Magpie walks past with an empty sack, whistling, as if they had only come for the walk.' },

  { id: 'hoard', rival: 'magpie', name: 'The nest', task: 'Empty the Magpie\'s hoard',
    brief: `Everything that ever went missing is in one wood, in ${CACHE.length} stashes around the Magpie's nest. Open every one before Monday, when they move house. Fresh crates fall twice a day, and any the Magpie gets go on the pile.`,
    hint: 'When you go out, so do they. Leave enough at home that it is not worth a visit.', quote: 'I was keeping it safe for you.',
    build(color, seed, push) {
      const s = start('hoard', 1900, 1300, color, seed, push); s.river = [[830, -90], [850, 120], [900, 330], [880, 560], [830, 790], [860, 1010], [910, 1200], [930, 1400]]; s.bridges = [[890, 440, 1, 0], [845, 900, 1, 0]];
      s.hills = [[1090, 560, 90], [430, 800, 85]]; s.woods = [...grove(1130, 230, 55), ...grove(1330, 760, 55), ...grove(1500, 340, 60), ...grove(1700, 800, 60), ...grove(1050, 1060, 50), ...grove(620, 330, 45)];
      base(s, ME, 240, 620, 18); base(s, FOE, 1600, 600, 34 * push);
      CACHE.forEach((p, i) => { drop(s, ['reinforce', 'strike', 'rush', 'reinforce', 'turncoat', 'strike'][i], p, FOE); crowd(s, FOE, (14 + i * 2) * push, ...p); const a = Math.round(atan2(620 - p[1], 240 - p[0]) / TAU * 360); wall(s, FOE, arc(...p, 92, a - 85, a + 85)); });
      for (const [x, y] of [[1420, 480], [1640, 980]]) Sim.addStruct(s, 'castle', FOE, x, y);
      for (const [o, x, y] of [[-1, 300, 260], [-1, 340, 1020], [-1, 660, 640], [-1, 640, 1110], [FOE, 1440, 200], [FOE, 1740, 1120], [FOE, 1800, 520]]) Sim.addStruct(s, 'barracks', o, x, y);
      Object.assign(s.mission, { had: 0 }); return s;
    },
    step(s, dt, push) {
      const M = s.mission, stash = s.drops.filter(d => d.own === FOE), got = s.players[FOE].opened || 0;
      if (got > M.had) { M.had = got; const p = CACHE.find(([x, y]) => !s.drops.some(d => d.x === x && d.y === y)); if (p) { drop(s, 'reinforce', p, FOE); say(s, 'Magpie: “One more for the pile.”', FOE, false, 'glad'); } }
      const half = Math.floor(s.t / DAY * 2 + 0.55); if (half > 1 && M.fell !== half) { M.fell = half; drop(s, ['rush', 'strike', 'reinforce'][half % 3], [[700, 860], [740, 470], [960, 720], [700, 200], [1050, 420]][half % 5]); } // just before dawn and just before dusk
      if (stash.length < CACHE.length) once(s, 'open', () => say(s, 'Magpie: “That had sentimental value!”', FOE, false, 'cross')); if (stash.length <= 2) once(s, 'two', () => say(s, 'Magpie: “Take the spoons. Leave the rest.”', FOE, false, 'cross'));
      if (stash.length <= 3 && !M.run) { // the furthest from your troops
        const mine = s.troops.filter(t => t.o === ME), gap = d => mine.reduce((n, t) => Math.min(n, hyp(t.x - d.x, t.y - d.y)), 1e9), d = [...stash].sort((a, b) => gap(b) - gap(a))[0];
        if (d) { M.run = d.id; say(s, 'The Magpie has picked one up and run for it. Head them off!', FOE, true); }
      }
      const run = stash.find(d => d.id === M.run); if (run && !carry(s, run, LAP, 16 * push)) once(s, 'caught', () => say(s, 'Magpie: “Careful, it\'s fragile!”', FOE, false, 'cross'));
      const away = s.troops.reduce((n, t) => n + (t.o === ME && t.x > 1000), 0) > 10; if (away) once(s, 'away', () => say(s, 'Magpie: “Nobody home? Lovely.”', FOE, false, 'glad'));
      if (s.day === FLIT - 1) once(s, 'last', () => say(s, 'Sunday. The Magpie moves house at dawn', FOE, true));
      flock(s, push, { from: 0.6, most: away ? 2 + (s.day >> 1) : 1, keep: 8, bold: away });
      if (!stash.length) end(s, true); else if (s.day >= FLIT) end(s, false, 'Monday. The wood is empty, except for one spoon and a note that says “Sorry”.');
    },
    goal: s => { const n = s.drops.filter(d => d.own === FOE).length, d = FLIT - s.t / DAY; return { text: `Empty the hoard: ${plural(n, 'stash').replace(/hs$/, 'hes')} left`, k: 1 - n / CACHE.length, foe: 1 - d / FLIT, foeText: `Magpie leaves in ${left(d)}` }; },
    marks: s => s.t < 8 ? CACHE.map(p => ({ at: p, r: 66 })) : s.drops.filter(d => d.id === s.mission.run).map(d => ({ at: [d.x, d.y], r: 66 })), look: [1400, 600],
    won: 'The Magpie sits in the empty nest, then laughs, and shows you how they do the locks. “The Mason lives up the road,” they add. “Nice walls. Nothing worth stealing.”' },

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
      if (M.held >= HOLD / 2 && was < HOLD / 2) say(s, 'Mason: “Two sides to every hill.”', FOE, false, 'cross');
      if (M.built > TOWER * 0.6) once(s, 'tower', () => say(s, 'The tower is more than half built. Get them off that hill'));
      if (s.day === 3 && hour(s) > 4) once(s, 'crate', () => drop(s, 'reinforce', [640, 830]));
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
      if (near) once(s, 'near', () => say(s, 'Mason: “Half a bridge is a pier.”', FOE, false, 'cross')); if (far) once(s, 'far', () => say(s, 'Mason: “Who left the footbridge standing?”', FOE, false, 'cross'));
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
      for (const e of s.ev) if (e.k === 'mend') once(s, 'mend', () => say(s, 'Mason: “Good morning. I tidied up.”', FOE, false, 'glad')); else if (e.k === 'take' && e.o === ME && e.was === FOE && e.b === 'barracks') once(s, 'quarry', () => say(s, 'Mason: “That was good stone.”', FOE, false, 'cross'));
      if (foe && count(s, ME, ...KEEP, 128) > 5) once(s, 'inside', () => say(s, 'Mason: “Mind the floor!”', FOE, false, 'cross'));
      // Marches on whatever of yours stands closest
      raid(s, () => { const [b] = [...mine].sort((a, c) => hyp(a.x - KEEP[0], a.y - KEEP[1]) - hyp(c.x - KEEP[0], c.y - KEEP[1])); return b && s.day > 0 && { n: Math.min(44, 8 + s.day * 4) * push, x: b.x, y: b.y, meet: [KEEP[0] - 290, KEEP[1] + 90], home: 32 }; });
    },
    goal: s => { const n = s.walls.reduce((k, w) => k + (w.o === FOE), 0), gone = s.players[FOE].rubble?.length || 0; return { text: 'Take the Mason\'s base', k: s.structs.find(b => b.x === KEEP[0] && b.y === KEEP[1])?.cap || 0, foe: n / Math.max(1, n + gone), foeText: gone ? `Walls: ${gone} down until dawn` : 'Walls: all standing' }; },
    marks: () => [], look: KEEP,
    won: 'The Mason walks the ruins once, then holds out a trowel. “You found the weak joint,” they say. “Nobody ever has.”' },
];

const find = id => MISSIONS.find(m => m.id === id), of = s => find(s.mission.id);
const open = (id, done) => { const i = MISSIONS.findIndex(m => m.id === id); return !!done[id] || MISSIONS[i - 1]?.rival !== MISSIONS[i].rival || !!done[MISSIONS[i - 1].id]; }; // any rival can be first
const next = id => MISSIONS[MISSIONS.findIndex(m => m.id === id) + 1];
// A rival is beaten once their last mission is won, and their rule is yours.
const beaten = (rival, done) => MISSIONS.filter(m => m.rival === rival).every(m => done[m.id]);
function build(id, { color = 0, seed = 1, done = {}, level = 'normal' } = {}) {
  const s = find(id).build(color, seed, PUSH[level] || 1); for (const r in RIVALS) if (beaten(r, done)) s.players[ME][RIVALS[r].gift] = true; return s;
}
function step(s, dt, level) { if (s.over !== null) return; if (of(s).rival === 'mason') leave(s); of(s).step(s, dt, PUSH[level] || 1); }
// The Mason has no use for other people's buildings: takes them from you, leaves them empty and goes home.
function leave(s) {
  const M = s.mission; M.own ||= s.structs.filter(b => b.o === FOE).map(b => b.id);
  for (const e of [...s.ev]) if (e.k === 'take' && e.o === FOE && !M.own.includes(e.id)) { const b = s.structs.find(q => q.id === e.id); if (b) { b.o = Sim.NOBODY; b.spawn = 0; } if (home(s)) Sim.order(s, FOE, s.troops.filter(t => t.o === FOE && hyp(t.x - e.x, t.y - e.y) < 130).map(t => t.id), home(s).x, home(s).y + 60); once(s, 'shoddy', () => say(s, 'Mason: “Shoddy work. Leave it.”')); }
}
const Campaign = { MISSIONS, RIVALS, build, step, of, open, next, beaten, goal: s => of(s).goal(s), marks: s => of(s).marks(s) };
if (typeof module !== 'undefined') module.exports = Campaign; else root.Campaign = Campaign;
})(typeof self !== 'undefined' ? self : globalThis);
globalThis.build?.('5f5218f5'); // written by test/stamp.js
