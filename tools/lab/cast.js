// Is every temper (TEMPERS in ai.ts) a real somebody? Each must win its share, and play so differently that a person could tell.
//   node tools/lab/cast.js [players, 4] [wars, 160] [level, normal] [raider.guard=0.5,warlord.likes.base=2, to try other numbers]
// Under each temper: how far it is from the average of all, in the usual gaps between equal computers (USUAL in metrics.js). Beyond 0.5 somebody would notice.
// test/wars/cast.test.ts asks the same, and fails if one of them is nobody.
import { farm, isHand, work } from './farm.ts';
import * as Sim from '../../src/sim.ts';
import * as AI from '../../src/ai.ts';
import * as P from './strategies.js';
import * as M from './metrics.js';

const H = 1 / 30;

function tryNumbers(set) {
  for (const [k, v] of set
    .split(',')
    .filter(Boolean)
    .map((x) => x.split('='))) {
    const q = k.split('.');
    const last = q.pop();
    const o = q.reduce((o, x) => (o[x] ||= {}), AI.TEMPERS);
    o[last] = v === 'true' ? true : v === 'false' ? false : +v;
  }
}

function play({ g, n, level }) {
  const s = Sim.create({ players: n, seed: 4000 + g * 41, human: false });
  const eyes = P.watcher(Sim, s);
  while (s.over === null && s.day < 25) {
    Sim.step(s, H);
    AI.step(s, H, level);
    for (const e of s.ev) eyes.event(e);
    s.ev.length = 0;
    if (s.n % 150 === 0) eyes.look();
  }
  return eyes.done().map((did, i) => ({ who: s.players[i].temper, won: s.over === i, did }));
}

// Each temper: whether it wins its share and is somebody, and a line that says so.
export async function judgeCast({ n = 4, wars = 160, level = 'normal', args = [] } = {}) {
  const jobs = Array.from({ length: wars }, (_, g) => ({ g, n, level }));
  const all = (await farm(import.meta.filename, jobs, { args })).flat();
  const ks = Object.keys(M.USUAL);
  const z = (list, k) => (M.mean(list.map((r) => r.did[k])) - M.mean(all.map((r) => r.did[k]))) / M.USUAL[k];
  const want = n < 3 ? [0.8, 1.2] : [0.6, 1.5];
  return Object.keys(AI.TEMPERS).flatMap((who) => {
    const mine = all.filter((r) => r.who === who);
    if (!mine.length) return [];
    const won = mine.filter((r) => r.won).length;
    const [lo, hi] = M.share(won, mine.length).map((v) => (v / 100) * n);
    const traits = ks
      .map((k) => [k, z(mine, k)])
      .filter((t) => Math.abs(t[1]) >= 0.25)
      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    const good = !(hi < want[0] || lo > want[1] || !traits.some((t) => Math.abs(t[1]) >= 0.5));
    const line = `${who.padEnd(9)}${((won / mine.length) * n).toFixed(2)}× (${lo.toFixed(2)}–${hi.toFixed(2)})   ${traits.map(([k, v]) => `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)} ${P.TRAITS[k]}`).join(', ') || 'nobody could tell it from the others'}`;
    return [{ who, good, line }];
  });
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const set = args.find((a) => a.includes('=')) || '';
  tryNumbers(set);
  if (isHand) work(play);
  else {
    const n = +args[0] || 4;
    const wars = +args[1] || 160;
    const level = args[2]?.includes('=') ? 'normal' : args[2] || 'normal';
    const cast = await judgeCast({ n, wars, level, args });
    console.log(
      `${n} players, ${level}, ${wars} wars${set && ', ' + set}. An even share is 1.00×, the aim 0.6–1.5×${n < 3 ? ' (0.8–1.2 in a duel)' : ''}`,
    );
    for (const { good, line } of cast) console.log(good ? 'ok  ' : 'FAIL', line);
    if (cast.some(({ good }) => !good)) process.exitCode = 1;
  }
}
