// The awards at the end of an online war: everyone gets one, all of it is true, and every copy of the war agrees. node test/awards.js
const Sim = require('../public/sim.js'), AI = require('../public/ai.js'), Awards = require('../public/awards.js'), { ally } = Sim;
const ok = (n, v) => { console.log(v ? 'ok  ' : 'FAIL', n); if (!v) process.exitCode = 1; }, copy = s => JSON.parse(JSON.stringify(s)), name = i => 'P' + i, words = s => Awards.of(s).map(a => Awards.say(a, name, 'Blue').join(' | '));
// A war that has just ended with player 0 as the winner. set: what to change about each player
function ended(n, set = [], teams) {
  const s = Sim.create({ players: n, seed: 5, human: false, teams }); s.n = 30 * 400; s.tallied = 400; s.over = 0;
  s.players.forEach((p, i) => { p.alive = !i; if (i) p.place = i + 1; const { deeds, ...more } = set[i] || {}; Object.assign(p, more); Object.assign(p.deeds, { fell: i && 9 - i }, deeds); }); return s;
}
const kinds = s => Awards.of(s).map(a => (a.best ? '' : 'own ') + a.k).join(', ');

{ const s = ended(8); ok('a war in which nobody did anything still has something for all: ' + kinds(s), kinds(s) === 'own flag, last, ' + Array(6).fill('own flag').join(', ') && !/Most|ongest|Robbed/.test(words(s).join())); }
{ const s = ended(2, [{ deeds: { bases: 1 }, taken: 1, by: -1 }, { by: 0, kills: 4 }]); ok('two players: ' + words(s).join('; '), kinds(s) === 'own outs, own kills'); }
{ const s = ended(4, [{ deeds: { robbed: 2, bases: 5 }, kills: 90, lost: 10 }, { deeds: { bases: 4 }, kills: 80, lost: 30 }, { kills: 70, lost: 50 }, {}]); ok('only who has the most is said to: ' + words(s).join('; '), Awards.of(s).every(a => !a.best || ['robbed', 'last'].includes(a.k))); }
{ const s = ended(4, [{}, { kills: 30, lost: 30 }, { kills: 30, lost: 30 }, { kills: 30, lost: 30 }]), a = kinds(s); ok('of several with as many, the first without an award has it: ' + a, a === 'own flag, last, kills, own kills'); ok('a tie falls the same way each time', [1, 2, 3].every(() => kinds(copy(s)) === a)); }
{ const s = ended(5, [{ kills: 90 }, {}, { kills: 40 }, { kills: 30 }, {}]); ok('the flag is for who has nothing else: ' + kinds(s), kinds(s) === 'kills, own kills, own kills, own kills, last'.replace('own kills', 'own flag')); }
{ const s = ended(4, [{ deeds: { bases: 3 } }, { by: 0 }, { by: 1 }, { by: 2 }]), a = Awards.of(s)[2]; ok('names come from the page: ' + words(s).join('; '), a.k === 'outs' && Awards.say(a, name, 'Red')[0] === 'Knocked out P3'); }
{ const s = ended(4, [{ deeds: { bases: 3 } }, { by: 2 }, { by: 3 }, { by: 0 }]); ok('avenging: ' + words(s)[3], words(s)[3] === 'Avenged P1 | Knocked out P2'); }
{ const s = ended(3, [{}, { gave: true }, {}]); ok('who conceded is not the last to fall', !/last/.test(kinds(s))); }
{ const s = ended(3, [{ deeds: { robbed: 2, reign: 99 } }, {}, { deeds: { held: 50 } }]); s.tallied = 200; ok('without a full count nothing is claimed from it: ' + words(s).join('; '), !/rown|stand|day/.test(words(s).join())); }
{ const s = copy(ended(3)); delete s.tallied; for (const p of s.players) { delete p.deeds; delete p.opened; } Sim.fit(s); ok('a war saved before there were awards has them too', words(s).length === 3 && s.players.every(p => p.deeds.held === 0) && !/NaN|undefined/.test(words(s).join())); }
{ const s = ended(8), b = copy(s), m = Sim.mark(s); b.tallied = 1; b.players[0].deeds.reign = 7; ok('the count is no reason to call two copies different', Sim.mark(b) === m); }

// Whole wars between computers, each also played by somebody who comes back in the middle with a copy, and checked against what happened on the way
let wars = 0, same = 0, full = 0, honest = 0, counted = 0; const seen = {};
for (const [n, teams] of [[2], [2], [3], [4], [6], [8], [4, [0, 0, 1, 1]], [6, [0, 1, 2, 0, 1, 2]]]) {
  let s = Sim.create({ players: n, seed: 70 + wars * 13, human: false, teams }), b = null; const bases = Array(n).fill(0), robbed = Array(n).fill(0), fell = [], step = x => { Sim.step(x, 1 / 30); AI.step(x, 1 / 30, 'normal'); };
  while (s.over === null && s.day < 25) { s.ev = []; const crown = s.crown;
    if (s.day >= 12 && s.n % 300 === 0) { s.final ??= s.t; if (b) b.final ??= s.t; const id = s.players.findLast(p => p.alive).id; for (const x of [s, b]) if (x) Sim.apply(x, id, ['yield']); if (s.over !== null) { fell.push(...s.ev.filter(e => e.k === 'out').map(e => e.who)); break; } } // a big war can take very long: from here on somebody concedes every ten seconds
    step(s); if (b) { b.ev = []; step(b); } else if (s.t > 100) b = Sim.fit(copy({ ...s, ev: [] }));
    for (const e of s.ev) if (e.k === 'take' && e.was >= 0) { if (e.b === 'base') bases[e.o]++; if (e.was === crown) robbed[e.o]++; } else if (e.k === 'out') fell.push(e.who); }
  if (s.over === null) { ok(`a war of ${n} ended`, false); continue; }
  const A = Awards.of(s); wars++; b ||= copy(s); same += JSON.stringify(A) === JSON.stringify(Awards.of(b)) && JSON.stringify(A) === JSON.stringify(Awards.of(copy(s))); full += A.length === n && A.every((a, i) => a.who === i && Awards.say(a, name, 'Blue')[0]) && !/NaN|undefined/.test(words(s).join());
  counted += s.players.every(p => p.deeds.bases === bases[p.id] && p.deeds.robbed === robbed[p.id]);
  honest += new Set(A.filter(a => a.best).map(a => a.k)).size === A.filter(a => a.best).length && A.every(a => a.k !== 'last' || a.who === fell.at(-1)) && A.every(a => a.k !== 'bases' || !a.best || a.n === Math.max(...bases)) && A.every(a => a.foe === undefined || !ally(s, a.who, a.foe));
  for (const a of A) { const k = (a.best ? '' : 'own ') + a.k; seen[k] = (seen[k] || 0) + 1; } console.log(`     ${n}${teams ? ' in teams' : ''}: ${words(s).join('; ')}`);
}
ok(`everyone has one award in ${wars} wars`, full === wars); ok('whoever comes back with a copy sees the same', same === wars); ok('the count agrees with what happened', counted === wars); ok('and the awards with the count', honest === wars); console.log('    ', JSON.stringify(seen));
