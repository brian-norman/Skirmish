// Do the types hold, in the game, the Worker and the build? The same as npm run typecheck, for verify.js. node test/types.js
// A file that begins with @ts-nocheck is not looked at.
import cp from 'node:child_process';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
const TSC = path.join(ROOT, 'node_modules', '.bin', 'tsc');
const PROJECTS = { 'the game': '.', 'the Worker': 'worker', 'the build': 'tools' };

for (const [name, folder] of Object.entries(PROJECTS)) {
  const { status, stdout, error } = cp.spawnSync(TSC, ['-p', folder, '--pretty', 'false'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  console.log(status === 0 ? 'ok  ' : 'FAIL', `types: ${name}`);
  if (status === 0) continue;
  console.log(error?.message ?? stdout);
  process.exitCode = 1;
}
