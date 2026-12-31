// Plays the running game from a script: one command per line on stdin. See SKILL.md for the list.
// node .claude/skills/run-skirmish/driver.js [--phone] [--dark] [--calm] [--rooms] [--url URL] [--out DIR] < script
import { chromium, devices } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import readline from 'node:readline';
import { serve } from '../../../test/support/serve.ts';
import { startWorker } from '../../../test/support/worker.ts';

const arg = process.argv.slice(2);
const has = (f) => arg.includes(f);
const val = (f) => (has(f) ? arg[arg.indexOf(f) + 1] : null);
const out = path.resolve(val('--out') || path.join(os.tmpdir(), 'skirmish-shots'));
const phone = has('--phone');
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(out, { recursive: true });
let site = val('--url');
let stop = () => {};
let browser;
let who = 'a';
let shots = 0;
const pages = {};
const errs = [];

async function person(name) {
  // each one is a separate browser, so saves and settings are not shared
  const c = await browser.newContext({
    ...(phone ? devices['iPhone 13'] : { viewport: { width: 1280, height: 800 } }),
    colorScheme: has('--dark') ? 'dark' : 'light',
    reducedMotion: has('--calm') ? 'reduce' : 'no-preference',
  });
  const p = await c.newPage();
  p.on('pageerror', (e) => errs.push(`${name}: ${e.message}`));
  p.on(
    'console',
    (m) =>
      m.type() === 'error' &&
      !(
        /^Failed to load/.test(m.text()) && !m.location().url.startsWith(site)
      ) /* the web font may be out of reach */ &&
      errs.push(`${name}: ${m.text()} ${m.location().url}`),
  );
  await p.goto(site);
  await p.waitForFunction(() => !!self.__game);
  if (phone) p.cdp = await c.newCDPSession(p);
  return (pages[name] = p);
}
const P = () => pages[who];
// A spot: `640,400` is screen pixels, `@900,500` is the map, `base` your base, `enemy` the nearest rival base. Add an offset in map units: base+60,-20
async function spot(t) {
  const m = /^(?:(base|enemy)(?:\+(-?[\d.]+),(-?[\d.]+))?|(@)?(-?[\d.]+),(-?[\d.]+))$/.exec(t || '');
  if (!m) throw new Error('not a spot: ' + t);
  if (m[5] !== undefined && !m[4]) return [+m[5], +m[6]];
  return P().evaluate(
    ([k, dx, dy, x, y]) => {
      const { s, me, cam } = __game;
      if (k) {
        if (!s.structs.some((b) => b.k === 'base' && (k === 'base') === (b.o === me))) {
          throw new Error('there is no ' + (k === 'base' ? 'base of yours' : 'enemy base') + ' left');
        }
        const b = s.structs.filter((b) => b.k === 'base');
        const my = b.find((q) => q.o === me);
        const at = my || __game.cam;
        const d = (q) => Math.hypot(q.x - at.x, q.y - at.y);
        const q = k === 'base' ? my : b.filter((q) => q.o !== me).sort((a, b) => d(a) - d(b))[0];
        x = q.x + dx;
        y = q.y + dy;
      }
      return [(x - cam.x) * cam.z + innerWidth / 2, (y - cam.y) * cam.z + innerHeight / 2, x, y];
    },
    [m[1], +(m[2] || 0), +(m[3] || 0), +m[5], +m[6]],
  );
}
async function reach(t) {
  const q = await spot(t);
  const v = P().viewportSize();
  const hit = await P().evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, q);
  if (hit !== 'map') {
    throw new Error(
      `${t} is at ${q.slice(0, 2).map(Math.round)} on a ${v.width}x${v.height} screen, ${hit === undefined ? 'off it' : `under "${hit}"`}. Use look first`,
    );
  }
  return q;
}
const finger = (type, x, y) =>
  P().cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
const down = async (x, y) => {
  if (phone) return finger('touchStart', x, y);
  await P().mouse.move(x, y);
  await P().mouse.down();
};
const move = (x, y) => (phone ? finger('touchMove', x, y) : P().mouse.move(x, y));
const up = () => (phone ? finger('touchEnd') : P().mouse.up());
const slide = async (a, b) => {
  for (let i = 1; i <= 12; i++) {
    await move(a[0] + ((b[0] - a[0]) * i) / 12, a[1] + ((b[1] - a[1]) * i) / 12);
    await nap(16);
  }
};

const DO = {
  async as([n]) {
    who = n;
    if (!pages[n]) await person(n);
  },
  async play([rivals = '3', level = 'normal', seed]) {
    // the menu, or an exact map when a seed is given
    if (seed) {
      await P().evaluate(
        ([n, l, s]) => __game.begin(Sim.create({ players: +n + 1, seed: +s }), l),
        [rivals, level, seed],
      );
    } else {
      if (!(await P().isVisible('#soloBtn'))) throw new Error('the menu is not open. Give a seed as well');
      await P().evaluate(
        ([n, l]) => {
          const f = document.querySelector('#menu');
          f.elements.rivals.value = n;
          f.elements.level.value = l;
          f.onchange();
        },
        [rivals, level],
      );
      await P().click('#soloBtn');
      await P().click('#play');
      await P().waitForFunction(() => !__game.opening); /* the look at the whole map */
    }
    DO.level = level; // the page keeps its own private
    await P().waitForSelector('#hud', { state: 'visible' });
    await nap(300);
  },
  async mission([id = 'hill', level = 'normal', seed = '1']) {
    await P().evaluate(([id, l, n]) => __game.begin(Campaign.build(id, { seed: +n }), l), [id, level, seed]);
    DO.level = level;
    await P().waitForSelector('#hud', { state: 'visible' });
    await nap(300);
  },
  async host([n]) {
    await P().click('#friendsBtn');
    await P().waitForFunction(() => Net.status === 'ready', null, { timeout: 15000 });
    await P().fill('#frName', n || who);
    await P().click('#frHost');
    await P().waitForFunction(() => Net.code && Net.phase === 'lobby', null, { timeout: 15000 }); // a code comes first, and nobody can join by it yet
    DO.code = await P().evaluate(() => Net.code);
    return 'room ' + DO.code;
  },
  async join([c, n]) {
    await P().click('#friendsBtn');
    await P().waitForFunction(() => Net.status === 'ready', null, { timeout: 15000 });
    await P().fill('#frName', n || who);
    await P().fill('#frCode', c || DO.code);
    await P().click('#frGo');
    await P().waitForFunction(() => Net.phase === 'lobby', null, { timeout: 15000 });
  },
  async start() {
    await P().click('#frStart');
    for (const p of Object.values(pages)) {
      await p.waitForFunction(() => Net.phase === 'play' && __game.s.t > 0.5 && !__game.opening, null, {
        timeout: 20000,
      });
    }
  },
  async look([t, z]) {
    const q = await spot(t);
    if (q.length < 3) throw new Error('look needs a place on the map');
    await P().evaluate(
      ([x, y, z]) => {
        __game.cam.x = x;
        __game.cam.y = y;
        if (z) __game.cam.z = +z;
      },
      [q[2], q[3], z],
    );
    await nap(60);
  },
  async hold([t, sec = '0.9']) {
    const q = await reach(t);
    await down(...q);
    await nap(sec * 1000);
    await up();
    await nap(60);
    return (await P().evaluate(() => __game.view.sel.size)) + ' selected';
  },
  async tap([t]) {
    await down(...(await reach(t)));
    await up();
    await nap(80);
  },
  async drag([a, b]) {
    const p = await reach(a);
    const q = await spot(b);
    await down(...p);
    await slide(p, q);
    await up();
    await nap(80);
  },
  async build([k, t]) {
    // drags the piece out of the tray to the spot, or the nearest legal one to your base
    const c = await P()
      .locator('#t-' + k)
      .boundingBox();
    const q = t
      ? await reach(t)
      : await P().evaluate((k) => {
          const { s, me, cam } = __game;
          const b = s.structs.find((b) => b.k === 'base' && b.o === me);
          for (let r = 50; r < 340; r += 10) {
            for (let a = 0; a < 6.28; a += 0.2) {
              const x = b.x + Math.cos(a) * r;
              const y = b.y + Math.sin(a) * r;
              const X = (x - cam.x) * cam.z + innerWidth / 2;
              const Y = (y - cam.y) * cam.z + innerHeight / 2;
              if (
                X > 60 &&
                X < innerWidth - 60 &&
                Y > 160 &&
                Y < innerHeight - 220 &&
                !Sim.blockedAt(s, me, k, x, y)
              ) {
                return [X, Y];
              }
            }
          }
        }, k);
    if (!q) throw new Error('nowhere on screen to build ' + k);
    const n = () =>
      P().evaluate((k) => __game.s.structs.filter((b) => b.k === k && b.o === __game.me).length, k);
    const was = await n();
    const o = [c.x + c.width / 2, c.y + c.height / 2];
    const to = [q[0], q[1] + (phone ? 56 : 0)]; // on touch the piece floats 56 px above the finger
    await down(...o);
    await slide(o, to);
    await nap(80);
    const why = await P().evaluate(() => __game.view.ghost?.why);
    await up();
    await nap(250);
    if ((await n()) <= was) throw new Error(`${k} was not built: ${why || 'none left in the tray?'}`);
  },
  async skip([sec]) {
    // runs the war ahead without waiting; mornings pick the first card
    if (await P().evaluate(() => Net.phase === 'play')) {
      throw new Error('skip would put online players out of step; use wait');
    }
    for (let n = Math.round(sec * 30); n > 0; n -= 600) {
      if (
        await P().evaluate(
          ([n, level]) => {
            const s = __game.s;
            for (let i = 0; i < n && s.over === null; i++) {
              s.ev.length = 0;
              Sim.step(s, 1 / 30);
              AI.step(s, 1 / 30, level);
              if (s.mission) Campaign.step(s, 1 / 30);
              if (s.players[__game.me].offer) Sim.choose(s, __game.me, 0);
            }
            return s.over !== null;
          },
          [Math.min(n, 600), DO.level || 'normal'],
        )
      ) {
        break;
      }
    }
    await nap(120);
    return DO.state();
  },
  async state() {
    return P().evaluate(() => {
      const { s, me, view } = __game;
      const list = (o) =>
        Object.entries(o)
          .filter(([, n]) => n)
          .map(([k, n]) => `${n} ${k}`)
          .join(', ') || 'nothing';
      return [
        `day ${s.day + 1}, ${s.t.toFixed(1)} s, ${s.over === null ? 'still going' : `over, player ${s.over} won`}; ${view.sel.size} selected; tray: ${list(s.players[me].inv)}`,
        ...s.players.map(
          (p) =>
            `  player ${p.id}${p.id === me ? ' (you)' : ''}: ${p.alive ? '' : 'out, '}${Sim.troopCount(s, p.id)} troops, ${list(s.structs.filter((b) => b.o === p.id).reduce((n, b) => ((n[b.k] = (n[b.k] || 0) + 1), n), {}))}`,
        ),
      ].join('\n');
    });
  },
  async ss([n]) {
    const f = path.join(out, `${n || String(++shots).padStart(2, '0')}.png`);
    await P().screenshot({ path: f });
    return f;
  },
  async eval(_, line) {
    const v = await P().evaluate(line);
    return v === undefined ? 'undefined' : JSON.stringify(v);
  },
  async until(_, line) {
    await P().waitForFunction(line, null, { timeout: 30000 });
  },
  async click(_, line) {
    await P().click(line, { timeout: 5000 });
    await nap(120);
  },
  async key([k]) {
    await P().keyboard.press(k);
    await nap(60);
  },
  async wait([sec]) {
    await nap(sec * 1000);
  },
  async errors() {
    return errs.length ? errs.join('\n') : 'no errors';
  },
};
(async () => {
  if (!site) {
    if (has('--rooms')) {
      const worker = await startWorker();
      site = `${worker.site}/`;
      stop = worker.stop;
    } else {
      const game = await serve();
      site = game.url;
      stop = game.stop;
    }
  }
  browser = await chromium.launch();
  await person(who);
  let bad = 0;
  const lines = readline.createInterface({ input: process.stdin });
  for await (const raw of lines) {
    const line = raw.trim();
    if (!line || line[0] === '#') continue;
    const [c, ...v] = line.split(/\s+/);
    if (c === 'quit') break;
    try {
      if (typeof DO[c] !== 'function') throw new Error('unknown command');
      const r = await DO[c](v, line.slice(c.length).trim());
      console.log(`> [${who}] ${line}${r ? '\n' + r : ''}`);
    } catch (e) {
      console.log(`> [${who}] ${line}\nFAIL ${e.message.split('\n')[0]}`);
      bad = 1;
    }
  }
  if (errs.length) {
    console.log('page errors:\n' + errs.join('\n'));
    bad = 1;
  }
  await browser.close();
  await stop();
  process.exit(bad);
})().catch(async (e) => {
  console.error(e.message);
  await browser?.close();
  await stop();
  process.exit(1);
});
