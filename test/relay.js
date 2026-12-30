// Runs the real relay in Cloudflare's local runtime, attacks it a little, then plays through it.
// node test/relay.js [screenshot dir] [part]     part: only attack, turns, screens or one of CASES, which are cases of net.js
const cp = require('child_process'), fs = require('fs'), net = require('net'), os = require('os'), path = require('path'), { chromium } = require('playwright'), out = process.argv[2] || '.', only = process.argv[3], root = path.join(__dirname, '..');
const ok = (n, v) => { console.log(v ? 'ok  ' : 'FAIL', 'relay:', n); if (!v) process.exitCode = 1; }, nap = ms => new Promise(r => setTimeout(r, ms));
const CASES = ['codes', 'blip', 'war', 'hostLeaves', 'morning', 'dropout', 'reload', 'alone', 'asleep', 'eight', 'rematch'];
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' };
const free = () => new Promise(r => { const q = net.createServer().listen(0, '127.0.0.1', () => { const { port } = q.address(); q.close(() => r(port)); }); });
async function serve() { // a local relay for each part, because one address may only open 40 connections a minute
  const port = await free(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skirmish-relay-')), d = cp.spawn(process.execPath, [path.join(root, 'node_modules/wrangler/bin/wrangler.js'), 'dev', '--port', port, '--ip', '127.0.0.1', '--inspector-port', await free(), '--show-interactive-dev-session=false', '--persist-to', dir], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] }), site = `http://127.0.0.1:${port}`;
  const stop = () => new Promise(r => { d.on('close', () => { fs.rmSync(dir, { recursive: true, force: true }); r(); }); d.kill(); });
  let log = ''; d.stdout.on('data', x => log += x); d.stderr.on('data', x => log += x);
  for (let i = 0; i < 60; i++) { await nap(500); if (await fetch(site + '/relay').then(r => r.ok, () => false)) return { site, stop }; } console.log(log); await stop(); throw new Error('the relay did not start'); }
let site;
const secret = c => c.repeat(20);
function dial(code, hello, origin = site) { // a bare client that keeps everything it hears
  const ws = new WebSocket(`${site.replace('http', 'ws')}/relay/${code}`, { headers: { origin } }), c = { ws, got: [], shut: null, send: v => ws.readyState === 1 && ws.send(typeof v === 'string' ? v : JSON.stringify(v)) };
  ws.onmessage = e => c.got.push(e.data === 'pong' ? 'pong' : JSON.parse(e.data)); ws.onerror = () => {}; ws.onclose = e => { c.shut = e.code; };
  return new Promise(r => { ws.onopen = () => { if (hello) c.send({ hello }); setTimeout(() => r(c), 250); }; ws.addEventListener('close', () => r(c)); }); }
async function rough() {
  const a = await dial('abcd', secret('a')), b = await dial('abcd', secret('b')), z = await dial('wxyz', secret('c')), ida = a.got[0]?.you, idb = b.got[0]?.you;
  ok('two people get different ids', /^[0-9a-f]{16}$/.test(ida) && ida !== idb); ok('the second hears about the first', b.got[0].here[0][0] === ida);
  a.send({ p: { name: 'A' }, id: idb }); await nap(150); ok('messages carry the true sender, whatever they claim', b.got.some(m => m.id === ida && m.p.name === 'A') && !b.got.some(m => m.id === idb));
  ok('other rooms hear nothing', z.got.length === 1); let n = b.got.length;
  a.send({ p: { x: 'y'.repeat(5000) } }); a.send('not json'); a.send('null'); a.send({ p: [1] }); a.send({ p: 7 }); await nap(150); ok('oversized and broken messages go nowhere', b.got.length === n && a.shut === null);
  const w = z.got.length, m = b.got.length, x = a.got.length; a.send({ to: idb, m: 'hello' }); a.send({ to: z.got[0].you, m: 'psst' }); a.send({ to: idb, m: 'y'.repeat(5000) }); a.send({ to: 5, m: {} }); await nap(150); ok('a letter reaches one person, in the same room only', b.got.length === m + 1 && b.got.at(-1).from === ida && b.got.at(-1).m === 'hello' && a.got.length === x && z.got.length === w); n = b.got.length;
  a.send('ping'); await nap(100); ok('ping is answered', a.got.includes('pong'));
  for (let i = 0; i < 300; i++) a.send({ p: { i } }); await nap(400); const through = b.got.length - n; ok(`a flood is thinned (${through} of 300 passed)`, through > 20 && through < 130);
  const quiet = await dial('abcd'); quiet.send({ p: { name: 'ghost' } }); await nap(150); ok('nobody speaks before saying hello', !b.got.some(m => m.p?.name === 'ghost')); quiet.ws.close();
  const again = await dial('abcd', secret('a')); ok('coming back takes over the old connection', again.got[0].you === ida && a.shut === 4010);
  const call = async (tab, n) => { const c = await dial('abcd'); c.send({ hello: secret('e'), tab, n }); await nap(200); return c; }, second = await call('t', 2), first = await call('t', 1); ok('a late call does not push out the newer one from the same page', second.shut === null && first.shut === 4011); const other = await call('u', 1); ok('but another tab does', second.shut === 4010 && other.shut === null); other.ws.close(); await nap(150);
  again.ws.close(); await nap(200); ok('leaving is announced', b.got.at(-1).left === ida);
  const crowd = []; for (let i = 0; i < 12; i++) crowd.push(await dial('abcd', 'crowd'.repeat(4) + 'abcdefghijkl'[i])); ok('a thirteenth person is turned away', crowd.slice(0, 11).every(c => c.shut === null) && crowd[11].shut === 4001);
  ok('pages on other sites cannot use it', (await dial('abcd', secret('d'), 'https://example.com')).got.length === 0); for (const c of [b, z, ...crowd]) c.ws.close();
}
async function turns() { // the clock, and a player whose place in the room was taken by strangers meanwhile
  const call = hello => dial('bcde', hello), a = await call(secret('a')), b = await call(secret('b')), seats = [a, b].map(c => c.got[0].you); b.send({ hello: 'x' }); a.send({ open: { w: 'w', go: { any: 1 }, seats } }); await nap(150); ok('the war is announced to everyone', [a, b].every(c => c.got.some(m => m.war?.go?.any === 1)));
  const at = []; a.ws.addEventListener('message', e => { if (/^{"t"/.test(e.data)) at.push(performance.now()); }); a.send({ sync: { w: 'w', era: '', at: 0, n: 2 } }); const beat = setInterval(() => a.send({ a: 0 }), 1000); b.ws.close(); await nap(12000); const gaps = at.slice(1).map((t, i) => t - at[i]), pairs = gaps.filter(g => g < 40).length;
  ok(`turns come one by one: ${pairs} of ${gaps.length} came right behind another`, gaps.length > 100 && pairs < 6);
  const crowd = await Promise.all(Array.from('abcdefghijk', x => call('strangers'.repeat(3) + x))), back = await call(); back.send({ hello: secret('b'), p: { name: 'B' } }); await nap(250); ok('a player gets back in however full the room is', back.shut === null && back.got[0]?.war?.go && crowd.every(c => c.shut === null)); ok('and has their name from the first moment', a.got.some(m => m.id === seats[1] && m.p.name === 'B'));
  clearInterval(beat); for (const c of [a, back, ...crowd]) c.ws.close(); }
async function screens() {
  const b = await chromium.launch(), pg = async url => (await (await b.newContext({ viewport: { width: 390, height: 664 } })).newPage()).goto(url).then(r => r.frame().page());
  const a = await pg(site); await a.click('#friendsBtn'); await a.fill('#frName', 'Ana'); await a.click('#frHost:not([disabled])'); await a.waitForSelector('#frRoom:not([hidden])'); const code = await a.textContent('#frShown'); ok('the button offers a link', await a.textContent('#frCopy') === 'Copy link');
  await a.evaluate(() => { navigator.clipboard.writeText = async t => { self.__copied = t; }; }); await a.click('#frCopy'); const link = await a.evaluate(() => __copied); ok('the link carries the code', link === `${site}/#${code}`);
  const c = await pg(link); await c.waitForFunction(() => Net.status === 'ready'); ok('opening it fills the code in', await c.inputValue('#frCode') === code); ok('and says why you are here', /invited to room/.test(await c.textContent('#frSay'))); await c.screenshot({ path: `${out}/R-invited.png` }); await c.fill('#frName', 'Ben'); await c.click('#frGo'); await c.waitForSelector('#frRoom:not([hidden])'); await a.waitForFunction(() => document.querySelector('#frSeats').textContent.includes('Ben')); ok('and joins the room', true); await a.screenshot({ path: `${out}/R-host.png` });
  const srv = await require('./serve.js')(), s = await pg(`http://localhost:${srv.address().port}/`); await s.click('#friendsBtn'); await s.waitForFunction(() => /only be played solo/.test(document.querySelector('#frSay').textContent), null, { timeout: 9000 }); ok('a copy without a relay says so', true);
  await s.click('#frBack'); ok('and Back returns to the menu', await s.isVisible('#soloBtn')); srv.close(); await b.close();
}
const play = c => new Promise(r => cp.spawn(process.execPath, [path.join(__dirname, 'net.js'), out, c], { stdio: 'inherit', env: { ...env, RELAY: site } }).on('close', x => { if (x) process.exitCode = 1; r(); }));
async function guesses() { const tries = []; for (let i = 0; i < 90; i++) /* over 40 even if a minute ticks over halfway */ tries.push(dial('mnpq', null)); const r = await Promise.all(tries); ok('guessing codes is slowed down', r.some(c => c.shut !== null && !c.got.length)); r.forEach(c => c.ws.close()); }
const PARTS = { attack: () => rough().then(guesses), turns, screens, ...Object.fromEntries(CASES.map(c => [c, () => play(c)])) };
if (only) (async () => { let stop; try { ({ site, stop } = await serve()); await PARTS[only](); } catch (e) { ok(e.stack, false); } await stop?.(); process.exit(); })();
else { const list = Object.keys(PARTS), go = () => { const c = list.shift(); if (c) cp.spawn(process.execPath, [__filename, out, c], { stdio: 'inherit' }).on('close', x => { if (x) process.exitCode = 1; go(); }); }; for (let i = 0; i < 4; i++) go(); }
