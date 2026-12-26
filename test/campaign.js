// The campaign in a real browser: choosing, saving, winning, losing. node test/campaign.js [screenshot dir]
// Whether the missions can be won by playing is test/mason.js.
const { chromium, devices } = require('playwright'), out = process.argv[2] || '.';
let srv; const ok = (tag, n, v) => { console.log(v ? 'ok  ' : 'FAIL', tag, n); if (!v) process.exitCode = 1; };
async function run(b, tag, opts) {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = [], T = (n, v) => ok(tag, n, v), get = f => p.evaluate(f), shot = n => p.screenshot({ path: `${out}/C-${tag}-${n}.png` }); p.on('pageerror', e => errs.push(e.message));
  const hit = q => p.evaluate(q => { const e = document.querySelector(q), r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return y < innerHeight && e.contains(document.elementFromPoint(x, y)); }, q), ended = () => p.waitForSelector('#end:not([hidden])', { timeout: 8000 }).then(() => p.waitForTimeout(400));
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(500);
  await get(() => localStorage.setItem('skirmish.v1', JSON.stringify({ keep: 1, s: { day: 6 } }))); await shot('0menu'); T('the menu still shows every button', await hit('#friendsBtn') && await hit('#campaignBtn'));
  await p.click('#campaignBtn'); await p.waitForTimeout(400); await shot('1list'); T('Start is in sight', await hit('#cpGo'));
  T('only the first mission is open', await get(() => [...document.querySelectorAll('#cpList button')].map(x => x.disabled).join()) === 'false,true,true');
  await p.click('#cpGo'); await p.waitForTimeout(500); T('it opens on the hill', await get(() => Math.abs(__game.cam.x - 800) < 5)); await p.waitForTimeout(3000); T('then goes home', await get(() => Math.abs(__game.cam.x - 240) < 60)); await shot('2hill');
  T('the goal is on screen', /Hold the hilltop/.test(await p.textContent('#goalText')) && await p.isVisible('#goal')); T('nothing covers the troop counts', await hit('#powers button:last-child'));
  // Leave, reload, carry on
  await get(() => { __game.s.t = 30; __game.s.mission.held = 1.5; }); await p.click('#menuBtn'); await p.reload(); await p.waitForTimeout(400); T('a saved war is untouched', await get(() => JSON.parse(localStorage.getItem('skirmish.v1'))?.keep === 1));
  await p.click('#campaignBtn'); T('it offers to continue', /Continue day 1/.test(await p.textContent('#cpGo')) && await p.isVisible('#cpOver')); await p.click('#cpGo'); await p.waitForTimeout(400); T('and picks up where it was', await get(() => __game.s.mission.held >= 1.5 && __game.s.t >= 30));
  // Win the hill: our troops alone on top, moments from the end
  await get(() => { const s = __game.s, z = s.mission.zone; s.troops = s.troops.filter(t => t.o === 0); s.troops.forEach((t, i) => { t.x = t.px = t.tx = z.x + i % 4 * 13; t.y = t.py = t.ty = z.y + (i >> 2) * 13; t.moving = false; }); s.mission.held = 3.97; });
  await ended(); await shot('3won'); T('holding the hill wins', /high ground/.test(await p.textContent('#endTitle'))); T('the next mission is offered', /Next mission/.test(await p.textContent('#again')));
  await p.click('#again'); await p.waitForTimeout(400); await shot('4next'); T('two are open now', await get(() => [...document.querySelectorAll('#cpList button')].filter(x => !x.disabled).length) === 2 && /Before dawn/.test(await p.textContent('#cpList [aria-pressed=true]')));
  // Miss the deadline at the bridge
  await p.click('#cpGo'); await p.waitForTimeout(900); await get(() => { const s = __game.s; s.day = 5; s.t = 6 * 45 - 0.5; }); await ended(); await shot('5lost'); T('dawn on Sunday loses the bridge', /Not this time/.test(await p.textContent('#endTitle')) && /Sunday/.test(await p.textContent('#endText')) && await get(() => __game.s.bridges.length === 1));
  await p.click('#again'); await p.waitForTimeout(300); T('Try again starts it over', await get(() => __game.s.t < 2 && __game.s.mission.id === 'bridge')); await get(() => { for (const b of __game.s.structs) if (b.x === 700 || b.x === 1015) b.o = 0; }); await ended(); T('both ends win it', /Next/.test(await p.textContent('#again')));
  // The fortress, and what it earns
  await p.click('#again'); await p.click('#cpGo'); await p.waitForTimeout(900); await shot('6keep'); await get(() => { const s = __game.s, q = s.structs.find(b => b.o === 1 && b.k === 'base'); s.troops = s.troops.filter(t => t.o === 0); s.troops.forEach((t, i) => { t.x = t.px = t.tx = q.x + 40 + i % 4 * 9; t.y = t.py = t.ty = q.y + (i >> 2) * 9; t.moving = false; }); q.capBy = 0; q.cap = 0.98; });
  await ended(); await shot('7prize'); T('taking the base earns the Mason\'s rule', /stand again at dawn/.test(await p.textContent('#endText'))); await p.click('#again'); await p.waitForTimeout(300); T('all three are done', await get(() => document.querySelectorAll('#cpList .done').length) === 3); await shot('8done');
  await p.click('#cpList button >> nth=0'); await p.click('#cpGo'); await p.waitForTimeout(400); T('and your walls mend from then on', await get(() => __game.s.players[0].mends === true)); T('no script errors ' + errs, !errs.length);
}
(async () => { srv = await require('./serve.js')(); const b = await chromium.launch();
  for (const r of await Promise.allSettled([run(b, 'desk', { viewport: { width: 1280, height: 800 } }), run(b, 'phone', { ...devices['iPhone 13'] })])) if (r.status === 'rejected') { console.log('FAIL', r.reason.message.slice(0, 400)); process.exitCode = 1; }
  await b.close(); srv.close(); })();
