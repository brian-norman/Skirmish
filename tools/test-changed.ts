// The tests that a change can break: npm run test:changed. By the files that differ from origin/main, or from another commit with
//   npm run test:changed -- HEAD~1
// Work not yet committed always counts. test-choice.ts says which tests those are.
import cp from 'node:child_process';
import path from 'node:path';
import { testRuns, type TestRun } from './test-choice.ts';

const ROOT = path.join(import.meta.dirname, '..');

/** Runs some tests, and says whether they passed. */
function passes({ command, args }: TestRun) {
  console.log(`\n> ${command} ${args.join(' ')}`);
  const { status } = cp.spawnSync(path.join(ROOT, 'node_modules/.bin', command), args, {
    cwd: ROOT,
    stdio: 'inherit',
  });
  return status === 0;
}

/** The lines that git answers with. */
const git = (...args: string[]) =>
  cp.execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);

const since = process.argv[2] ?? 'origin/main';
// Like the runners, from where the branch began, so that what others have done on main meanwhile does not count.
const [start] = git('merge-base', since, 'HEAD');
const changed = [...git('diff', '--name-only', start), ...git('ls-files', '--others', '--exclude-standard')];

// All of them, also after one that fails.
const results = testRuns(changed, start).map(passes);
process.exitCode = results.every(Boolean) ? 0 : 1;
