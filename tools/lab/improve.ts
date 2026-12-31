// One page on how the game is doing, to find what to improve and to judge what was changed: node tools/lab/improve.ts [--vs origin/main] [--quick]
// It only runs the other tools, one after the other as each uses every core. .claude/skills/improve-sim says how to work with it. --quick: fewer wars, for a first look.
import cp from 'node:child_process';
import path from 'node:path';

const args = process.argv.slice(2);
const i = args.indexOf('--vs');
const ref = i < 0 ? null : args[i + 1];
const quick = args.includes('--quick');
const wars = quick ? 60 : 160;
const t0 = Date.now();
const run = (title, file, ...a) => {
  if (title) console.log(`\n=== ${title}\n    node tools/lab/${file} ${a.join(' ')}`);
  const r = cp.spawnSync(process.execPath, [path.join(import.meta.dirname, file), ...a.map(String)], {
    encoding: 'utf8',
    maxBuffer: 1e8,
  });
  if (title) process.stdout.write(r.stdout);
  if (r.status && !/FAIL|MISS/.test(r.stdout)) process.stdout.write(r.stderr);
  return r.stdout;
};
const vs = ref ? ['--vs', ref] : [];
run('Speed', 'speed.ts', ...(ref ? [ref] : []));
const card = run('Short, dramatic, fair, varied', 'lab.ts', '2,4', '--wars', wars, ...vs);
const skill = run('Does the better computer win?', 'lab.ts', '2,4', '--suite', 'skill', '--wars', wars);
const cast = run('Is every rival somebody?', 'cast.ts', 4, wars);
if (ref) {
  run(
    'Is the computer cleverer?',
    'brains.ts',
    '2,4',
    '--vs',
    ref,
    '--level',
    'hard',
    '--maps',
    quick ? 30 : 80,
  );
}
const aims = ref ? run('', 'lab.ts', '2,4', '--wars', wars) : ''; // a comparison does not say what misses its aim. These wars are kept, so asking is free
let who = '';
const lines = [card, aims, skill, cast]
  .join('\n')
  .split('\n')
  .map((l) => {
    who = (/^(?:skill, )?(\d players)/.exec(l) || [null, who])[1];
    return [who, l];
  });
const pick = (re) => lines.filter((l) => re.test(l[1])).map((l) => `  ${l[0]}  ${l[1].trim()}`);
console.log(`\n=== In short (${((Date.now() - t0) / 60000).toFixed(0)} min)`);
for (const [say, re] of ref
  ? [
      ['Better', /^ BETTER/],
      ['Worse: explain it or drop it', /^ WORSE/],
      ['Outside its aim', /^ MISS |^FAIL/],
    ]
  : [['To improve', /^ MISS|^FAIL/]]) {
  const l = pick(re);
  console.log(`${say}: ${l.length ? '\n' + l.join('\n') : 'nothing'}`);
}
