// Does every script keep to the rules of oxlint.config.ts? The same as npm run lint, for verify.js. node test/lint.js
import cp from 'node:child_process';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
const OXLINT = path.join(ROOT, 'node_modules', '.bin', 'oxlint');

const { status, stdout, stderr, error } = cp.spawnSync(OXLINT, ['--format', 'unix'], {
  cwd: ROOT,
  encoding: 'utf8',
});
console.log(status === 0 ? 'ok  ' : 'FAIL', 'lint: every script');
if (status !== 0) {
  console.log(error?.message ?? stdout + stderr);
  process.exitCode = 1;
}
