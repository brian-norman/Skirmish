// Looks for better numbers for the computer by itself: tries one change to a level at a time against the level as it is, and keeps what clearly wins more.
//   node tools/lab/tune.js [hard] [--minutes 10] [--players 2,4] [--only guard,share] [--set hard.nerve=1.1,...]
// Prints what to put in LEVELS (ai.ts) and changes no file. --set starts from other numbers, such as the last run's. A stronger computer is not always a better
// game: judge what it finds with lab.js before keeping it (.claude/skills/improve-sim).
import { spread, judge, fetch } from './brains.js';
import * as AI from '../../src/ai.ts';

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf('--' + k);
  return i < 0 ? d : args.splice(i, 2)[1];
};
const minutes = +opt('minutes', 10);
const sizes = opt('players', '2,4').split(',').map(Number);
const only = opt('only', '').split(',').filter(Boolean);
const set = opt('set', '').split(',').filter(Boolean);
const level = args[0] || 'hard';
const t0 = Date.now();
const left = () => minutes * 60 - (Date.now() - t0) / 1000;
const fixed = new Set(['think', 'temper', 'mission', 'firstRaid', 'aim']); // how quick and how different they are is a matter of difficulty and fun, not of strength
const L = AI.LEVELS[level];
const now = {};
const name = (k) => `${level}.${k}`;
for (const k in L) {
  if (!fixed.has(k)) {
    if (typeof L[k] === 'object') for (const q in L[k]) now[k + '.' + q] = L[k][q];
    else now[k] = L[k];
  }
}
for (const kv of set) {
  const [k, v] = kv.split('=');
  now[k.replace(level + '.', '')] = JSON.parse(v);
}
const steps = (k, v) =>
  typeof v === 'boolean'
    ? [!v]
    : k.startsWith('want')
      ? [v - 0.7, v + 0.7]
      : v === 0
        ? [k === 'mass' ? 0.4 : 1]
        : [v * 0.7, v * 1.35]
            .map((x) => (Number.isInteger(v) && v > 2 ? Math.round(x) : +x.toFixed(2)))
            .filter((x) => x !== v && !(['share', 'loot', 'mass'].includes(k) && x > 1));
const written = (o) =>
  Object.entries(o).map(([k, v]) => `${name(k)}=${JSON.stringify(+v === v ? +v.toFixed(2) : v)}`);
(async () => {
  const old = fetch('now');
  const kept = [];
  let queue = Object.keys(now)
    .filter((k) => !only.length || only.includes(k))
    .flatMap((k) => steps(k, now[k]).map((v) => [k, v]));
  let round = 0;
  while (queue.length && left() > 0) {
    const [k, v] = queue.shift();
    const r = Object.fromEntries(sizes.map((n) => [n, []]));
    const than = written(now);
    const mine = written({ ...now, [k]: v });
    let z = 0;
    let say = '';
    // A race: a few maps for everyone, more only for those who may still turn out well. Fresh maps every time, so nothing is chosen for suiting one map
    for (const maps of [32, 64, 128]) {
      for (const n of sizes) {
        r[n].push(
          ...(await spread({
            n,
            level,
            set: mine,
            than,
            from: round,
            to: round + (n > 2 ? maps / 2 : maps),
            old: old.dir,
          })),
        );
      }
      round += maps;
      const js = sizes.map((n) => judge(r[n]));
      const all = js.reduce((a, j) => a + j.gain / Math.max(1e-9, j.se * j.se), 0);
      const w = js.reduce((a, j) => a + 1 / Math.max(1e-9, j.se * j.se), 0);
      z = all / Math.sqrt(w);
      say = sizes.map((n, i) => `${n}: ${js[i].share.toFixed(2)}×`).join('  ');
      if (z < 0.6 || js.some((j) => j.share + j.off < 1)) break;
    }
    const good = z > 2.2 && r[sizes[0]].length > 100;
    console.log(`${good ? 'KEEP' : '    '} ${k} ${now[k]} → ${v}   ${say}   (${z.toFixed(1)})`);
    if (good) {
      now[k] = v;
      kept.push(`${k}=${v}`);
      queue = queue.filter((q) => q[0] !== k);
      queue.push(
        ...steps(k, v)
          .filter(() => typeof v !== 'boolean')
          .map((x) => [k, x]),
      );
    } // and perhaps further the same way
  }
  old.drop();
  console.log(
    kept.length
      ? `\nkept: ${kept.join(', ')}\n--set ${written(now).join(',')}`
      : '\nnothing beats what is there',
  );
  if (queue.length) console.log(`out of time with ${queue.length} left to try`);
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
