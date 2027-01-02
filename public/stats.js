'use strict';
// Tells the server (worker/stats.mjs) when a war starts and how it ends. Anonymous: a random number
// stands for this browser, and nothing about the person is sent. A report that fails is forgotten.
(root => {
const KEY = 'skirmish.player', make = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
let me = null;
function player() { if (me) return me; try { me = localStorage.getItem(KEY); } catch {} if (!/^[a-z0-9]{8,32}$/.test(me || '')) { me = make(); try { localStorage.setItem(KEY, me); } catch {} } return me; }
// Told by the main way of pointing, so a laptop with a touch screen is a desktop. The short side of the screen tells a phone from a tablet, whichever way it is held.
const device = () => !matchMedia('(pointer: coarse)').matches ? 'desktop' : Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet';
// Where somebody came from, as one word: the tag in a link (?from=discord), "invite" for a room link, "itch", else the name of the site that linked here or has the game in a frame, and "direct" if the browser names none. Never a whole address or a room code.
function source() {
  const tag = new URLSearchParams(location.search).get('from')?.toLowerCase(); if (/^[a-z0-9-]{1,30}$/.test(tag || '')) return tag;
  if (/^#[A-HJ-NP-Z]{4}$/i.test(location.hash)) return 'invite';
  for (const from of [document.referrer, ...location.ancestorOrigins || []]) { let host; try { host = new URL(from).hostname.toLowerCase().replace(/^www\./, ''); } catch { continue; }
    if (!host || host === location.hostname) continue; return /(^|\.)itch\.(io|zone)$/.test(host) ? 'itch' : /^[a-z0-9.-]{1,60}$/.test(host) ? host : 'other'; }
  return 'direct'; }
function send(o) { // not from a file on disk, nor from a browser driven by a script, such as the tests
  if (!/^https?:$/.test(location.protocol) || navigator.webdriver) return;
  try { fetch('/stat', { method: 'POST', body: JSON.stringify({ ...o, player: player(), device: device() }), keepalive: true }).catch(() => {}); } catch {} }
const LULL = 15; // seconds without anything happening to someone before it counts as dead air, as in test/lab.js
const foes = (s, me) => new Set(s.players.filter(p => p.alive && p.team !== s.players[me].team).map(p => p.team)).size; // rival sides still standing
const others = (s, me) => s.players.map(p => p.id).filter(i => i !== me); // in the order of the story
const stand = (s, me) => { const n = s.players.map(() => 0); for (const t of s.troops) if (t.o >= 0) n[t.o]++; return `${n[me]}.${Math.max(0, ...n.filter((_, i) => s.players[i].team !== s.players[me].team))}`; }; // own troops, and those of the strongest rival
const kind = p => p.temper || p.mind || 'person'; // who a rival is: a temper, a campaign character, or somebody at another screen
function sofar(war, s) { const m = war.seen; if (!m) return; const lull = s.t - m.last;
  return { seconds: m.seconds, played: Math.round(m.played), quiet: Math.round(m.quiet + (lull >= LULL ? lull : 0)), foes: m.foes, map: s.place ? s.place.join() : null, picks: m.picks, perk: m.perk ?? null, tempers: m.tempers, beat: m.beat ?? null, two: m.two ?? null, acts: m.acts || 0, stand: stand(s, war.me ?? 0), story: m.story.join(';').slice(0, 3000) }; }
const Stats = {
  source,
  // Called every frame of a war. Keeps count, in the war itself, of what test/metrics.js needs to judge real wars as it does simulated ones.
  // played: real seconds spent on it, dt being 0 while it is paused.
  watch(war, s, me, dt) {
    if (!war || war.done) return; war.me = me; const m = war.seen ||= { played: 0, quiet: 0, last: s.t, story: [], picks: '' }; m.played += dt; m.seconds = Math.floor(s.t); m.foes = foes(s, me);
    m.tempers = others(s, me).map(i => kind(s.players[i])).join(); for (const e of s.ev) if (e.k === 'out' && e.who === me && !e.gave && e.by >= 0) m.beat = kind(s.players[e.by]);
    const left = s.players.filter(p => p.alive && p.id !== me); if (!m.two && s.players.length > 2 && s.players[me].alive && left.length === 1 && m.foes === 1) { const last = left[0].id, n = [0, 0]; for (const t of s.troops) if (t.o === me) n[0]++; else if (t.o === last) n[1]++; m.two = [m.seconds, ...n].join('.'); } // the war comes down to two
    let met = false, dawn = false; for (const e of s.ev) { if (e.k === 'day') dawn = true; if (e.k === 'duel' ? e.a[0] === me || e.b[0] === me : e.k === 'die' || e.k === 'take' || e.k === 'open' ? e.o === me || e.was === me || e.from === me : false) met = true; }
    if (met) { if (s.t - m.last >= LULL) m.quiet += s.t - m.last; m.last = s.t; }
    if (dawn && !s.teams && s.day <= 40) { // everyone's troops, bases, barracks and castles, this person's first
      const line = [me, ...others(s, me)].map(o => { const n = [0, 0, 0, 0]; for (const t of s.troops) n[0] += t.o === o; for (const b of s.structs) if (b.o === o) n[b.k === 'base' ? 1 : b.k === 'barracks' ? 2 : 3]++; return n.map(v => v.toString(36)).join('.'); }).join(',');
      while (m.story.length < s.day - 1) m.story.push(''); m.story[s.day - 1] = line; } // a dawn missed while away is left empty
  },
  // The morning card somebody took, and the one they left.
  pick(war, took, left) { const m = war?.seen; if (m && m.picks.length < 80) m.picks += took[0] + left[0]; },
  // The perk they took (RULES.perk), and those they left.
  perk(war, took, dealt) { const m = war?.seen; if (m) m.perk = [took, ...dealt.filter(k => k !== took)].join(); },
  // An order that was carried out. Next to none means somebody never found out how to play.
  act(war) { const m = war?.seen; if (m) m.acts = (m.acts || 0) + 1; },
  // Somebody leaves and may not come back: say how far they got, and how they left. "hidden": they looked away from the page, told at most once a day of the war.
  // "menu": they went to the menu. "new": they started another war in place of this one, so it can never be finished.
  away(war, s, quit) { const m = war?.seen; if (!m || war.done || quit === 'hidden' && s.day < m.told) return; if (quit === 'hidden') m.told = s.day + 1; const { seen, me, ...what } = war; send({ ...what, quit, so: sofar(war, s) }); },
  // what: { mode, people, rivals, level, mission }, and in an online war an id everyone in it shares. Returns the war, plain data to save with it.
  start(what) { const war = { war: make(), source: source(), ...what }; send(war); return war; },
  end(war, end, s) { if (!war || war.done) return; war.done = true; const { done, seen, me, ...what } = war; send({ ...what, end, so: s && sofar(war, s) }); },
};
root.Stats = Stats;
})(self);
