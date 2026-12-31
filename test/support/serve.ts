// Serves the built game, or any folder, from a port of its own.
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { build } from '../../tools/build.ts';

const GAME = path.join(import.meta.dirname, '../../dist');
const TYPES: Record<string, string> = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  png: 'image/png',
};
/**
 * The pages are tested as they are shipped, so the game is built first. Once is enough for all the tests of a run, whose processes
 * inherit this variable from the one that did it.
 */
const BUILT = 'SKIRMISH_BUILT';

/** The folder of the game as it is now, built. */
export async function builtGame() {
  if (!process.env[BUILT]) {
    await build({ to: GAME });
    process.env[BUILT] = '1';
  }
  return GAME;
}

/** Something that is being served. */
export interface Served {
  /** With a slash at the end. */
  url: string;
  stop: () => Promise<void>;
}

/** Sends one file. */
function answer(folder: string, request: http.IncomingMessage, response: http.ServerResponse) {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  const file = path.join(folder, pathname === '/' ? 'index.html' : pathname.slice(1));
  if (!file.startsWith(folder) || !fs.existsSync(file)) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'content-type': TYPES[path.extname(file).slice(1)] ?? 'text/plain' });
  fs.createReadStream(file).pipe(response);
}

/** The game, unless a folder is named. */
export async function serve(folder?: string): Promise<Served> {
  const root = folder ?? (await builtGame());
  const server = http.createServer((request, response) => answer(root, request, response));
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  const stop = () =>
    new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  return { url: `http://localhost:${port}/`, stop };
}
