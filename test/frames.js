// How long does a frame take in a crowded war? node test/frames.js [commit to compare with, e.g. origin/main]
// The real page and its own loop, in two late wars of eight, with the camera still, moving and zooming, by day and at night. Each frame counts until its last pixel
// is drawn. There is no graphics card here, so filling the screen looks dearer than it is on a phone; the worst frame is what people feel as a stutter. Prints, never fails.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import cp from 'node:child_process';
import { chromium } from 'playwright';
import serve, { builtGame } from './serve.js';
import { build } from '../tools/build.js';
import * as Sim from '../src/sim.ts';
import * as AI from '../src/ai.ts';

const ref = process.argv[2];
const H = 1 / 30;
const N = 60;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'frames-'));
const VIEWS = { phone: [390, 844], desktop: [1440, 900] };
const wars = [
  [500, 'island'],
  [531, 'plains'],
].map(([seed, shape]) => {
  const s = Sim.create({ players: 8, seed, shape, human: false });
  while (s.over === null && s.day < 7) {
    Sim.step(s, H);
    AI.step(s, H, 'normal');
    s.ev.length = 0;
  }
  return JSON.stringify(s);
});

function scene([json, move, hour, N]) {
  // in the page
  const s = Sim.fit(JSON.parse(json));
  const D = Sim.RULES.daySeconds;
  const real = (self.realFrame ||= self.requestAnimationFrame.bind(self));
  const g = document.getElementById('map').getContext('2d');
  const cam = __game.cam;
  s.t = (Math.floor(s.t / D) + hour / 24) * D;
  s.day = Math.floor(s.t / D);
  self.requestAnimationFrame = (f) => {
    self.next = f;
    return 0;
  }; // from here on we say when a frame is due
  return new Promise((done) =>
    real(() =>
      real(async () => {
        __game.begin(s, 'normal');
        const out = [];
        const fit = Math.min(innerWidth / (s.w + 60), innerHeight / (s.h + 60));
        const near = Math.min(1.15, Math.max(0.62, Math.min(innerWidth, innerHeight) / 760));
        const b = s.structs.find((b) => b.k === 'base');
        for (let i = -20; i < N; i++) {
          const u = Math.max(0, i) / N;
          cam.z = move === 'zoom' ? fit * Math.pow(near / fit, 0.5 - 0.5 * Math.cos(u * Math.PI * 2)) : near;
          cam.x = move === 'still' ? b.x : move === 'pan' ? s.w * (0.2 + 0.6 * u) : s.w / 2;
          cam.y = move === 'still' ? b.y : s.h / 2;
          const from = performance.now();
          self.next(from);
          g.getImageData(0, 0, 1, 1);
          if (i >= 0) out.push(performance.now() - from);
          await new Promise((r) => setTimeout(r, 1));
        }
        done(out.sort((a, b) => a - b));
      }),
    ),
  );
}
// The game at another commit, ready to be served. One from when it was plain scripts in public/ needs no build.
async function gameAt(ref) {
  const from = path.join(tmp, 'then');
  const to = path.join(tmp, 'dist');
  fs.mkdirSync(from);
  cp.execSync(`git archive ${JSON.stringify(ref)} | tar -x -C ${JSON.stringify(from)}`, {
    cwd: path.join(import.meta.dirname, '..'),
  });
  if (!fs.existsSync(path.join(from, 'src'))) return path.join(from, 'public');
  await build({ root: from, to });
  return to;
}
async function time(dir) {
  const srv = await serve(dir);
  const browser = await chromium.launch();
  const got = {};
  for (const [name, [width, height]] of Object.entries(VIEWS)) {
    const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
    const here = `http://localhost:${srv.address().port}/`;
    p.on('pageerror', (e) => console.log('page error:', e.message));
    await p.route(
      (u) => !u.href.startsWith(here),
      (r) => r.abort(),
    );
    await p.goto(here);
    await p.waitForFunction(() => !!self.__game);
    for (const [move, hour] of [
      ['still', 8],
      ['still', 20],
      ['pan', 8],
      ['zoom', 8],
      ['pan', 20],
      ['zoom', 20],
    ]) {
      const v = [];
      for (const w of wars) v.push(await p.evaluate(scene, [w, move, hour, N]));
      got[`${name}, ${move}${hour > 12 ? ', night' : ''}`] = [
        v.reduce((n, l) => n + l[N >> 1], 0) / v.length,
        Math.max(...v.map((l) => l[N - 1])),
      ];
    }
    await p.close();
  }
  await browser.close();
  srv.close();
  return got;
}
(async () => {
  const now = await time(await builtGame());
  let was = null;
  if (ref) {
    was = await time(await gameAt(ref));
  }
  console.log(
    `milliseconds a frame, in the middle and at worst, with ${wars.map((w) => JSON.parse(w).troops.length).join(' and ')} troops${ref ? `, and before (${ref})` : ''}`,
  );
  const say = (v) => v.map((n) => n.toFixed(1).padStart(7)).join('');
  for (const k in now) console.log(`  ${k.padEnd(22)}${say(now[k])}${was ? `   before ${say(was[k])}` : ''}`);
  fs.rmSync(tmp, { recursive: true });
})();
