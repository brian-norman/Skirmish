'use strict';
// Tells the server (worker/stats.mjs) when a war starts and how it ends. Anonymous: a random number
// stands for this browser, and nothing about the person is sent. A report that fails is forgotten.
(root => {
const KEY = 'skirmish.player', make = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
let me = null;
function player() { if (me) return me; try { me = localStorage.getItem(KEY); } catch {} if (!/^[a-z0-9]{8,32}$/.test(me || '')) { me = make(); try { localStorage.setItem(KEY, me); } catch {} } return me; }
// Told by the main way of pointing, so a laptop with a touch screen is a desktop. The short side of the screen tells a phone from a tablet, whichever way it is held.
const device = () => !matchMedia('(pointer: coarse)').matches ? 'desktop' : Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet';
function send(o) { // not from a file on disk, nor from a browser driven by a script, such as the tests
  if (!/^https?:$/.test(location.protocol) || navigator.webdriver) return;
  try { fetch('/stat', { method: 'POST', body: JSON.stringify({ ...o, player: player(), device: device() }), keepalive: true }).catch(() => {}); } catch {} }
const LULL = 15; // seconds without anything happening to someone before it counts as dead air, as in test/lab.js
const foes = (s, me) => new Set(s.players.filter(p => p.alive && p.team !== s.players[me].team).map(p => p.team)).size; // rival sides still standing
function sofar(war, s) { const m = war.seen; if (!m) return; const lull = s.t - m.last;
  return { seconds: m.seconds, played: Math.round(m.played), quiet: Math.round(m.quiet + (lull >= LULL ? lull : 0)), foes: m.foes, map: s.place ? s.place.join() : null, picks: m.picks, story: m.story.join(';').slice(0, 3000) }; }
const Stats = {
  // Called every frame of a war. Keeps count, in the war itself, of what test/METRICS.md needs to judge real wars as it does simulated ones.
  // played: real seconds spent on it, dt being 0 while it is paused.
  watch(war, s, me, dt) {
    if (!war || war.done) return; const m = war.seen ||= { played: 0, quiet: 0, last: s.t, story: [], picks: '' }; m.played += dt; m.seconds = Math.floor(s.t); m.foes = foes(s, me);
    let met = false, dawn = false; for (const e of s.ev) { if (e.k === 'day') dawn = true; if (e.k === 'duel' ? e.a[0] === me || e.b[0] === me : e.k === 'die' || e.k === 'take' || e.k === 'open' ? e.o === me || e.was === me || e.from === me : false) met = true; }
    if (met) { if (s.t - m.last >= LULL) m.quiet += s.t - m.last; m.last = s.t; }
    if (dawn && !s.teams && s.day <= 40) { // everyone's troops, bases, barracks and castles, this person's first
      const line = [me, ...s.players.map(p => p.id).filter(i => i !== me)].map(o => { const n = [0, 0, 0, 0]; for (const t of s.troops) n[0] += t.o === o; for (const b of s.structs) if (b.o === o) n[b.k === 'base' ? 1 : b.k === 'barracks' ? 2 : 3]++; return n.map(v => v.toString(36)).join('.'); }).join(',');
      while (m.story.length < s.day - 1) m.story.push(''); m.story[s.day - 1] = line; } // a dawn missed while away is left empty
  },
  // The morning card somebody took, and the one they left.
  pick(war, took, left) { const m = war?.seen; if (m && m.picks.length < 80) m.picks += took[0] + left[0]; },
  // Somebody looks away and may not come back: say how far they got, at most once a day of the war.
  away(war, s) { const m = war?.seen; if (!m || war.done || s.day <= (m.told || 0)) return; m.told = s.day; const { seen, ...what } = war; send({ ...what, so: sofar(war, s) }); },
  // what: { mode, people, rivals, level, mission }, and in an online war an id everyone in it shares. Returns the war, plain data to save with it.
  start(what) { const war = { war: make(), ...what }; send(war); return war; },
  end(war, end, s) { if (!war || war.done) return; war.done = true; const { done, seen, ...what } = war; send({ ...what, end, so: s && sofar(war, s) }); },
};
root.Stats = Stats;
})(self);
