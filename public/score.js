'use strict';
// The running score of a room: who won how many of the wars played there. Plain data that travels with the start of each war, { n: wars counted,
// c: won by computers alone, w: [[person, name, wins]], l: who won the last one }. What it is after a war follows from that and from how the war ended,
// so everyone in it gets the same and no war can count twice. There is no server to ask: see net.js for how a room agrees on it.
(root => {
const MOST = 12, int = (v, hi) => Number.isInteger(v) && v > 0 ? Math.min(v, hi) : 0, id = v => typeof v === 'string' && /^[\w-]{1,40}$/.test(v);
const clean = v => String(v ?? '').replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, 14);
const rank = (a, b) => b[2] - a[2] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[0] < b[0] ? -1 : 1); // by name, as a person's id can change
const none = () => ({ n: 0, c: 0, w: [], l: [] });
// Anything another player sent, made safe.
function read(o) {
  if (!o || typeof o !== 'object') return none(); const seen = new Set();
  return { n: int(o.n, 999), c: int(o.c, 999), w: (Array.isArray(o.w) ? o.w : []).filter(x => Array.isArray(x) && id(x[0]) && int(x[2], 999) && !seen.has(x[0]) && seen.add(x[0])).slice(0, MOST).map(x => [x[0], clean(x[1]) || 'Player', int(x[2], 999)]), l: (Array.isArray(o.l) ? o.l : []).filter(id).slice(0, 8) };
}
// After one more war. seats: [[person, colour, name]] of the people in it, won: which of these seats won. Everyone on a winning team has won.
function add(o, seats, won) {
  const s = read(o); s.n++; s.l = won.map(i => seats[i][0]); if (!won.length) s.c++;
  for (const [who, , name] of seats) { const e = s.w.find(x => x[0] === who); if (e) e[1] = clean(name) || e[1]; }
  for (const i of won) { const e = s.w.find(x => x[0] === seats[i][0]); if (e) e[2]++; else s.w.push([seats[i][0], clean(seats[i][2]) || 'Player', 1]); }
  s.w.sort(rank); s.w.length = Math.min(s.w.length, MOST); return s;
}
// Somebody whose page was loaded again is a new person to the room. The name tells who it was, unless that person is still here.
function claim(o, who, name, here) {
  name = clean(name); if (!name || o.w.some(x => x[0] === who)) return o; const old = o.w.find(x => x[1] === name && !here.includes(x[0]))?.[0]; if (!old) return o;
  return { ...o, w: o.w.map(x => x[0] === old ? [who, name, x[2]] : x), l: o.l.map(x => x === old ? who : x) };
}
// In words, for the page to show as text. me: who reads it
const say = (o, me) => o.n ? [...o.w.map(x => [x[0] === me ? 'You' : x[1], x[2]]), ...o.c ? [['Computers', o.c]] : []].map(x => x.join(' ')).join(', ') : '';

const Score = { none, read, add, claim, say, MOST };
if (typeof module !== 'undefined') module.exports = Score; else root.Score = Score;
})(typeof self !== 'undefined' ? self : globalThis);
