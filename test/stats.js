// Runs the real Worker with a throwaway D1 database: sends it good and bad reports, plays real wars in a browser,
// then asks every question in worker/queries.sql.
// node test/stats.js
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), { chromium, devices } = require('playwright'), worker = require('./worker.js'), { onScreen } = require('./page.js'), root = path.join(__dirname, '..');
const ok = (n, v) => { console.log(v ? 'ok  ' : 'FAIL', 'stats:', n); if (!v) process.exitCode = 1; }, nap = ms => new Promise(r => setTimeout(r, ms));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skirmish-stats-')), devs = []; let site;
async function serve(name, more, data) { // with the real settings, from a folder of their own
  const c = new Function('return ' + fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8'))(), file = path.join(dir, name); delete c.previews; delete c.$schema; delete c.d1_databases;
  fs.writeFileSync(file, JSON.stringify({ ...c, main: path.join(root, c.main), build: { ...c.build, watch_dir: path.join(root, c.build.watch_dir) }, assets: { ...c.assets, directory: path.join(root, c.assets.directory) }, ...more })); const d = await worker({ file, dir: data }); devs.push(d); return d.site; }
const d1_databases = [{ binding: 'STATS', database_name: 'skirmish-stats', database_id: 'test' }];
// The same database, for this test to look into. Wrangler is asked for it once, since it takes seconds to start
let db, close; async function open() { const only = path.join(dir, 'db.json'); fs.writeFileSync(only, JSON.stringify({ name: 'look', compatibility_date: '2025-01-01', d1_databases })); const got = await require('wrangler').getPlatformProxy({ configPath: only, persist: { path: path.join(dir, 'v3') } }); db = got.env.STATS; close = got.dispose; }
const ask = async (sql, tries = 9) => { try { return (await db.prepare(sql).all()).results; } catch (e) { if (tries && /SQLITE_BUSY|locked/.test(e.message)) { await nap(200); return ask(sql, tries - 1); /* the Worker was writing */ } throw e; } };
const post = async (body, origin = site, to = site) => (await fetch(to + '/stat', { method: 'POST', headers: { origin }, body: typeof body === 'string' ? body : JSON.stringify(body) })).status;

async function reports(post, site) {
  const w = { war: 'aaaaaaaa', player: 'pppppppp', mode: 'solo', people: 1, rivals: 3, level: 'normal', mission: null }, end = { won: true, days: 4, kills: 9, taken: 3 }, so = { seconds: 50, played: 60, quiet: 0, foes: 3, map: 'bay,lakes', picks: 'bc', story: 'u.1.2.0,c.1.0.0,c.1.0.0,c.1.0.0', tempers: 'raider,warlord,looter', beat: null, two: '40.30.61' };
  ok('a new database makes its own table', await post(w) === 204); await post({ ...w, end }); await post({ ...w, end: { ...end, won: false } }); await post(w);
  let r = await ask('SELECT * FROM wars'); ok('start and end share a row, and the first end stands', r.length === 1 && r[0].won === 1 && r[0].days === 4 && r[0].ended >= r[0].started);
  await post({ ...w, war: 'bbbbbbbb', end: { ...end, won: false } }); ok('an end without a start still counts', (await ask("SELECT won FROM wars WHERE war = 'bbbbbbbb'"))[0]?.won === 0);
  const bad = [];
  for (const b of ['not json', 'null', '[]', { ...w, war: 'x' }, { ...w, player: "a' OR 1=1" }, { ...w, mode: 'odd' }, { ...w, rivals: 99 }, { ...w, people: 5 }, { ...w, level: 'toString' }, { ...w, mission: '<b>' }, { ...w, device: 'fridge' }, { ...w, quit: 'bored', so }, { ...w, so: { ...so, acts: -1 } }, { ...w, so: { ...so, stand: '5' } }, { ...w, end: 5 }, { ...w, end: { ...end, days: 1.5 } }, { ...w, so: { ...so, story: '<b>' } }, { ...w, so: { ...so, picks: 'xx' } }, { ...w, so: { ...so, seconds: -1 } }, { ...w, so: { ...so, tempers: 'a,<b>' } }, { ...w, so: { ...so, beat: 'x y' } }, { ...w, so: { ...so, two: '1.2' } }]) bad.push(await post(b));
  ok('nonsense is refused', bad.every(x => x === 400)); ok('so is anything long', await post('x'.repeat(5000)) === 413); ok('and other sites', await post(w, 'https://example.com') === 403); ok('and reading', (await fetch(site + '/stat')).status === 405);
  ok('none of it was stored', (await ask('SELECT * FROM wars')).length === 2);
  // A database from before the newer columns gets them by itself
  for (const c of ['gave', 'seconds', 'played', 'quiet', 'foes', 'map', 'picks', 'story', 'device', 'tempers', 'beat', 'two', 'quit', 'acts', 'stand']) await ask(`ALTER TABLE wars DROP COLUMN ${c}`);
  const e = { ...w, war: 'eeeeeeee' }, row = async () => (await ask("SELECT * FROM wars WHERE war = 'eeeeeeee'"))[0], put = await post({ ...e, so, device: 'phone' }), was = await row(); ok('an older table grows the newer columns', put === 204 && was?.story === so.story && was.device === 'phone' && was.tempers === so.tempers && was.two === so.two && was.ended === null && (await ask('SELECT * FROM wars')).length === 3);
  await post({ ...e, so: { ...so, seconds: 20 } }); ok('a late report does not turn the clock back', (await row()).seconds === 50);
  await post({ ...e, end: { ...end, gave: true }, so: { ...so, seconds: 190, foes: 1 } }); await post({ ...e, so: { ...so, seconds: 900 } }); const q = await row(); ok('the end settles how it went', q.seconds === 190 && q.foes === 1 && q.gave === 1 && q.won === 1 && q.device === 'phone');
  const l = { ...w, war: 'cccccccc' }, left = async (quit, seconds) => { await post({ ...l, quit, so: { ...so, seconds, acts: 7, stand: '12.40' } }); return (await ask("SELECT quit, acts, stand, seconds FROM wars WHERE war = 'cccccccc'"))[0]; };
  await left('menu', 60); let u = await left('new', 60); ok('a war replaced where it was left says so', u.quit === 'new' && u.acts === 7 && u.stand === '12.40'); u = await left('hidden', 70); ok('and that stands', u.quit === 'new' && u.seconds === 60);
  ok('the first war is a kind of its own', await post({ ...w, war: 'ffffffff', mode: 'first', rivals: 1, level: 'easy', end }) === 204 && (await ask("SELECT won FROM wars WHERE mode = 'first'"))[0]?.won === 1);
  ok('a war in teams is a kind of its own', await post({ ...w, war: 'dddddddd', mode: 'teams', people: 2, end }) === 204 && (await ask("SELECT won FROM wars WHERE mode = 'teams'"))[0]?.won === 1);
}
async function wars() {
  const b = await chromium.launch(), errs = [], pg = async (person = true, like = { viewport: { width: 760, height: 640 } }) => { const c = await b.newContext(like); if (person) await c.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.posting = new Set(); p.on('request', q => { if (/\/stat$/.test(q.url())) { p.posting.add(q); p.fresh = true; } }); for (const k of ['requestfinished', 'requestfailed']) p.on(k, q => p.posting.delete(q)); await p.goto(site); return p; };
  const sent = async p => { for (let i = 0; (!p.fresh || p.posting.size) && i < 200; i++) await nap(50); p.fresh = false; }; // since the last look a report has set out, and all of them have arrived
  const mine = async (p, more = '') => { await sent(p); return ask(`SELECT * FROM wars WHERE player = '${await p.evaluate(() => localStorage.getItem('skirmish.player'))}' ${more} ORDER BY started`); }, over = (p, who) => p.evaluate(w => { __game.s.over = w === 'me' ? __game.me : w; }, who);
  const robot = await pg(false); await robot.click('#soloBtn'); await robot.click('#play'); await nap(500); ok('a browser driven by a script is not counted', await robot.evaluate(() => localStorage.getItem('skirmish.player')) === null); await robot.close();

  const a = await pg(); await nap(300); ok('the menu alone reports nothing', await a.evaluate(() => localStorage.getItem('skirmish.player')) === null);
  await a.click('#soloBtn'); await a.click('#play'); await nap(500); let r = await mine(a); ok('a solo war is counted when it starts', r.length === 1 && r[0].mode === 'solo' && r[0].people === 1 && r[0].rivals === await a.evaluate(() => __game.s.players.length - 1) && r[0].level !== null && r[0].ended === null); ok('played with a mouse, it says desktop', r[0].device === 'desktop');
  await a.reload(); await a.click('#resume'); await over(a, 'me'); await a.waitForSelector('#end:not([hidden])'); await nap(500); r = await mine(a); ok('resumed after a reload and won, it is the same war', r.length === 1 && r[0].won === 1 && r[0].days === 1);
  await a.click('#again'); await over(a, 1); await a.waitForSelector('#end:not([hidden])'); await nap(500); r = await mine(a, 'AND won = 0'); ok('playing again is another war, and a loss is a loss', r.length === 1);
  // A war with two dawns in it: what was picked, how everyone stood, and how far somebody got who looked away
  await a.click('#again'); for (const day of [1, 2]) { await a.evaluate(d => { __game.s.t = d * 45 - 0.1; }, day); if (day === 1) await a.click('#cards.perks button'); /* the third war has perks, which are not counted among the cards */ await a.click('#cards:not(.perks) button'); }
  const hide = () => a.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; }); await hide(); await nap(500); r = await mine(a, 'AND ended IS NULL');
  ok('looking away says how far they got', r.length === 1 && r[0].seconds >= 90 && r[0].foes === r[0].rivals && /^[bcwst]{4}$/.test(r[0].picks) && r[0].map === await a.evaluate(() => __game.s.place.join()) && r[0].tempers === await a.evaluate(() => __game.s.players.filter(p => p.id !== __game.me).map(p => p.temper).join()) && r[0].story.split(';').length === 2 && r[0].story.split(';')[1].split(',').length === r[0].rivals + 1 && r[0].played < 60);
  await a.click('#unpause'); await over(a, 'me'); await a.waitForSelector('#end:not([hidden])'); await nap(500); r = await mine(a, 'AND length(picks) > 0 AND ended IS NOT NULL'); ok('and the end replaces it', r.length === 1 && r[0].won === 1 && r[0].gave === 0 && r[0].story.split(';').length === 2);
  // Every way of leaving, from the first day on
  await a.click('#again'); await a.waitForFunction(() => !__game.opening); await a.evaluate(() => { __game.s.t = 30; }); await nap(300); await hide(); r = await mine(a, 'AND ended IS NULL');
  ok('looking away on the first day is told too', r.length === 1 && r[0].quit === 'hidden' && r[0].seconds >= 30 && r[0].acts === 0 && /^\d+\.\d+$/.test(r[0].stand)); const { war } = r[0], that = async () => (await mine(a, `AND war = '${war}'`))[0];
  await a.click('#unpause'); await a.evaluate(() => document.querySelector('#allBtn').click()); const home = await a.evaluate(() => { const b = __game.s.structs.find(b => b.k === 'base' && b.o === __game.me); return [b.x, b.y]; }), at = await onScreen(a, ...home); await a.mouse.click(at[0] + 40, at[1] - 110); await nap(300); await a.click('#moreBtn'); await a.click('#menuBtn'); r = await that(); ok('going to the menu says so, with the orders given', r.quit === 'menu' && r.acts === 1);
  await a.click('#soloBtn'); await a.click('#play'); await nap(500); r = await that(); ok('a new war in its place says so', r.quit === 'new' && r.ended === null && (await mine(a, 'AND ended IS NULL')).length === 2);
  await over(a, 'me'); await a.waitForSelector('#end:not([hidden])'); await nap(500); await mine(a);
  // Two rivals fall, and the third takes the base
  await a.click('#again'); await nap(200); const fate = await a.evaluate(() => { const s = __game.s, me = __game.me, all = s.players.filter(p => p.id !== me), fall = (who, by) => { const b = s.structs.find(b => b.k === 'base' && b.o === who); s.players[who].alive = false; s.structs = s.structs.filter(x => x !== b); s.troops = s.troops.filter(t => t.o !== who); s.ev.push({ k: 'out', who, by, x: b.x, y: b.y, gave: false }); }; window.__fall = fall; for (const p of all.slice(1)) fall(p.id, all[0].id); return { n: s.players.length, first: all[0].id, temper: all[0].temper }; });
  await nap(400); await a.evaluate(f => { __fall(__game.me, f.first); __game.s.over = f.first; }, fate); await a.waitForSelector('#end:not([hidden])'); await nap(500); r = await mine(a, 'AND beat IS NOT NULL');
  ok(`it says who took the base, and how the last two stood (${r[0]?.beat}, ${r[0]?.two})`, r.length === 1 && r[0].won === 0 && r[0].beat === fate.temper && (fate.n < 3 || /^\d+\.\d+\.\d+$/.test(r[0].two)));
  await a.click('#toMenu'); await a.click('#campaignBtn'); await a.click('#cpGo'); await nap(500); r = await mine(a, "AND mode = 'campaign'"); ok('a mission is counted by name', r.length === 1 && r[0].mission === await a.evaluate(() => __game.s.mission.id));
  await a.close();
  for (const [name, kind] of [['iPhone 13', 'phone'], ['iPhone 13 landscape', 'phone'], ['iPad Mini', 'tablet']]) { const { defaultBrowserType, ...like } = devices[name], p = await pg(true, like); await p.click('#soloBtn'); await p.click('#play'); await nap(500); const got = (await mine(p))[0]?.device; ok(`${name} says ${kind} (${got})`, got === kind); await p.close(); }

  const h = await pg(), j = await pg(); await h.click('#friendsBtn'); await h.fill('#frName', 'Ana'); await h.click('#frHost:not([disabled])'); await h.waitForSelector('#frRoom:not([hidden])'); const code = await h.textContent('#frShown');
  await j.goto(`${site}/#${code}`); await j.reload(); await j.waitForFunction(() => Net.status === 'ready'); await j.fill('#frName', 'Ben'); await j.click('#frGo'); await j.waitForSelector('#frRoom:not([hidden])'); await h.waitForFunction(() => document.querySelector('#frSeats').textContent.includes('Ben')); await h.click('#frStart');
  for (const p of [h, j]) await p.waitForFunction(() => Net.phase === 'play' && !document.querySelector('#hud').hidden); await nap(500);
  for (const p of [h, j]) await over(p, 0); for (const p of [h, j]) await p.waitForSelector('#end:not([hidden])'); await nap(500);
  for (const p of [h, j]) await sent(p); r = await ask("SELECT * FROM wars WHERE mode = 'online'"); ok('two people in a room are two rows of one war', r.length === 2 && r[0].war === r[1].war && r[0].player !== r[1].player && r.every(x => x.people === 2)); ok('one of them won', r.reduce((n, x) => n + x.won, 0) === 1);
  ok('no page errors ' + errs, !errs.length); await b.close();
}
async function queries() {
  const all = fs.readFileSync(path.join(root, 'worker/queries.sql'), 'utf8').replace(/^--.*$/gm, '').split(';').map(q => q.trim()).filter(Boolean); await ask("UPDATE wars SET started = started - 90000 WHERE mode = 'campaign'"); await ask("INSERT INTO wars (war, player, mode, people, rivals, level, started, seconds) VALUES ('ffffffff', 'qqqqqqqq', 'solo', 1, 3, 'normal', unixepoch() - 90000, 100)");
  fs.writeFileSync(path.join(dir, 'real.json'), JSON.stringify([{ results: await ask(all.at(-1)) }])); const lab = cp.spawnSync(process.execPath, [path.join(__dirname, 'lab.js'), '--real', path.join(dir, 'real.json')], { encoding: 'utf8' }); console.log(lab.stdout + lab.stderr); ok('the lab reads real wars', lab.status === 0 && /real solo wars: \d+ won/.test(lab.stdout));
  for (const q of all) { let r = []; try { r = await ask(q); } catch (e) { console.log(e.message); } ok(`query answers: ${JSON.stringify(r[0])}`, r.length > 0); }
}
(async () => { // the made-up reports go to a Worker that counts apart, because each takes no more than 40 a minute from one address
  const without = serve('off.json'); without.catch(() => {}); // those with a database share its folder, so one after another: two that open it at once can find it locked
  site = await serve('on.json', { d1_databases }, dir); const own = await serve('own.json', { d1_databases, ratelimits: [{ name: 'JOINS', namespace_id: '1', simple: { limit: 40, period: 60 } }] }, dir); await open(); const off = await without;
  await reports((body, origin = own) => post(body, origin, own), own); await wars(); await queries();
  ok('without a database reports are dropped quietly', await post({ war: 'cccccccc' }, off, off) === 204);
  const codes = []; for (let i = 0; i < 90; i++) codes.push(post('null')); ok('one address cannot send without end', (await Promise.all(codes)).includes(429));
})().catch(e => ok(e.stack, false)).finally(async () => { await Promise.all([close?.(), ...devs.map(d => d.stop())]); fs.rmSync(dir, { recursive: true, force: true }); process.exit(); });
