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
const has = (flag) => arg.includes(flag);
const val = (flag) => (has(flag) ? arg[arg.indexOf(flag) + 1] : null);
const out = path.resolve(val('--out') || path.join(os.tmpdir(), 'skirmish-shots'));
const phone = has('--phone');
const nap = (ms) => new Promise((done) => setTimeout(done, ms));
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
  const context = await browser.newContext({
    ...(phone ? devices['iPhone 13'] : { viewport: { width: 1280, height: 800 } }),
    colorScheme: has('--dark') ? 'dark' : 'light',
    reducedMotion: has('--calm') ? 'reduce' : 'no-preference',
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errs.push(`${name}: ${error.message}`));
  page.on(
    'console',
    (message) =>
      message.type() === 'error' &&
      !(
        /^Failed to load/.test(message.text()) && !message.location().url.startsWith(site)
      ) /* the web font may be out of reach */ &&
      errs.push(`${name}: ${message.text()} ${message.location().url}`),
  );
  await page.goto(site);
  await page.waitForFunction(() => !!self.__game);
  if (phone) page.cdp = await context.newCDPSession(page);
  return (pages[name] = page);
}
const current = () => pages[who];
// A spot: `640,400` is screen pixels, `@900,500` is the map, `base` your base, `enemy` the nearest rival base. Add an offset in map units: base+60,-20
async function spot(t) {
  const parts = /^(?:(base|enemy)(?:\+(-?[\d.]+),(-?[\d.]+))?|(@)?(-?[\d.]+),(-?[\d.]+))$/.exec(t || '');
  if (!parts) throw new Error('not a spot: ' + t);
  if (parts[5] !== undefined && !parts[4]) return [+parts[5], +parts[6]];
  return current().evaluate(
    ([k, dx, dy, x, y]) => {
      const { s, me, cam } = __game;
      if (k) {
        if (!s.structs.some((struct) => struct.k === 'base' && (k === 'base') === (struct.o === me))) {
          throw new Error('there is no ' + (k === 'base' ? 'base of yours' : 'enemy base') + ' left');
        }
        const bases = s.structs.filter((struct) => struct.k === 'base');
        const mine = bases.find((base) => base.o === me);
        const from = mine || __game.cam;
        const far = (base) => Math.hypot(base.x - from.x, base.y - from.y);
        const base =
          k === 'base' ? mine : bases.filter(({ o }) => o !== me).sort((a, b) => far(a) - far(b))[0];
        x = base.x + dx;
        y = base.y + dy;
      }
      return [(x - cam.x) * cam.z + innerWidth / 2, (y - cam.y) * cam.z + innerHeight / 2, x, y];
    },
    [parts[1], +(parts[2] || 0), +(parts[3] || 0), +parts[5], +parts[6]],
  );
}
async function reach(t) {
  const place = await spot(t);
  const size = current().viewportSize();
  const hit = await current().evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, place);
  if (hit !== 'map') {
    throw new Error(
      `${t} is at ${place.slice(0, 2).map(Math.round)} on a ${size.width}x${size.height} screen, ${hit === undefined ? 'off it' : `under "${hit}"`}. Use look first`,
    );
  }
  return place;
}
const finger = (type, x, y) =>
  current().cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
const down = async (x, y) => {
  if (phone) return finger('touchStart', x, y);
  await current().mouse.move(x, y);
  await current().mouse.down();
};
const move = (x, y) => (phone ? finger('touchMove', x, y) : current().mouse.move(x, y));
const up = () => (phone ? finger('touchEnd') : current().mouse.up());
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
      await current().evaluate(
        ([count, name, number]) => __game.begin(Sim.create({ players: +count + 1, seed: +number }), name),
        [rivals, level, seed],
      );
    } else {
      if (!(await current().isVisible('#soloBtn'))) {
        throw new Error('the menu is not open. Give a seed as well');
      }
      await current().evaluate(
        ([count, name]) => {
          const form = document.querySelector('#menu');
          form.elements.rivals.value = count;
          form.elements.level.value = name;
          form.onchange();
        },
        [rivals, level],
      );
      await current().click('#soloBtn');
      await current().click('#play');
      await current().waitForFunction(() => !__game.opening); /* the look at the whole map */
    }
    DO.level = level; // the page keeps its own private
    await current().waitForSelector('#hud', { state: 'visible' });
    await nap(300);
  },
  async mission([id = 'hill', level = 'normal', seed = '1']) {
    await current().evaluate(
      ([mission, name, number]) => __game.begin(Campaign.build(mission, { seed: +number }), name),
      [id, level, seed],
    );
    DO.level = level;
    await current().waitForSelector('#hud', { state: 'visible' });
    await nap(300);
  },
  async host([n]) {
    await current().click('#friendsBtn');
    await current().waitForFunction(() => Net.status === 'ready', null, { timeout: 15000 });
    await current().fill('#frName', n || who);
    await current().click('#frHost');
    await current().waitForFunction(() => Net.code && Net.phase === 'lobby', null, { timeout: 15000 }); // a code comes first, and nobody can join by it yet
    DO.code = await current().evaluate(() => Net.code);
    return 'room ' + DO.code;
  },
  async join([code, n]) {
    await current().click('#friendsBtn');
    await current().waitForFunction(() => Net.status === 'ready', null, { timeout: 15000 });
    await current().fill('#frName', n || who);
    await current().fill('#frCode', code || DO.code);
    await current().click('#frGo');
    await current().waitForFunction(() => Net.phase === 'lobby', null, { timeout: 15000 });
  },
  async start() {
    await current().click('#frStart');
    for (const page of Object.values(pages)) {
      await page.waitForFunction(() => Net.phase === 'play' && __game.s.t > 0.5 && !__game.opening, null, {
        timeout: 20000,
      });
    }
  },
  async look([t, zoom]) {
    const place = await spot(t);
    if (place.length < 3) throw new Error('look needs a place on the map');
    await current().evaluate(
      ([x, y, wanted]) => {
        __game.cam.x = x;
        __game.cam.y = y;
        if (wanted) __game.cam.z = +wanted;
      },
      [place[2], place[3], zoom],
    );
    await nap(60);
  },
  async hold([t, sec = '0.9']) {
    await down(...(await reach(t)));
    await nap(sec * 1000);
    await up();
    await nap(60);
    return (await current().evaluate(() => __game.view.sel.size)) + ' selected';
  },
  async tap([t]) {
    await down(...(await reach(t)));
    await up();
    await nap(80);
  },
  async drag([a, b]) {
    const from = await reach(a);
    const to = await spot(b);
    await down(...from);
    await slide(from, to);
    await up();
    await nap(80);
  },
  async build([k, t]) {
    // drags the piece out of the tray to the spot, or the nearest legal one to your base
    const button = await current()
      .locator('#t-' + k)
      .boundingBox();
    const place = t
      ? await reach(t)
      : await current().evaluate((kind) => {
          const { s, me, cam } = __game;
          const base = s.structs.find((struct) => struct.k === 'base' && struct.o === me);
          for (let radius = 50; radius < 340; radius += 10) {
            for (let a = 0; a < 6.28; a += 0.2) {
              const x = base.x + Math.cos(a) * radius;
              const y = base.y + Math.sin(a) * radius;
              const left = (x - cam.x) * cam.z + innerWidth / 2;
              const top = (y - cam.y) * cam.z + innerHeight / 2;
              if (
                left > 60 &&
                left < innerWidth - 60 &&
                top > 160 &&
                top < innerHeight - 220 &&
                !Sim.blockedAt(s, me, kind, x, y)
              ) {
                return [left, top];
              }
            }
          }
        }, k);
    if (!place) throw new Error('nowhere on screen to build ' + k);
    const count = () =>
      current().evaluate(
        (kind) => __game.s.structs.filter((struct) => struct.k === kind && struct.o === __game.me).length,
        k,
      );
    const was = await count();
    const from = [button.x + button.width / 2, button.y + button.height / 2];
    const to = [place[0], place[1] + (phone ? 56 : 0)]; // on touch the piece floats 56 px above the finger
    await down(...from);
    await slide(from, to);
    await nap(80);
    const why = await current().evaluate(() => __game.view.ghost?.why);
    await up();
    await nap(250);
    if ((await count()) <= was) throw new Error(`${k} was not built: ${why || 'none left in the tray?'}`);
  },
  async skip([sec]) {
    // runs the war ahead without waiting; mornings pick the first card
    if (await current().evaluate(() => Net.phase === 'play')) {
      throw new Error('skip would put online players out of step; use wait');
    }
    for (let n = Math.round(sec * 30); n > 0; n -= 600) {
      if (
        await current().evaluate(
          ([steps, level]) => {
            const s = __game.s;
            for (let i = 0; i < steps && s.over === null; i++) {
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
    return current().evaluate(() => {
      const { s, me, view } = __game;
      const list = (counts) =>
        Object.entries(counts)
          .filter(([, n]) => n)
          .map(([k, n]) => `${n} ${k}`)
          .join(', ') || 'nothing';
      const buildingsOf = (owner) => {
        const counts = {};
        for (const { o, k } of s.structs) if (o === owner) counts[k] = (counts[k] || 0) + 1;
        return counts;
      };
      return [
        `day ${s.day + 1}, ${s.t.toFixed(1)} s, ${s.over === null ? 'still going' : `over, player ${s.over} won`}; ${view.sel.size} selected; tray: ${list(s.players[me].inv)}`,
        ...s.players.map(
          ({ id, alive }) =>
            `  player ${id}${id === me ? ' (you)' : ''}: ${alive ? '' : 'out, '}${Sim.troopCount(s, id)} troops, ${list(buildingsOf(id))}`,
        ),
      ].join('\n');
    });
  },
  async ss([n]) {
    const file = path.join(out, `${n || String(++shots).padStart(2, '0')}.png`);
    await current().screenshot({ path: file });
    return file;
  },
  async eval(_, line) {
    const value = await current().evaluate(line);
    return value === undefined ? 'undefined' : JSON.stringify(value);
  },
  async until(_, line) {
    await current().waitForFunction(line, null, { timeout: 30000 });
  },
  async click(_, line) {
    await current().click(line, { timeout: 5000 });
    await nap(120);
  },
  async key([k]) {
    await current().keyboard.press(k);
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
    const [command, ...words] = line.split(/\s+/);
    if (command === 'quit') break;
    try {
      if (typeof DO[command] !== 'function') throw new Error('unknown command');
      const answer = await DO[command](words, line.slice(command.length).trim());
      console.log(`> [${who}] ${line}${answer ? '\n' + answer : ''}`);
    } catch (error) {
      console.log(`> [${who}] ${line}\nFAIL ${error.message.split('\n')[0]}`);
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
})().catch(async (error) => {
  console.error(error.message);
  await browser?.close();
  await stop();
  process.exit(1);
});
