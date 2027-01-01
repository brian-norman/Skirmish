'use strict';
// One award for everyone when an online war is over, people and computers, winners and losers.
// Worked out from the state alone and without chance, so every browser in the room says the same, even one that came back late.
(root => {
const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`, span = n => n < 60 ? many(n, 'second') : `${Math.floor(n / 60)} min${n % 60 ? ` ${n % 60} s` : ''}`;
// Held by whoever has the most, and never by anyone else. In order: a player who leads in several gets the first.
// of: their number, out of the facts below. least: less than this is nothing to boast about.
const BEST = [
  { k: 'robbed', least: 1, title: 'Robbed the crown', fact: n => `${many(n, 'building')} taken from its wearer` },
  { k: 'bases', least: 2, title: 'Most bases taken', fact: n => many(n, 'rival base') },
  { k: 'outs', least: 2, title: 'Most rivals knocked out', fact: n => many(n, 'rival') },
  { k: 'last', least: 1, title: 'Last to fall', fact: n => `Held out until day ${n}` },
  { k: 'held', least: 10, title: 'Longest last stand', fact: n => `${span(n)} with one base left` },
  { k: 'reign', least: 15, title: 'Wore the crown longest', fact: span },
  { k: 'kills', least: 10, title: 'Most troops beaten', fact: n => many(n, 'troop') },
  { k: 'opened', least: 2, title: 'Most crates opened', fact: n => many(n, 'crate') },
  { k: 'odds', least: 1.2, title: 'Sharpest fighter', fact: n => `${n.toFixed(1)} beaten for each one lost` },
  { k: 'taken', least: 3, title: 'Most buildings taken', fact: n => many(n, 'building') },
];
// For whoever leads in nothing: something that is true of them, whatever the others did. The last one always is.
const OWN = [
  { k: 'avenged', least: 1, title: (n, a, name) => `Avenged ${name(a.friend)}`, fact: (n, a, name) => `Knocked out ${name(a.foe)}` },
  { k: 'outs', least: 1, title: (n, a, name) => `Knocked out ${name(a.foe)}` },
  { k: 'bases', least: 1, title: () => 'Captured a rival base' },
  { k: 'held', least: 5, title: () => 'Made a last stand', fact: n => `${span(n)} with one base left` },
  { k: 'reign', least: 5, title: () => 'Wore the crown', fact: n => `For ${span(n)}` },
  { k: 'opened', least: 1, title: n => `Opened ${n === 1 ? 'a crate' : many(n, 'crate')}` },
  { k: 'kills', least: 1, title: n => `Beat ${many(n, 'rival troop')}` },
  { k: 'taken', least: 1, title: n => `Took ${many(n, 'building')}` },
  { k: 'flag', least: 0, title: (n, a, name, colour) => `Flew the ${colour.toLowerCase()} flag` },
];
// What there is to know about each player. An older page that had the war for a while did not keep count of `deeds`: then do without.
function facts(s) {
  const whole = s.tallied >= Math.floor(s.n / 30) - 1, fallen = s.players.filter(p => !p.alive), last = Math.min(...fallen.map(p => p.place));
  return s.players.map(p => {
    const d = whole ? p.deeds : {}, out = s.players.filter(q => q.by === p.id), kin = q => s.players.filter(r => r.by === q.id && r.id !== p.id).sort((a, b) => (b.team === p.team) - (a.team === p.team) || a.id - b.id)[0];
    const foe = out.find(kin), f = { robbed: d.robbed, bases: d.bases, held: d.held, reign: d.reign, outs: out.length, kills: p.kills, opened: p.opened, taken: p.taken, odds: p.kills >= 10 ? p.kills / Math.max(1, p.lost) : 0,
      last: fallen.length > 1 && !p.alive && !p.gave && p.place === last ? d.fell : 0, avenged: foe ? 1 : 0, flag: 0 };
    for (const k in f) f[k] ||= 0; return { f, foe: (foe || out[0])?.id, friend: foe && kin(foe).id }; });
}
// [{ who, k, n, best, foe, friend }], one for each player, by seat. Plain data; say() puts it in words.
function of(s) {
  const F = facts(s), got = s.players.map(() => null), used = new Set(), give = (i, A, best) => { got[i] = { who: i, k: A.k, n: F[i].f[A.k], best, foe: F[i].foe, friend: F[i].friend }; used.add(A.k); };
  for (const A of BEST) { const top = Math.max(A.least, ...F.map(x => x.f[A.k])), i = F.findIndex((x, i) => !got[i] && x.f[A.k] === top); if (i >= 0) give(i, A, true); } // of several with as many, the first who has none yet
  got.forEach((a, i) => { if (a) return; const can = OWN.filter(A => F[i].f[A.k] >= A.least); give(i, can.find(A => A.k !== 'flag' && !used.has(A.k)) || can[0], false); }); // rather something nobody else has, but the flag only for want of anything else
  return got;
}
// In words: [title, fact or '']. name: gives a player's name. colour: the name of the player's own colour.
function say(a, name, colour) { const A = (a.best ? BEST : OWN).find(x => x.k === a.k); return a.best ? [A.title, A.fact(a.n)] : [A.title(a.n, a, name, colour), A.fact?.(a.n, a, name) || '']; }

const Awards = { of, say, BEST, OWN };
if (typeof module !== 'undefined') module.exports = Awards; else root.Awards = Awards;
})(typeof self !== 'undefined' ? self : globalThis);
