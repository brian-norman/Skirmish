// The real Worker in Cloudflare's local runtime, as `npm run dev` runs it.
import cp from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { experimental_readRawConfig as readSettings, type Unstable_RawConfig } from 'wrangler';
import { builtGame } from './serve.ts';

const ROOT = path.join(import.meta.dirname, '../..');
const WRANGLER = path.join(ROOT, 'node_modules/wrangler/bin/wrangler.js');
const LONGEST_START = 30_000;
const LOOK_EVERY = 100;
const inRoot = (file: string) => path.join(ROOT, file);

interface Options {
  // Other settings than wrangler.jsonc.
  file?: string;
  // Where it keeps its data. Without one it gets a folder that goes when it stops.
  dir?: string;
}

export interface RunningWorker {
  // Without a slash at the end.
  site: string;
  stop: () => Promise<void>;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const freePort = () =>
  new Promise<number>((resolve) => {
    const server = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address() as net.AddressInfo;
      server.close(() => resolve(port));
    });
  });

const answers = (site: string) =>
  fetch(`${site}/relay`).then(
    (response) => response.ok,
    () => false,
  );

// The settings of wrangler.jsonc without its build command, because tests build dist/ once up front.
function configWithoutBuild(folder: string): string {
  const { previews, $schema, build, ...rest } = readSettings({
    config: inRoot('wrangler.jsonc'),
  }).rawConfig;
  const config: Unstable_RawConfig = {
    ...rest,
    main: inRoot(rest.main!),
    assets: { ...rest.assets, directory: inRoot(rest.assets!.directory!) },
  };
  const file = path.join(folder, 'wrangler.json');
  fs.writeFileSync(file, JSON.stringify(config));
  return file;
}

async function spawnWrangler(port: number, data: string, file: string) {
  const ports = ['--ip', '127.0.0.1', '--port', String(port), '--inspector-port', String(await freePort())];
  const rest = ['--show-interactive-dev-session=false', '--persist-to', data];
  return cp.spawn(process.execPath, [WRANGLER, 'dev', '-c', file, ...ports, ...rest], {
    cwd: ROOT,
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

// Resolves once it answers.
export async function startWorker({ file, dir }: Options = {}): Promise<RunningWorker> {
  await builtGame();
  const port = await freePort();
  const site = `http://127.0.0.1:${port}`;
  const data = dir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'skirmish-worker-'));
  const settings = file ?? configWithoutBuild(data);
  const wrangler = await spawnWrangler(port, data, settings);
  const gone = new Promise((resolve) => wrangler.on('close', resolve));
  const kill = () => wrangler.kill();
  process.on('exit', kill);

  const stop = async () => {
    kill();
    await gone;
    process.off('exit', kill);
    if (!dir) fs.rmSync(data, { recursive: true, force: true });
  };

  let log = '';
  wrangler.stdout.on('data', (text) => (log += text));
  wrangler.stderr.on('data', (text) => (log += text));
  for (let waited = 0; waited < LONGEST_START; waited += LOOK_EVERY) {
    await pause(LOOK_EVERY);
    if (await answers(site)) return { site, stop };
  }
  await stop();
  throw new Error(`the Worker did not start:\n${log}`);
}
