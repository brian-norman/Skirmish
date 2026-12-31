// The tests that a change can break: npm run test:changed. By the files that differ from origin/main, or from another commit with
//   npm run test:changed -- HEAD~1
// Work not yet committed always counts. Which tests those are, each runner tells from what its tests import. The page tests and
// those of the server import no game, but use the one that was built, so whatever goes into that calls for all of them.
import cp from 'node:child_process';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
const SHIPPED =
  /^(src\/|public\/|worker\/|index\.html$|tools\/build\.ts$|(vite|playwright)\.config\.ts$|wrangler\.jsonc$|package(-lock)?\.json$)/;
const since = process.argv[2] ?? 'origin/main';

function run(command, args) {
  console.log(`\n> ${command} ${args.join(' ')}`);
  const { status } = cp.spawnSync(path.join(ROOT, 'node_modules/.bin', command), args, {
    cwd: ROOT,
    stdio: 'inherit',
  });
  return status === 0;
}

const git = (...args) =>
  cp.execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
// Like the runners, from where the branch began, so that what others have done on main meanwhile does not count.
const [start] = git('merge-base', since, 'HEAD');
const changed = [...git('diff', '--name-only', start), ...git('ls-files', '--others', '--exclude-standard')];

const everyPage = changed.some((file) => SHIPPED.test(file));

const results = [run('vitest', ['run', '--changed', start, '--passWithNoTests'])];
if (everyPage) results.push(run('vitest', ['run', '--project', 'server']));
results.push(
  run('playwright', ['test', ...(everyPage ? [] : ['--pass-with-no-tests', `--only-changed=${start}`])]),
);
process.exitCode = results.every(Boolean) ? 0 : 1;
