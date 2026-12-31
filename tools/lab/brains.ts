// Is the computer cleverer than it was? Some seats at a table are played by ai.ts as it is now and the others by another version, under today's rules.
//   node tools/lab/brains.ts [players, 2,4] [--vs origin/main or now or an ai.ts] [--level hard] [--maps 60] [--set hard.pincer=false,hard.want.castle=1]
// Half the seats are new (one seat with an odd number of players), and every map is played again with the seats swapped, so two equal versions tie exactly.
// --set changes LEVELS on the new side only, and with --vs now that is all there is between them: what is this habit worth?
// Wins are shown against an even share, 1.00×. tune.ts uses this to look for better numbers by itself.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import cp from 'node:child_process';
import { NOW, load, mainFile, passOn, put, sourcesOf } from './versions.ts';

const change = (LEVELS, set) => {
  for (const kv of set) {
    const [k, v] = kv.split('=');
    const q = k.split('.');
    const last = q.pop();
    const o = q.reduce((o, x) => o?.[x], LEVELS);
    if (!o || !(last in o)) throw new Error(`no such setting: ${k}`);
    o[last] = JSON.parse(v);
  }
};
function play({ n, level, old: dir, set, than = [], from, by, to }) {
  // one number for each map: how many wars of the two the new side won, less what an even table would give. And how long they took
  const Sim = load(NOW, 'sim');
  const now = load(NOW, 'ai');
  const old = load(dir, 'ai');
  const out = [];
  const H = 1 / 30;
  change(now.LEVELS, set);
  change(old.LEVELS, than);
  for (let g = from; g < to; g += by) {
    let gain = 0;
    const mins = [];
    for (const swap of [0, 1]) {
      const s = Sim.create({ players: n, seed: 9000 + g * 37, human: false });
      const fresh = s.players.map((p) => (n % 2 ? (p.id === g % n) !== !!swap : p.id % 2 === swap));
      s.clocks = s.players.map((_, i) => i / n);
      const turn = (p) => {
        for (const q of s.players) q.ai = q === p;
        (fresh[p.id] ? now : old).step(s, H, level);
      }; // one seat after the other, as in a real war
      while (s.over === null && s.day < 25) {
        Sim.step(s, H);
        for (const p of s.players) if (p.alive) turn(p);
        for (const p of s.players) p.ai = true;
        s.ev.length = 0;
      }
      if (s.over !== null) gain += fresh[s.over] - fresh.filter(Boolean).length / n;
      mins.push(s.t / 60);
    }
    out.push([gain, ...mins]);
  }
  return out;
}
const run = (o) =>
  new Promise((done, fail) =>
    cp.execFile(
      process.execPath,
      [import.meta.filename, 'play', JSON.stringify(o)],
      { maxBuffer: 1e8 },
      (e, r, err) => (e ? fail(new Error(err || e.message)) : done(JSON.parse(r))),
    ),
  );
const spread = async (o) =>
  (
    await Promise.all(
      Array.from({ length: os.availableParallelism() }, (_, i) =>
        run({ ...o, from: o.from + i, by: os.availableParallelism() }),
      ),
    )
  ).flat();
// share: wins against an even share. off: how far out that could be, 95%
function judge(r) {
  const k = r.length;
  const m = r.reduce((a, x) => a + x[0], 0) / k;
  const sd = Math.sqrt(r.reduce((a, x) => a + (x[0] - m) ** 2, 0) / Math.max(1, k - 1));
  return {
    gain: m,
    se: sd / Math.sqrt(k),
    share: 1 + m,
    off: (1.96 * sd) / Math.sqrt(k),
    mins: r.flatMap((x) => x.slice(1)).sort((a, b) => a - b)[k],
  };
}
// The other version gets a folder of its own, with a sim.ts that passes on today's: they play in one war
function fetch(ref) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brains-'));
  put(fs.existsSync(ref) ? withFile(ref) : sourcesOf(ref === 'now' ? null : ref), dir);
  passOn(mainFile(NOW, 'sim'), mainFile(dir, 'sim'));
  return { dir, drop: () => fs.rmSync(dir, { recursive: true }) };
}
// Somebody's own ai.ts among the other files of today, or an ai.js from before those, which needs only a simulation
function withFile(own) {
  const extension = path.extname(own);
  const ai = { file: 'ai' + extension, text: fs.readFileSync(own, 'utf8') };
  if (extension === '.js') return [ai, { file: 'sim.js', text: '' }];
  return [...sourcesOf(null).filter(({ file }) => file !== ai.file), ai];
}
export { spread, judge, fetch };
if (process.argv[2] === 'play') process.stdout.write(JSON.stringify(play(JSON.parse(process.argv[3]))));
else if (import.meta.main) {
  (async () => {
    const args = process.argv.slice(2);
    const opt = (k, d) => {
      const i = args.indexOf('--' + k);
      return i < 0 ? d : args.splice(i, 2)[1];
    };
    const ref = opt('vs', 'origin/main');
    const level = opt('level', 'normal');
    const maps = +opt('maps', 60);
    const set = opt('set', '').split(',').filter(Boolean);
    const old = fetch(ref);
    console.log(`now${set.length ? ' with ' + set.join(', ') : ''} against ${ref}, ${level}`);
    for (const n of (args[0] || '2,4').split(',').map(Number)) {
      const j = judge(await spread({ n, level, set, from: 0, to: maps, old: old.dir }));
      console.log(
        `  ${n} players, ${2 * maps} wars: the new one wins ${j.share.toFixed(2)}× an even share (could be ${(j.share - j.off).toFixed(2)}–${(j.share + j.off).toFixed(2)}) ${j.share - j.off > 1 ? 'BETTER' : j.share + j.off < 1 ? 'WORSE' : 'same?'}   typical war ${j.mins.toFixed(1)} min`,
      );
    }
    old.drop();
  })().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
