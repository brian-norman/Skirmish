'use strict';
// Tells the server (worker/stats.mjs) when a war starts and how it ends. Anonymous: a random number
// stands for this browser, and nothing about the person is sent. A report that fails is forgotten.
(root => {
const KEY = 'skirmish.player', make = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
let me = null;
function player() { if (me) return me; try { me = localStorage.getItem(KEY); } catch {} if (!/^[a-z0-9]{8,32}$/.test(me || '')) { me = make(); try { localStorage.setItem(KEY, me); } catch {} } return me; }
function send(o) { // not from a file on disk, nor from a browser driven by a script, such as the tests
  if (!/^https?:$/.test(location.protocol) || navigator.webdriver) return;
  try { fetch('/stat', { method: 'POST', body: JSON.stringify({ ...o, player: player() }), keepalive: true }).catch(() => {}); } catch {} }
const Stats = {
  // what: { mode, people, rivals, level, mission }, and in an online war an id everyone in it shares. Returns the war, plain data to save with it.
  start(what) { const war = { war: make(), ...what }; send(war); return war; },
  end(war, end) { if (!war || war.done) return; war.done = true; const { done, ...what } = war; send({ ...what, end }); },
};
root.Stats = Stats;
})(self);
globalThis.build?.('b264c984'); // written by test/stamp.js
