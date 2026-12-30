import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { build } from '../tools/build.js';

const GAME = path.join(import.meta.dirname, '..', 'dist');
const mime = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  png: 'image/png',
};
// The pages are tested as they are shipped, so the game is built first. verify.js does that once for all the tests it starts, and
// tells them so with this variable.
const BUILT = 'SKIRMISH_BUILT';
async function builtGame() {
  if (!process.env[BUILT]) {
    await build({ to: GAME });
    process.env[BUILT] = '1'; // for whatever this test starts in its turn
  }
  return GAME;
}

// Serves a folder, or the game when none is named. Resolves to the server.
export default async function serve(folder) {
  const root = folder ?? (await builtGame());
  return new Promise((ok) => {
    const s = http.createServer((q, r) => {
      const f = path.join(root, q.url === '/' ? 'index.html' : q.url.slice(1));
      if (!f.startsWith(root) || !fs.existsSync(f)) return r.writeHead(404).end();
      r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'text/plain' });
      fs.createReadStream(f).pipe(r);
    });
    s.listen(0, () => ok(s));
  });
}
export { builtGame };
