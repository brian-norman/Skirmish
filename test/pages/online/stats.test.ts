// @ts-nocheck
// Runs the real Worker with a throwaway D1 database: sends it good and bad reports, plays real wars in a browser,
// then asks every question in worker/queries.sql.
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { devices } from '@playwright/test';
import { getPlatformProxy } from 'wrangler';
import { expect, test } from '../../support/game-page.ts';
import { startWorker } from '../../support/worker.ts';

const root = path.join(import.meta.dirname, '../../..');
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
let dir;
let site;
const devs = [];
async function serve(name, more, data) {
  // with the real settings, from a folder of their own
  const c = new Function('return ' + fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8'))();
  const file = path.join(dir, name);
  delete c.previews;
  delete c.$schema;
  delete c.d1_databases;
  fs.writeFileSync(
    file,
    JSON.stringify({
      ...c,
      main: path.join(root, c.main),
      build: { ...c.build, watch_dir: c.build.watch_dir.map((d) => path.join(root, d)) },
      assets: { ...c.assets, directory: path.join(root, c.assets.directory) },
      ...more,
    }),
  );
  const d = await startWorker({ file, dir: data });
  devs.push(d);
  return d.site;
}
const d1_databases = [{ binding: 'STATS', database_name: 'skirmish-stats', database_id: 'test' }];
// The same database, for this test to look into. Wrangler is asked for it once, since it takes seconds to start
let db;
let close;
async function open() {
  const only = path.join(dir, 'db.json');
  fs.writeFileSync(only, JSON.stringify({ name: 'look', compatibility_date: '2025-01-01', d1_databases }));
  const got = await getPlatformProxy({
    configPath: only,
    persist: { path: path.join(dir, 'v3') },
  });
  db = got.env.STATS;
  close = got.dispose;
}
const ask = async (sql, tries = 9) => {
  try {
    return (await db.prepare(sql).all()).results;
  } catch (e) {
    if (tries && /SQLITE_BUSY|locked/.test(e.message)) {
      await nap(200);
      return ask(sql, tries - 1); /* the Worker was writing */
    }
    throw e;
  }
};
const post = async (body, origin = site, to = site) =>
  (
    await fetch(to + '/stat', {
      method: 'POST',
      headers: { origin },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  ).status;

async function reports(post, site) {
  const w = {
    war: 'aaaaaaaa',
    player: 'pppppppp',
    mode: 'solo',
    people: 1,
    rivals: 3,
    level: 'normal',
    mission: null,
  };
  const end = { won: true, days: 4, kills: 9, taken: 3 };
  const so = {
    seconds: 50,
    played: 60,
    quiet: 0,
    foes: 3,
    map: 'bay,lakes',
    picks: 'bc',
    story: 'u.1.2.0,c.1.0.0,c.1.0.0,c.1.0.0',
    tempers: 'raider,warlord,looter',
    beat: null,
    two: '40.30.61',
  };
  expect.soft(await post(w), 'a new database makes its own table').toBe(204);
  await post({ ...w, end });
  await post({ ...w, end: { ...end, won: false } });
  await post(w);
  const r = await ask('SELECT * FROM wars');
  expect
    .soft(
      r.length === 1 && r[0].won === 1 && r[0].days === 4 && r[0].ended >= r[0].started,
      'start and end share a row, and the first end stands',
    )
    .toBeTruthy();
  await post({ ...w, war: 'bbbbbbbb', end: { ...end, won: false } });
  expect
    .soft(
      (await ask("SELECT won FROM wars WHERE war = 'bbbbbbbb'"))[0]?.won,
      'an end without a start still counts',
    )
    .toBe(0);
  const bad = [];
  for (const b of [
    'not json',
    'null',
    '[]',
    { ...w, war: 'x' },
    { ...w, player: "a' OR 1=1" },
    { ...w, mode: 'odd' },
    { ...w, rivals: 99 },
    { ...w, people: 5 },
    { ...w, level: 'toString' },
    { ...w, mission: '<b>' },
    { ...w, device: 'fridge' },
    { ...w, end: 5 },
    { ...w, end: { ...end, days: 1.5 } },
    { ...w, so: { ...so, story: '<b>' } },
    { ...w, so: { ...so, picks: 'xx' } },
    { ...w, so: { ...so, seconds: -1 } },
    { ...w, so: { ...so, tempers: 'a,<b>' } },
    { ...w, so: { ...so, beat: 'x y' } },
    { ...w, so: { ...so, two: '1.2' } },
  ]) {
    bad.push(await post(b));
  }
  expect
    .soft(
      bad.every((x) => x === 400),
      'nonsense is refused',
    )
    .toBeTruthy();
  expect.soft(await post('x'.repeat(5000)), 'so is anything long').toBe(413);
  expect.soft(await post(w, 'https://example.com'), 'and other sites').toBe(403);
  expect.soft((await fetch(site + '/stat')).status, 'and reading').toBe(405);
  expect.soft((await ask('SELECT * FROM wars')).length, 'none of it was stored').toBe(2);
  // A database from before the newer columns gets them by itself
  for (const c of [
    'gave',
    'seconds',
    'played',
    'quiet',
    'foes',
    'map',
    'picks',
    'story',
    'device',
    'tempers',
    'beat',
    'two',
  ]) {
    await ask(`ALTER TABLE wars DROP COLUMN ${c}`);
  }
  const e = { ...w, war: 'eeeeeeee' };
  const row = async () => (await ask("SELECT * FROM wars WHERE war = 'eeeeeeee'"))[0];
  const put = await post({ ...e, so, device: 'phone' });
  const was = await row();
  expect
    .soft(
      put === 204 &&
        was?.story === so.story &&
        was.device === 'phone' &&
        was.tempers === so.tempers &&
        was.two === so.two &&
        was.ended === null &&
        (await ask('SELECT * FROM wars')).length === 3,
      'an older table grows the newer columns',
    )
    .toBeTruthy();
  await post({ ...e, so: { ...so, seconds: 20 } });
  expect.soft((await row()).seconds, 'a late report does not turn the clock back').toBe(50);
  await post({ ...e, end: { ...end, gave: true }, so: { ...so, seconds: 190, foes: 1 } });
  await post({ ...e, so: { ...so, seconds: 900 } });
  const q = await row();
  expect
    .soft(
      q.seconds === 190 && q.foes === 1 && q.gave === 1 && q.won === 1 && q.device === 'phone',
      'the end settles how it went',
    )
    .toBeTruthy();
  expect
    .soft(
      (await post({ ...w, war: 'ffffffff', mode: 'first', rivals: 1, level: 'easy', end })) === 204 &&
        (await ask("SELECT won FROM wars WHERE mode = 'first'"))[0]?.won === 1,
      'the first war is a kind of its own',
    )
    .toBeTruthy();
  expect
    .soft(
      (await post({ ...w, war: 'dddddddd', mode: 'teams', people: 2, end })) === 204 &&
        (await ask("SELECT won FROM wars WHERE mode = 'teams'"))[0]?.won === 1,
      'a war in teams is a kind of its own',
    )
    .toBeTruthy();
}
async function wars(b) {
  const errs = [];
  const pg = async (person = true, like = { viewport: { width: 760, height: 640 } }) => {
    const c = await b.newContext(like);
    if (person) {
      await c.addInitScript(() =>
        Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }),
      );
    }
    const p = await c.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    p.posting = new Set();
    p.on('request', (q) => {
      if (/\/stat$/.test(q.url())) {
        p.posting.add(q);
        p.fresh = true;
      }
    });
    for (const k of ['requestfinished', 'requestfailed']) p.on(k, (q) => p.posting.delete(q));
    await p.goto(site);
    return p;
  };
  const sent = async (p) => {
    for (let i = 0; (!p.fresh || p.posting.size) && i < 200; i++) await nap(50);
    p.fresh = false;
  }; // since the last look a report has set out, and all of them have arrived
  const mine = async (p, more = '') => {
    await sent(p);
    return ask(
      `SELECT * FROM wars WHERE player = '${await p.evaluate(() => localStorage.getItem('skirmish.player'))}' ${more} ORDER BY started`,
    );
  };
  const over = (p, who) =>
    p.evaluate((w) => {
      __game.s.over = w === 'me' ? __game.me : w;
    }, who);
  const robot = await pg(false);
  await robot.click('#soloBtn');
  await robot.click('#play');
  await nap(500);
  expect
    .soft(
      await robot.evaluate(() => localStorage.getItem('skirmish.player')),
      'a browser driven by a script is not counted',
    )
    .toBe(null);
  await robot.close();

  const a = await pg();
  await nap(300);
  expect
    .soft(await a.evaluate(() => localStorage.getItem('skirmish.player')), 'the menu alone reports nothing')
    .toBe(null);
  await a.click('#soloBtn');
  await a.click('#play');
  await nap(500);
  let r = await mine(a);
  expect
    .soft(
      r.length === 1 &&
        r[0].mode === 'solo' &&
        r[0].people === 1 &&
        r[0].rivals === (await a.evaluate(() => __game.s.players.length - 1)) &&
        r[0].level !== null &&
        r[0].ended === null,
      'a solo war is counted when it starts',
    )
    .toBeTruthy();
  expect.soft(r[0].device, 'played with a mouse, it says desktop').toBe('desktop');
  await a.reload();
  await a.click('#resume');
  await over(a, 'me');
  await a.waitForSelector('#end:not([hidden])');
  await nap(500);
  r = await mine(a);
  expect
    .soft(
      r.length === 1 && r[0].won === 1 && r[0].days === 1,
      'resumed after a reload and won, it is the same war',
    )
    .toBeTruthy();
  await a.click('#again');
  await over(a, 1);
  await a.waitForSelector('#end:not([hidden])');
  await nap(500);
  r = await mine(a, 'AND won = 0');
  expect.soft(r.length, 'playing again is another war, and a loss is a loss').toBe(1);
  // A war with two dawns in it: what was picked, how everyone stood, and how far somebody got who looked away
  await a.click('#again');
  for (const day of [1, 2]) {
    await a.evaluate((d) => {
      __game.s.t = d * 45 - 0.1;
    }, day);
    await a.click('#cards button');
  }
  const hide = () =>
    a.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
    });
  await hide();
  await nap(500);
  r = await mine(a, 'AND ended IS NULL');
  expect
    .soft(
      r.length === 1 &&
        r[0].seconds >= 90 &&
        r[0].foes === r[0].rivals &&
        /^[bcws]{4}$/.test(r[0].picks) &&
        r[0].map === (await a.evaluate(() => __game.s.place.join())) &&
        r[0].tempers ===
          (await a.evaluate(() =>
            __game.s.players
              .filter((p) => p.id !== __game.me)
              .map((p) => p.temper)
              .join(),
          )) &&
        r[0].story.split(';').length === 2 &&
        r[0].story.split(';')[1].split(',').length === r[0].rivals + 1 &&
        r[0].played < 60,
      'looking away says how far they got',
    )
    .toBeTruthy();
  await a.click('#unpause');
  await over(a, 'me');
  await a.waitForSelector('#end:not([hidden])');
  await nap(500);
  r = await mine(a, 'AND length(picks) > 0 AND ended IS NOT NULL');
  expect
    .soft(
      r.length === 1 && r[0].won === 1 && r[0].gave === 0 && r[0].story.split(';').length === 2,
      'and the end replaces it',
    )
    .toBeTruthy();
  // Two rivals fall, and the third takes the base
  await a.click('#again');
  await nap(200);
  const fate = await a.evaluate(() => {
    const s = __game.s;
    const me = __game.me;
    const all = s.players.filter((p) => p.id !== me);
    const fall = (who, by) => {
      const b = s.structs.find((b) => b.k === 'base' && b.o === who);
      s.players[who].alive = false;
      s.structs = s.structs.filter((x) => x !== b);
      s.troops = s.troops.filter((t) => t.o !== who);
      s.ev.push({ k: 'out', who, by, x: b.x, y: b.y, gave: false });
    };
    window.__fall = fall;
    for (const p of all.slice(1)) fall(p.id, all[0].id);
    return { n: s.players.length, first: all[0].id, temper: all[0].temper };
  });
  await nap(400);
  await a.evaluate((f) => {
    __fall(__game.me, f.first);
    __game.s.over = f.first;
  }, fate);
  await a.waitForSelector('#end:not([hidden])');
  await nap(500);
  r = await mine(a, 'AND beat IS NOT NULL');
  expect
    .soft(
      r.length === 1 &&
        r[0].won === 0 &&
        r[0].beat === fate.temper &&
        (fate.n < 3 || /^\d+\.\d+\.\d+$/.test(r[0].two)),
      `it says who took the base, and how the last two stood (${r[0]?.beat}, ${r[0]?.two})`,
    )
    .toBeTruthy();
  await a.click('#toMenu');
  await a.click('#campaignBtn');
  await a.click('#cpGo');
  await nap(500);
  r = await mine(a, "AND mode = 'campaign'");
  expect
    .soft(
      r.length === 1 && r[0].mission === (await a.evaluate(() => __game.s.mission.id)),
      'a mission is counted by name',
    )
    .toBeTruthy();
  await a.close();
  for (const [name, kind] of [
    ['iPhone 13', 'phone'],
    ['iPhone 13 landscape', 'phone'],
    ['iPad Mini', 'tablet'],
  ]) {
    const { defaultBrowserType, ...like } = devices[name];
    const p = await pg(true, like);
    await p.click('#soloBtn');
    await p.click('#play');
    await nap(500);
    const got = (await mine(p))[0]?.device;
    expect.soft(got, `${name} says ${kind} (${got})`).toBe(kind);
    await p.close();
  }

  const h = await pg();
  const j = await pg();
  await h.click('#friendsBtn');
  await h.fill('#frName', 'Ana');
  await h.click('#frHost:not([disabled])');
  await h.waitForSelector('#frRoom:not([hidden])');
  const code = await h.textContent('#frShown');
  await j.goto(`${site}/#${code}`);
  await j.reload();
  await j.waitForFunction(() => Net.status === 'ready');
  await j.fill('#frName', 'Ben');
  await j.click('#frGo');
  await j.waitForSelector('#frRoom:not([hidden])');
  await h.waitForFunction(() => document.querySelector('#frSeats').textContent.includes('Ben'));
  await h.click('#frStart');
  for (const p of [h, j]) {
    await p.waitForFunction(() => Net.phase === 'play' && !document.querySelector('#hud').hidden);
  }
  await nap(500);
  for (const p of [h, j]) await over(p, 0);
  for (const p of [h, j]) await p.waitForSelector('#end:not([hidden])');
  await nap(500);
  for (const p of [h, j]) await sent(p);
  r = await ask("SELECT * FROM wars WHERE mode = 'online'");
  expect
    .soft(
      r.length === 2 &&
        r[0].war === r[1].war &&
        r[0].player !== r[1].player &&
        r.every((x) => x.people === 2),
      'two people in a room are two rows of one war',
    )
    .toBeTruthy();
  expect
    .soft(
      r.reduce((n, x) => n + x.won, 0),
      'one of them won',
    )
    .toBe(1);
  expect.soft(errs, 'no page errors ' + errs).toEqual([]);
}
async function queries() {
  const all = fs
    .readFileSync(path.join(root, 'worker/queries.sql'), 'utf8')
    .replace(/^--.*$/gm, '')
    .split(';')
    .map((q) => q.trim())
    .filter(Boolean);
  await ask("UPDATE wars SET started = started - 90000 WHERE mode = 'campaign'");
  await ask(
    "INSERT INTO wars (war, player, mode, people, rivals, level, started, seconds) VALUES ('ffffffff', 'qqqqqqqq', 'solo', 1, 3, 'normal', unixepoch() - 90000, 100)",
  );
  fs.writeFileSync(path.join(dir, 'real.json'), JSON.stringify([{ results: await ask(all.at(-1)) }]));
  const lab = cp.spawnSync(
    process.execPath,
    [path.join(root, 'tools/lab/lab.js'), '--real', path.join(dir, 'real.json')],
    { encoding: 'utf8' },
  );
  expect
    .soft(
      lab.status === 0 && /real solo wars: \d+ won/.test(lab.stdout),
      `the lab reads real wars: ${lab.stderr}`,
    )
    .toBeTruthy();
  for (const q of all) {
    let r = [];
    try {
      r = await ask(q);
    } catch (e) {
      console.log(e.message);
    }
    expect.soft(r.length, `query answers: ${JSON.stringify(r[0])}`).toBeGreaterThan(0);
  }
}
test.beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skirmish-stats-'));
});
test.afterAll(async () => {
  await Promise.all([close?.(), ...devs.map((d) => d.stop())]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('stats', async ({ browser }) => {
  // the made-up reports go to a Worker that counts apart, because each takes no more than 40 a minute from one address
  const without = serve('off.json');
  without.catch(() => {}); // those with a database share its folder, so one after another: two that open it at once can find it locked
  site = await serve('on.json', { d1_databases }, dir);
  const own = await serve(
    'own.json',
    { d1_databases, ratelimits: [{ name: 'JOINS', namespace_id: '1', simple: { limit: 40, period: 60 } }] },
    dir,
  );
  await open();
  const off = await without;
  await test.step('reports, good and bad', () =>
    reports((body, origin = own) => post(body, origin, own), own));
  await test.step('real wars', () => wars(browser));
  await test.step('every question', queries);
  expect
    .soft(await post({ war: 'cccccccc' }, off, off), 'without a database reports are dropped quietly')
    .toBe(204);
  const codes = [];
  for (let i = 0; i < 90; i++) codes.push(post('null'));
  expect.soft((await Promise.all(codes)).includes(429), 'one address cannot send without end').toBeTruthy();
});
