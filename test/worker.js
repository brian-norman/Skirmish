// The real Worker in Cloudflare's local runtime, as `npm run dev` runs it. Resolves once it answers, to { site, stop }.
// file: other settings than wrangler.jsonc. dir: where it keeps its data; without one it gets a folder that goes when it stops.
import cp from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const free = () =>
  new Promise((r) => {
    const q = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = q.address();
      q.close(() => r(port));
    });
  });
export default async ({ file, dir } = {}) => {
  const port = await free();
  const own = dir || fs.mkdtempSync(path.join(os.tmpdir(), 'skirmish-worker-'));
  const site = `http://127.0.0.1:${port}`;
  const d = cp.spawn(
    process.execPath,
    [
      path.join(root, 'node_modules/wrangler/bin/wrangler.js'),
      'dev',
      ...(file ? ['-c', file] : []),
      '--port',
      port,
      '--ip',
      '127.0.0.1',
      '--inspector-port',
      await free(),
      '--show-interactive-dev-session=false',
      '--persist-to',
      own,
    ],
    {
      cwd: root,
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const gone = new Promise((r) => d.on('close', r));
  const kill = () => d.kill();
  process.on('exit', kill);
  const stop = async () => {
    kill();
    await gone;
    process.off('exit', kill);
    if (!dir) fs.rmSync(own, { recursive: true, force: true });
  };
  let log = '';
  d.stdout.on('data', (x) => (log += x));
  d.stderr.on('data', (x) => (log += x));
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 500));
    if (
      await fetch(site + '/relay').then(
        (r) => r.ok,
        () => false,
      )
    ) {
      return { site, stop };
    }
  }
  await stop();
  throw new Error('the Worker did not start:\n' + log);
};
