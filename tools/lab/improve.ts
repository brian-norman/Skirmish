// One page on how the game is doing, to find what to improve and to judge what was changed: node tools/lab/improve.ts [--vs origin/main] [--quick]
// It only runs the other tools, one after the other as each uses every core. .claude/skills/improve-sim says how to work with it. --quick: fewer wars, for a first look.
import cp from 'node:child_process';
import path from 'node:path';

const args = process.argv.slice(2);
const refIndex = args.indexOf('--vs');
const ref = refIndex < 0 ? null : args[refIndex + 1];
const isQuick = args.includes('--quick');
const wars = String(isQuick ? 60 : 160);
const maps = String(isQuick ? 30 : 80);

/** Runs an instrument, and returns what it printed. */
function run(file: string, ...settings: string[]) {
  const { status, stdout, stderr } = cp.spawnSync(
    process.execPath,
    [path.join(import.meta.dirname, file), ...settings],
    { encoding: 'utf8', maxBuffer: 1e8 },
  );
  return { stdout, complaints: status && !/FAIL|MISS/.test(stdout) ? stderr : '' };
}

/** The same, for all to see under a title. */
function show(title: string, file: string, ...settings: string[]) {
  console.log(`\n=== ${title}\n    node tools/lab/${file} ${settings.join(' ')}`);
  const { stdout, complaints } = run(file, ...settings);
  process.stdout.write(stdout + complaints);
  return stdout;
}

/** The lines of some reports, each after the number of players it is about. */
function linesByPlayers(reports: string[]) {
  let players = '';
  return reports
    .join('\n')
    .split('\n')
    .map((line) => {
      players = /^(?:skill, )?(\d players)/.exec(line)?.[1] ?? players;
      return { players, line };
    });
}

const began = Date.now();
const against = ref ? ['--vs', ref] : [];
show('Speed', 'speed.ts', ...(ref ? [ref] : []));
const card = show('Short, dramatic, fair, varied', 'lab.ts', '2,4', '--wars', wars, ...against);
const skill = show('Does the better computer win?', 'lab.ts', '2,4', '--suite', 'skill', '--wars', wars);
const cast = show('Is every rival somebody?', 'cast.ts', '4', wars);
if (ref) {
  const settings = ['2,4', '--vs', ref, '--level', 'hard', '--maps', maps];
  show('Is the computer cleverer?', 'brains.ts', ...settings);
}
let aims = '';
if (ref) {
  // A comparison does not say what misses its aim. These wars are kept, so asking is free.
  const { stdout, complaints } = run('lab.ts', '2,4', '--wars', wars);
  aims = stdout;
  process.stdout.write(complaints);
}

const lines = linesByPlayers([card, aims, skill, cast]);
const headings: [title: string, pattern: RegExp][] = ref
  ? [
      ['Better', /^ BETTER/],
      ['Worse: explain it or drop it', /^ WORSE/],
      ['Outside its aim', /^ MISS |^FAIL/],
    ]
  : [['To improve', /^ MISS|^FAIL/]];
console.log(`\n=== In short (${((Date.now() - began) / 60000).toFixed(0)} min)`);
for (const [title, pattern] of headings) {
  const found = lines
    .filter(({ line }) => pattern.test(line))
    .map(({ players, line }) => `\n  ${players}  ${line.trim()}`);
  console.log(`${title}: ${found.join('') || 'nothing'}`);
}
