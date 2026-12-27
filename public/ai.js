'use strict';
// Rival players. They only use the same commands a person has.
(root => {
const Sim = typeof module !== 'undefined' ? require('./sim.js') : root.Sim;
const { RULES, ally, rnd, sin, cos, atan2 } = Sim, hyp = (x, y) => Math.sqrt(x * x + y * y), TAU = Math.PI * 2;

// lurk: how often it slips a squad into a forest.
// think: seconds between decisions. nerve: how much of an edge it wants before attacking.
// keep: how many stay at every outpost while there are three sides or more. fort: builds around its castles.
// tally: counts who is on the way, not only who has arrived: its own people running to a building in trouble, and rivals making for a crate.
// Without it, thinking often means sending too many again and again. It also goes for a siege crate only with enough to take it: when everyone
// feeds in whoever they have, nobody ever opens it and the war never ends. alarm: how many it sends for each attacker. reach: how far it goes for a crate.
// mission: laid over the level in the campaign, whose characters have their own ways and were balanced without all this.
const LEVELS = {
  easy:   { think: 6,   nerve: 3,   guard: 14, firstRaid: 2.5, share: 0, posts: 3, loot: 0.3, aim: 0.25, crowd: 14 },  // cautious, and never builds much
  normal: { think: 2.6, nerve: 1.5, guard: 7,  firstRaid: 0.6, share: 0.75, loot: 0.8, aim: 0.5, crowd: 9, lurk: 0.12 },
  hard:   { think: 1.2, nerve: 1.2, guard: 4,  firstRaid: 0, share: 0.75, loot: 1, aim: 0.9, crowd: 8, lurk: 0.15, keep: 3, fort: true, want: { barracks: 3 }, tally: true, alarm: 1.2, reach: 450,
            mission: { keep: 0, fort: false, tally: false, alarm: 1.4, reach: 900 } },
};
// Campaign characters, foes and friends, have a mind of their own: these are laid over the level. stay: never sets out by itself, campaign.js
// decides when it marches. shy: gives up anything but its base. want: what it fancies more of in the morning.
const MINDS = {
  mason: { guard: 10, stay: true, posts: 2, loot: 0, lurk: 0, want: { wall: 1.4, castle: 0.8 } },
  magpie: { guard: 6, stay: true, shy: true, posts: 3, loot: 0, lurk: 0, want: { strike: 0.6, castle: -1, wall: -0.6 } },
  bees: { guard: 8, stay: true, shy: true, posts: 2, loot: 0, lurk: 0, want: { barracks: 0.8, strike: -1.5, castle: -0.6 } },
  major: { guard: 8, stay: true, posts: 2, loot: 0, lurk: 0, want: { strike: 1, wall: -1 } },
  duchess: { guard: 14, stay: true, posts: 2, loot: 0, lurk: 0, want: { castle: 0.6 } },
  // The rival in the first war (coach.js), who only comes when sent
  novice: { guard: 14, stay: true, posts: 2, loot: 0.3, lurk: 0, want: { castle: -0.6 } },
};

// How sharp a campaign foe is: 1 thinks like normal, 1.3 like hard, 0.7 like easy, and anything between
function honed(L, k) {
  const { easy, normal, hard } = LEVELS, w = Math.max(-1, Math.min(1, (k - 1) / 0.3)), to = w < 0 ? easy : { ...hard, ...hard.mission }, o = { ...L };
  for (const n of ['think', 'aim', 'crowd']) o[n] = normal[n] + (to[n] - normal[n]) * Math.abs(w); return o;
}
function step(s, dt, level = 'normal') {
  if (s.over !== null) return;
  const V = s.mission ? { ...LEVELS[level], ...LEVELS[level].mission } : LEVELS[level];
  const c = s.clocks ||= s.players.map(() => rnd(s) * V.think); // in the state, so a war handed to someone else goes on exactly alike
  for (const p of s.players) if (p.ai && p.alive) {
    const L = p.mind ? { ...honed(V, p.sharp || 1), ...MINDS[p.mind] } : V;
    if (p.offer) pick(s, p, L);
    if ((c[p.id] -= dt) <= 0) { c[p.id] = L.think * (0.8 + rnd(s) * 0.4); build(s, p, L); if (p.inv.strike > 0 && rnd(s) < L.aim) strike(s, p, L); command(s, p, L); }
  }
}
function pick(s, p, L) {
  const have = k => s.structs.filter(b => b.o === p.id && b.k === k).length;
  const want = { barracks: 3 - have('barracks') * 0.35, castle: 1.9 - have('castle') * 0.8, wall: 1, strike: 1.7 }; for (const k in L.want) want[k] += L.want[k];
  const [a, b] = p.offer; Sim.choose(s, p.id, want[a] + rnd(s) >= want[b] + rnd(s) ? 0 : 1);
}
function nearestRival(s, p, x, y) {
  let m = null, d = 1e9;
  for (const b of s.structs) if (b.k === 'base' && !ally(s, b.o, p.id)) { const q = hyp(b.x - x, b.y - y); if (q < d) { d = q; m = b; } }
  return m;
}
// The circle of forest or hill closest to any of these buildings. The list runs in seat order, so never just take the first.
function nearest(list, from, d) { let m = null; for (const c of list) for (const b of from) { const q = hyp(b.x - c[0], b.y - c[1]); if (q < d) { d = q; m = c; } } return m; }
function build(s, p, L) {
  const mine = s.structs.filter(b => b.o === p.id); if (!mine.length) return;
  if (L.fort) fort(s, p, mine);
  for (const k of ['barracks', 'castle']) if (k === 'castle' || !(mine.filter(b => b.k === k).length >= L.posts)) for (let i = 0; i < 14 && p.inv[k] > 0; i++) {
    const c = mine[Math.floor(rnd(s) * mine.length)], a = rnd(s) * TAU, r = (c.k === 'base' ? 175 : 85) + rnd(s) * 110;
    const top = k === 'castle' && i < 5 && nearest(s.hills, [c], 330); // a castle belongs on high ground
    if (top) Sim.place(s, p.id, k, top[0] + cos(a) * i * 12, top[1] + sin(a) * i * 12);
    else Sim.place(s, p.id, k, c.x + cos(a) * r, c.y + sin(a) * r);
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
// Build like someone who knows what an extra die is worth: barracks within reach of a castle, castles where they cover the most, and all of it away from rivals.
function fort(s, p, mine) {
  const reach = RULES.castle.aura - 25, theirs = s.structs.filter(b => b.o >= 0 && !ally(s, b.o, p.id)), near = (a, x, y) => hyp(a.x - x, a.y - y) < reach;
  for (const k of ['castle', 'barracks']) while (p.inv[k] > 0) {
    const forts = mine.filter(b => b.k === 'castle'), bare = mine.filter(b => b.k !== 'castle' && !forts.some(f => near(f, b.x, b.y))); let best = null, score = -1;
    for (let i = 0; i < 40; i++) {
      const c = mine[Math.floor(rnd(s) * mine.length)], a = rnd(s) * TAU, r = (c.k === 'base' ? 165 : 60) + rnd(s) * 90, x = c.x + cos(a) * r, y = c.y + sin(a) * r; if (Sim.blockedAt(s, p.id, k, x, y)) continue;
      const far = Math.min(600, ...theirs.map(b => hyp(b.x - x, b.y - y))) / 600;
      const q = k === 'castle' ? bare.filter(b => near(b, x, y)).length + (Sim.height(s, x, y) > 0 ? 0.7 : 0) + far * 0.5 : (forts.some(f => near(f, x, y)) ? 1 : 0) + far;
      if (q > score) { score = q; best = [x, y]; }
    }
    const b = best && Sim.place(s, p.id, k, best[0], best[1]); if (!b) break; mine.push(b);
  }
}
// Aim an airstrike at the thickest crowd of rivals that is clear of our own troops.
function strike(s, p, L) {
  const R = RULES.strike.r; let best = null, most = L.crowd - 1;
  const foes = s.troops.filter(t => !ally(s, t.o, p.id) && !t.moving && !Sim.hidden(s, t, p.id));
  for (let i = 0; i < foes.length; i += 4) { const f = foes[i]; let n = 0; for (const t of s.troops) if (hyp(t.x - f.x, t.y - f.y) < R) n += ally(s, t.o, p.id) ? -2 : 1; if (n > most) { most = n; best = f; } }
  if (best) Sim.place(s, p.id, 'strike', best.x + (rnd(s) - 0.5) * 40, best.y + (rnd(s) - 0.5) * 40);
}
function command(s, p, L) {
  const seen = s.troops.filter(t => !Sim.hidden(s, t, p.id)), near = (x, y, r, f) => seen.filter(t => f(t) && hyp(t.x - x, t.y - y) < r);
  const foe = t => !ally(s, t.o, p.id), mine = s.structs.filter(b => b.o === p.id), others = s.structs.filter(foe);
  // Free hands: standing still, and not busy taking a building.
  let free = s.troops.filter(t => t.o === p.id && !t.moving && !others.some(b => b.capBy === p.id && hyp(b.x - t.x, b.y - t.y) < RULES[b.k].attackRadius) && !s.drops.some(d => hyp(d.x - t.x, d.y - t.y) < Sim.ringOf(d)));
  if (rnd(s) < 0.9) free = free.filter(t => t.land !== Sim.WOOD); // whoever lies in wait stays there a while
  const closest = (x, y, n) => { free.sort((a, b) => hyp(a.x - x, a.y - y) - hyp(b.x - x, b.y - y)); return free.splice(0, n).map(t => t.id); };

  const bound = (t, x, y, r) => t.moving && hyp(t.tx - x, t.ty - y) < r; // on the way there
  for (const b of mine) {
    if (L.shy && b.k !== 'base') continue;
    const foes = near(b.x, b.y, 190, foe).length; if (!foes) continue;
    const here = s.troops.filter(t => t.o === p.id && (hyp(t.x - b.x, t.y - b.y) < 90 || L.tally && bound(t, b.x, b.y, 90))).length, need = Math.ceil(foes * (L.alarm || 1.4)) + 2 - here;
    if (need > 0) Sim.order(s, p.id, closest(b.x, b.y, need + (b.k === 'base' ? 6 : 0)), b.x, b.y);
    else free = free.filter(t => hyp(t.x - b.x, t.y - b.y) > 90);
  }
  // A teammate whose base is in trouble gets whatever help their own people there lack.
  if (s.teams) for (const b of s.structs) if (b.k === 'base' && b.o !== p.id && ally(s, b.o, p.id)) {
    const foes = near(b.x, b.y, 190, foe).length, need = Math.ceil(foes * 1.2) + 2 - near(b.x, b.y, 190, t => !foe(t)).length;
    if (foes && need > 0 && free.length >= L.guard + 4 && !s.troops.some(t => t.o === p.id && t.moving && hyp(t.tx - b.x, t.ty - b.y) < 90)) Sim.order(s, p.id, closest(b.x, b.y, Math.min(need, free.length - L.guard)), b.x, b.y);
  }
  // A crate is worth a squad, if one can get there with a fair chance.
  const might = s.players.map(q => q.alive ? Sim.strength(s, q.id) : 0), top = Math.max(...might), behind = might[p.id] < 0.6 * top;
  const rush = (d, r) => seen.filter(t => foe(t) && (hyp(t.x - d.x, t.y - d.y) < r || L.tally && bound(t, d.x, d.y, 90))).length; // rivals at a crate
  const crates = () => { for (const d of s.drops) {
    if (d.own === p.id) continue;
    if (d.k === 'siege') { // whoever gets this one probably wins, so send half of everyone, and more if that is not enough
      const there = s.troops.filter(t => !foe(t) && hyp(t.tx - d.x, t.ty - d.y) < Sim.ringOf(d)).length, need = Math.ceil(rush(d, 220) * 1.2) + 10 - there;
      if (need > 0 && free.length >= (L.tally ? need : Math.min(need, 8)) && rnd(s) < L.loot) Sim.order(s, p.id, closest(d.x, d.y, Math.max(need, Math.ceil(free.length / 2))), d.x, d.y);
      continue;
    }
    if (rnd(s) > L.loot || s.troops.some(t => !foe(t) && hyp(t.tx - d.x, t.ty - d.y) < 60)) continue;
    const need = Math.ceil(rush(d, 160) * Math.min(1.2, L.nerve)) + 5, squad = [...free].sort((a, b) => hyp(a.x - d.x, a.y - d.y) - hyp(b.x - d.x, b.y - d.y));
    if (free.length >= need && squad.length && hyp(squad[0].x - d.x, squad[0].y - d.y) < (L.reach || 900)) Sim.order(s, p.id, closest(d.x, d.y, need + 2), d.x, d.y);
  } };
  if (behind) crates(); // nothing to lose
  // Leave a guard at each base.
  for (const b of mine) if (b.k === 'base') closest(b.x, b.y, L.guard);
  // And a few at every outpost, or a third side strolls in and takes it. In a duel they are better at the front.
  const rivals = s.players.filter(q => q.alive && !ally(s, q.id, p.id));
  if (L.keep && rivals.some(q => !ally(s, q.id, rivals[0].id))) for (const b of mine) if (b.k !== 'base') {
    const at = t => hyp(t.tx - b.x, t.ty - b.y) < 90; let spare = s.troops.filter(t => t.o === p.id && at(t)).length - L.keep;
    if (spare < 0) Sim.order(s, p.id, closest(b.x, b.y, -spare), b.x, b.y);
    free = free.filter(t => !at(t) || spare-- > 0);
  }
  if (free.length < 4) return;
  if (!behind) crates();
  if (L.stay || free.length < 4) return;

  if (L.lurk && free.length >= 14 && s.woods.length && rnd(s) < L.lurk) { // lie in wait in the trees nearest home
    const w = nearest(s.woods.filter(w => !s.troops.some(t => t.o === p.id && hyp(t.tx - w[0], t.ty - w[1]) < 90)), mine, 420);
    if (w) Sim.order(s, p.id, closest(w[0], w[1], 8), w[0], w[1]);
  }
  const full = Sim.troopCount(s, p.id) >= Sim.housing(s, p.id) * 0.9;
  const power = s.players.map(q => Sim.troopCount(s, q.id));
  const cx = free.reduce((n, t) => n + t.x, 0) / free.length, cy = free.reduce((n, t) => n + t.y, 0) / free.length;
  // Everyone gangs up on a runaway leader.
  const second = [...might].sort((a, b) => b - a)[1], giant = s.crown >= 0 && s.crown !== p.id ? s.crown : top > second * 1.3 && top !== might[p.id] ? might.indexOf(top) : -9;
  let best = null, score = 0; const siege = Sim.sieging(s, p.id); // a day in which walls hardly matter is a day to go for a base
  for (const b of others) {
    if (b.o >= 0 && s.t < L.firstRaid * RULES.daySeconds) continue;
    if (s.troops.some(t => t.o === p.id && t.moving && hyp(t.tx - b.x, t.ty - b.y) < 60)) continue;
    if (b.o < 0 && b.capBy >= 0 && b.capBy !== p.id && ally(s, b.capBy, p.id)) continue; // a teammate is already taking it
    const def = near(b.x, b.y, 170, foe).length;
    const castle = s.structs.some(c => c.k === 'castle' && c.o >= 0 && ally(s, c.o, b.o) && hyp(c.x - b.x, c.y - b.y) < RULES.castle.aura) || b.k === 'base' && b.o >= 0 && s.players[b.o].stand || Sim.height(s, b.x, b.y) > 0;
    const walls = s.walls.filter(w => foe(w) && Sim.cross(cx, cy, b.x, b.y, w)).length;
    const need = Math.ceil(def * L.nerve * (castle ? 1.5 : 1) * (siege ? 0.75 : 1)) + 4 + walls * (siege ? 0.5 : 2);
    if (free.length < need && !(full && L.share && free.length > 20 && power[p.id] > power[b.o])) continue;
    // Go for the throat once clearly stronger; otherwise nibble at outposts.
    const ahead = b.o >= 0 ? power[p.id] / (power[b.o] + 8) : 1;
    const worth = { base: siege || ahead > 1.25 ? 5 : 1.4, barracks: 1.5, castle: 0.9 }[b.k];
    const q = worth * (b.o === giant ? 1.8 : 1) * (0.7 + rnd(s) * 0.6) / (hyp(b.x - cx, b.y - cy) + 260) / (1 + def * 0.04);
    if (q > score) { score = q; best = { b, n: b.o < 0 ? need + 2 : Math.max(need * 1.3, free.length * L.share) }; }
  }
  if (best) Sim.order(s, p.id, closest(best.b.x, best.b.y, Math.ceil(best.n)), best.b.x, best.b.y);
}
const AI = { step, LEVELS, MINDS };
if (typeof module !== 'undefined') module.exports = AI; else root.AI = AI;
})(typeof self !== 'undefined' ? self : globalThis);
