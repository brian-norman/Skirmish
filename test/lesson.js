// Plays the tutorial start to finish with real input. node test/lesson.js [screenshot dir]
const { chromium, devices } = require('playwright'), out = process.argv[2] || '.';
const ok = (tag, n, v) => { console.log(v ? 'ok  ' : 'FAIL', tag, n); if (!v) process.exitCode = 1; };
async function run(b, tag, opts, touch) {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = [], T = (n, v) => ok(tag, n, v); p.on('pageerror', e => errs.push(e.message));
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(500);
  await p.evaluate(() => localStorage.setItem('skirmish.v1', JSON.stringify({ keep: 1, s: { day: 6 } })));
  await p.screenshot({ path: `${out}/L-${tag}-0menu.png` }); await p.click('#learn');
  const cdp = touch && await ctx.newCDPSession(p), pt = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
  const down = (x, y) => touch ? pt('touchStart', x, y) : p.mouse.move(x, y).then(() => p.mouse.down()), move = (x, y) => touch ? pt('touchMove', x, y) : p.mouse.move(x, y), up = () => touch ? pt('touchEnd') : p.mouse.up();
  const at = (x, y) => p.evaluate(([x, y]) => { const c = __game.cam; return [(x - c.x) * c.z + innerWidth / 2, (y - c.y) * c.z + innerHeight / 2]; }, [x, y]);
  const step = () => p.evaluate(() => [...document.querySelectorAll('#route i')].findIndex(d => d.className === 'now')), reach = async (i, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms && await step() < i) await p.waitForTimeout(80); T('reaches step ' + (i + 1), await step() >= i); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/L-${tag}-${i + 1}.png` }); };
  const mark = () => p.evaluate(() => { const m = __game.view.marks[0]; return m.at || m.line; });
  const tap = async (x, y) => { await down(x, y); await up(); }, box = async q => { const r = await p.locator(q).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const clear = async (n, x, y) => T(n + ' is not hidden behind a control', await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'map', [x, y]));
  await reach(0); let c = await at(...await mark()); await clear('base', ...c); await down(...c); await p.waitForTimeout(800); await up();
  await reach(1); c = await at(...await mark()); await clear('grey post', ...c); await tap(...c);
  await reach(2); await reach(3, 32000);
  c = await at(...await mark()); await clear('building spot', ...c); let t = await box('#t-barracks'); const L = touch ? 56 : 0; await down(...t); await move(t[0], t[1] - 40); await move(c[0], c[1] + L); await p.waitForTimeout(60); await up();
  await reach(4); t = await box('#t-wall'); touch ? await p.touchscreen.tap(...t) : await p.mouse.click(...t); const [l0, l1] = await mark(), a = await at(...l0), z = await at(...l1); await clear('wall line', ...a); await clear('wall line end', ...z);
  await down(...a); for (let i = 1; i <= 12; i++) await move(a[0] + (z[0] - a[0]) * i / 12 * 1.02, a[1] + (z[1] - a[1]) * i / 12 * 1.02); await up();
  await reach(5); await p.waitForSelector('#dawn:not([hidden])', { timeout: 9000 }); await p.click('#cards button >> nth=1'); T('morning choice', true);
  const pull = async (k, name) => { const c = await at(...await mark()); await clear(name, ...c); const t = await box('#t-' + k); await down(...t); await move(t[0], t[1] - 40); await move(c[0], c[1] + L); await p.waitForTimeout(60); await up(); };
  const rush = async name => { await p.click('#allBtn'); await p.waitForTimeout(150); const c = await at(...await mark()); await clear(name, ...c); await tap(...c); };
  await reach(6); await pull('castle', 'castle spot');
  await reach(7); await p.waitForTimeout(6500); await p.screenshot({ path: `${out}/L-${tag}-8raid.png` });
  await reach(8, 40000); await rush('camp'); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/L-${tag}-9charge.png` });
  await reach(9, 30000); if (await p.evaluate(() => __game.view.marks.length)) await rush('crowned barracks'); await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/L-${tag}-10crown.png` });
  await reach(10, 40000); await rush('crate'); await p.waitForTimeout(11000); await p.screenshot({ path: `${out}/L-${tag}-11hold.png` });
  await reach(11, 30000); await pull('strike', 'gate'); await p.waitForTimeout(1000); await p.screenshot({ path: `${out}/L-${tag}-12aim.png` });
  await reach(12); T('the airstrike breached the gate', await p.evaluate(() => __game.s.walls.filter(w => w.o === 1).length < 20)); await p.evaluate(() => { const s = __game.s; s.t = (s.day + 1) * 45 - 0.3; }); await p.waitForTimeout(900); T('later mornings do not interrupt', await p.evaluate(() => __game.s.day > 1 && document.querySelector('#dawn').hidden));
  const v = p.viewportSize(); await down(v.width / 2, v.height * .4); for (let i = 1; i < 14; i++) await move(v.width / 2 - i * 8, v.height * .4 + i * 3); await up();
  await reach(13); await rush('forest'); await p.waitForFunction(() => __game.s.lured, null, { timeout: 40000 }).catch(() => T('troops reach the forest', false)); await p.waitForTimeout(3500); await p.screenshot({ path: `${out}/L-${tag}-14ambush.png` });
  await reach(14, 40000); await rush('hill'); await reach(15, 40000); await rush('far bank'); await p.waitForTimeout(6000); await p.screenshot({ path: `${out}/L-${tag}-16bridge.png` });
  await reach(16, 40000); await rush('rival base'); await p.waitForTimeout(8000); await p.screenshot({ path: `${out}/L-${tag}-17fight.png` });
  await p.waitForSelector('#end:not([hidden])', { timeout: 60000 }); await p.waitForTimeout(150); T('ends ready', /ready/.test(await p.textContent('#endTitle'))); await p.screenshot({ path: `${out}/L-${tag}-end.png` });
  T('a saved war is untouched', await p.evaluate(() => JSON.parse(localStorage.getItem('skirmish.v1'))?.keep === 1));
  T('music is running', await p.evaluate(() => Music.state === 'running' && Music.steps > 100)); await p.evaluate(() => document.querySelector('#again').click()); await p.waitForTimeout(200);
  T('real game follows', await p.evaluate(() => document.querySelector('#lesson').hidden && __game.s.players.length === 4)); await p.click('.pill.snd'); await p.waitForTimeout(200); T('sound button silences it', await p.evaluate(() => Music.state === 'suspended'));
  T('no script errors ' + errs, !errs.length);
}
let srv; (async () => { srv = await require('./serve.js')(); const b = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  for (const r of await Promise.allSettled([run(b, 'desk', { viewport: { width: 1280, height: 800 } }), run(b, 'phone', { ...devices['iPhone 13'], colorScheme: 'light' }, true)])) if (r.status === 'rejected') { console.log('FAIL', r.reason.message.slice(0, 500)); process.exitCode = 1; }
  await b.close(); srv.close(); })();
