// Plays the tutorial start to finish with real input: its two parts side by side, then everything a learner can get wrong.
// node test/lesson.js [screenshot dir]
const { chromium, devices } = require('playwright'), out = process.argv[2] || '.';
const ok = (tag, n, v) => { console.log(v ? 'ok  ' : 'FAIL', tag, n); if (!v) process.exitCode = 1; };
async function run(b, tag, opts, touch, part) { // part 0: the basics, as a newcomer. part 1: tactics, coming back for them
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errs = [], T = (n, v) => ok(tag, n, v); p.on('pageerror', e => errs.push(e.message));
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(500);
  if (part) { await p.evaluate(() => { localStorage.setItem('skirmish.v1', JSON.stringify({ keep: 1, s: { day: 6 } })); localStorage.setItem('skirmish.prefs', JSON.stringify({ learnt: 1, tips: 4, wars: 0 })); }); await p.reload(); await p.waitForTimeout(500); T('the menu offers the second part', await p.textContent('#learn b') === 'Learn tactics'); }
  else T('the menu points a newcomer at the tutorial', await p.evaluate(() => document.querySelector('#learn').className === 'go' && document.querySelector('#learn b').textContent === 'Learn to play'));
  T('every menu button is on screen', await p.evaluate(() => [...document.querySelectorAll('#home button:not([hidden])')].every(b => b.getBoundingClientRect().bottom <= innerHeight)));
  await p.screenshot({ path: `${out}/L-${tag}-${part}menu.png` }); await p.click('#learn');
  const cdp = touch && await ctx.newCDPSession(p), pt = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
  const down = (x, y) => touch ? pt('touchStart', x, y) : p.mouse.move(x, y).then(() => p.mouse.down()), move = (x, y) => touch ? pt('touchMove', x, y) : p.mouse.move(x, y), up = () => touch ? pt('touchEnd') : p.mouse.up();
  const at = (x, y) => p.evaluate(([x, y]) => { const c = __game.cam; return [(x - c.x) * c.z + innerWidth / 2, (y - c.y) * c.z + innerHeight / 2]; }, [x, y]);
  const reach = async (id, ms = 6000) => { T('reaches ' + id, await p.waitForFunction(id => document.querySelector('#route').dataset.step === id, id, { timeout: ms, polling: 50 }).then(() => true, () => false)); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/L-${tag}-${id}.png` });
    T(id + ' says it in three lines', await p.evaluate(() => { const q = document.querySelector('#lessonText'); return q.getBoundingClientRect().height < 3.2 * parseFloat(getComputedStyle(q).lineHeight); })); };
  const mark = () => p.evaluate(() => { const m = __game.view.marks[0]; return m.at || m.line; });
  const tap = async (x, y) => { await down(x, y); await up(); }, box = async q => { const r = await p.locator(q).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const clear = async (n, x, y) => T(n + ' is not hidden behind a control', await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'map', [x, y]));
  const pull = async (k, name) => { const c = await at(...await mark()); await clear(name, ...c); const t = await box('#t-' + k); await down(...t); await move(t[0], t[1] - 40); await move(c[0], c[1] + L); await p.waitForTimeout(60); await up(); };
  const rush = async name => { await p.click('#allBtn'); await p.waitForTimeout(150); const c = await at(...await mark()); await clear(name, ...c); await tap(...c); };
  const shot = n => p.screenshot({ path: `${out}/L-${tag}-${n}.png` }), L = touch ? 56 : 0;
  const spin = async rounds => { const id = await p.evaluate(() => document.querySelector('#route').dataset.step), v = p.viewportSize(); // the dice roll by themselves, and tapping changes nothing
    for (let i = 0; i < rounds; i++) { const till = (n, t) => p.waitForFunction(([n, t]) => __game.view.duel?.n === n && __game.view.duel.t >= t, [n, t], { timeout: 15000, polling: 50 }).then(() => true, () => false);
      await till(i, 0.5); await shot('meet-' + id + (i + 1)); const was = await p.evaluate(() => __game.view.duel.t); await tap(v.width / 2, v.height * .4); T(id + ' ignores a tap', await p.evaluate(([n, was]) => { const d = __game.view.duel; return d.n === n && d.t - was < 1.5 && !/tap/i.test(document.querySelector('#lessonText').textContent); }, [i, was]));
      T(`${id} rolls by itself, round ${i + 1}`, await till(i, 5.6)); await shot('roll-' + id + (i + 1)); T(id + ' says what came of it in three lines', await p.evaluate(() => { const q = document.querySelector('#lessonText'); return q.getBoundingClientRect().height < 3.2 * parseFloat(getComputedStyle(q).lineHeight); })); } };
  if (!part) {
    await reach('tour'); for (const n of ['Your base', 'Your troops', 'Barracks', "Red's base"]) { await p.waitForTimeout(1000); T(`the tour names ${n}`, await p.evaluate(n => __game.view.marks[0].tag === n, n)); await shot('tour-' + n.replace(/\W/g, '')); const c = await at(...await mark()); await clear(n, ...c); await tap(...c); }
    await reach('gather'); let c = await at(...await mark()); await clear('base', ...c); await down(...c); await p.waitForTimeout(800); await up();
    await reach('send'); c = await at(...await mark()); await clear('grey post', ...c); await tap(...c);
    await reach('hold'); await reach('build', 32000); await pull('barracks', 'building spot');
    await reach('look'); const v = p.viewportSize(); await down(v.width / 2, v.height * .4); for (let i = 1; i < 14; i++) await move(v.width / 2 - i * 8, v.height * .4 + i * 3); await up();
    await reach('dice'); await spin(2);
    await reach('wall', 12000); const t = await box('#t-wall'); touch ? await p.touchscreen.tap(...t) : await p.mouse.click(...t); const [l0, l1] = await mark(), a = await at(...l0), z = await at(...l1); await clear('wall line', ...a); await clear('wall line end', ...z);
    await down(...a); for (let i = 1; i <= 12; i++) await move(a[0] + (z[0] - a[0]) * i / 12 * 1.02, a[1] + (z[1] - a[1]) * i / 12 * 1.02); await up();
    await reach('raid'); T('raiders get stuck at the wall', await p.waitForFunction(() => /^Stuck/.test(document.querySelector('#lessonText').textContent), null, { timeout: 15000 }).then(() => true, () => false)); await shot('raid-stuck');
    await reach('break', 40000); await rush('ground behind the wall'); await p.waitForFunction(() => /breaking it/.test(document.querySelector('#lessonText').textContent), null, { timeout: 15000 }); await shot('break-hit');
    await reach('day', 30000); T('nothing is left of the ring, seen or unseen', await p.evaluate(() => __game.s.walls.filter(w => w.o === 1).length === 20 && !__game.s.troops.some(t => t.o === 0 && t.wall))); await p.waitForSelector('#dawn:not([hidden])', { timeout: 9000 }); await p.click('#cards button >> nth=1'); T('morning choice', true);
    await reach('castle'); await pull('castle', 'castle spot'); await reach('extra'); await spin(1);
    await p.waitForSelector('#ready:not([hidden])', { timeout: 20000 }); await p.waitForTimeout(500); await shot('ready'); T('the basics are remembered', await p.evaluate(() => JSON.parse(localStorage.getItem('skirmish.prefs')).learnt === 1));
    await p.click('#readyMore'); await reach('charge'); T('the second part follows on', await p.evaluate(() => document.querySelectorAll('#route i').length === 12));
    await p.click('#moreBtn'); await p.click('#menuBtn'); await p.waitForTimeout(300); T('every button still fits', await p.evaluate(() => [...document.querySelectorAll('#home button:not([hidden])')].every(b => b.getBoundingClientRect().bottom <= innerHeight))); T('the menu offers the way back', await p.textContent('#learn b') === 'Resume tutorial'); await p.click('#learn'); await p.waitForTimeout(300); T('and goes on from there', /^(charge|crown)$/.test(await p.evaluate(() => document.querySelector('#route').dataset.step))); // the camp may have fallen already: the troops were next to it
  } else {
    await reach('charge'); T('the basics are in place', await p.evaluate(() => { const s = __game.s, n = k => s.structs.filter(b => b.o === 0 && b.k === k).length; return n('barracks') === 2 && n('castle') === 1 && s.day === 1; }));
    await rush('camp'); await p.waitForTimeout(1500); await shot('10charge');
    await reach('crown', 30000); if (await p.evaluate(() => __game.view.marks.length)) await rush('crowned barracks'); await p.waitForTimeout(2500); await shot('11crown');
    await reach('crate', 40000); await rush('crate'); await p.waitForTimeout(11000); await shot('12hold');
    await reach('strike', 30000); await pull('strike', 'wall'); await p.waitForTimeout(1000); await shot('13aim');
    await reach('wood'); T('the airstrike breached the wall', await p.evaluate(() => __game.s.walls.filter(w => w.o === 1).length < 20)); await p.evaluate(() => { const s = __game.s; s.t = (s.day + 1) * 45 - 0.3; }); await p.waitForTimeout(900); T('later mornings do not interrupt', await p.evaluate(() => __game.s.day > 1 && document.querySelector('#dawn').hidden));
    await rush('forest'); await p.waitForFunction(() => __game.s.lured, null, { timeout: 40000 }).catch(() => T('troops reach the forest', false)); await p.waitForTimeout(3500); await shot('14ambush');
    await reach('slope', 40000); await spin(2); await reach('hill', 12000); await rush('hill'); await reach('uphill', 40000); T('they fight uphill', await p.waitForFunction(() => /fighting uphill/.test(document.querySelector('#lessonText').textContent), null, { timeout: 15000 }).then(() => true, () => false)); await p.waitForTimeout(700); await shot('uphill-fight'); await reach('bridge', 40000); await rush('far bank'); await p.waitForTimeout(6000); await shot('16bridge');
    await reach('lake', 40000); await rush('far shore'); await p.waitForTimeout(3000); await shot('16lake');
    await reach('siege', 40000); await rush('siege crate'); await p.waitForTimeout(9000); await shot('16siege'); await p.waitForFunction(() => Sim.sieging(__game.s, 0), null, { timeout: 40000 }).catch(() => T('the siege crate opens', false));
    await reach('take', 40000); T('the last step cannot be skipped', await p.evaluate(() => document.querySelector('#lessonSkip').hidden)); await rush('rival base'); await p.waitForTimeout(8000); await shot('17fight');
    await p.waitForSelector('#end:not([hidden])', { timeout: 60000 }); await p.waitForTimeout(500); T('ends ready', /ready/.test(await p.textContent('#endTitle'))); await shot('end');
    T('a saved war is untouched', await p.evaluate(() => JSON.parse(localStorage.getItem('skirmish.v1'))?.keep === 1));
    T('music is running', await p.evaluate(() => Music.state === 'running' && Music.steps > 100)); await p.evaluate(() => document.querySelector('#again').click()); await p.waitForTimeout(200);
    T('the first real war is an easy one', await p.evaluate(() => document.querySelector('#lesson').hidden && __game.s.players.length === 2 && JSON.parse(localStorage.getItem('skirmish.prefs')).level === 'easy')); await p.click('#moreBtn'); await p.click('.pill.snd'); await p.waitForTimeout(200); T('sound button silences it', await p.evaluate(() => Music.state === 'suspended'));
  }
  T('no script errors ' + errs, !errs.length); await ctx.close();
}
// Learners who do something else: each in a browser of their own.
async function wrong(b) {
  const go = async (tag, f, prefs) => { const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(), errs = [], T = (n, v) => ok(tag, n, v); p.on('pageerror', e => errs.push(e.message));
    if (prefs) await p.addInitScript(x => localStorage.getItem('skirmish.prefs') || localStorage.setItem('skirmish.prefs', JSON.stringify(x)), prefs);
    await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(500);
    const says = async re => { const t = Date.now(); let x; while (!re.test(x = await p.textContent('#lessonText')) && Date.now() - t < 1500) await p.waitForTimeout(50); T(`is told: ${x}`, re.test(x)); };
    const mark = () => p.evaluate(() => { const [x, y] = __game.view.marks[0].at, c = __game.cam; return [(x - c.x) * c.z + innerWidth / 2, (y - c.y) * c.z + innerHeight / 2]; });
    try { await f(p, T, says, mark); } catch (e) { T(e.message.slice(0, 300), false); } T('no script errors ' + errs, !errs.length); await ctx.close(); };
  const skip = p => p.click('#lessonSkip'), open = async p => { await p.click('#learn'); await skip(p); await p.waitForTimeout(900); }; // past the tour of the bases
  const pace = async (p, v) => { await p.click('#moreBtn'); await p.click(`#speed [data-v="${v}"]`); await p.click('#moreBtn'); }; // unfold, choose, fold away again
  await Promise.all([
    go('slips', async (p, T, says, mark) => { await open(p); let c = await mark(); await p.mouse.click(...c); await says(/^Nearly/); await p.mouse.move(c[0] - 120, c[1] - 120); await p.mouse.down(); await p.mouse.move(c[0] + 90, c[1] + 90, { steps: 8 }); await p.mouse.up(); await says(/Dragging moves the map/);
      await p.click('#allBtn'); await p.waitForTimeout(700); c = await mark(); await p.mouse.click(...c, { button: 'right' }); await says(/right-click/); await pace(p, 0); await says(/^Paused/); }),
    go('slow', async (p, T, says, mark) => { await p.click('#learn'); await p.waitForTimeout(500); for (const re of [/^The small dots/, /^A hall/, /^This is Red/, /^Now pick up/]) { await p.mouse.move(...await mark()); await p.mouse.down(); await p.waitForTimeout(400); await p.mouse.up(); await says(re); await p.waitForTimeout(900); } }), // a finger that lingers still taps
    go('rusher', async (p, T) => { await open(p); await p.click('#allBtn'); await p.waitForTimeout(200); await p.evaluate(() => { const s = __game.s, r = s.structs.find(b => b.k === 'base' && b.o === 1); Sim.apply(s, 0, ['go', r.x, r.y, '*']); }); await pace(p, 2.5); await p.waitForTimeout(32000);
      T('storming the rival base does not end the lesson', await p.evaluate(() => document.querySelector('#end').hidden && __game.s.over === null)); }),
    go('skipper', async (p, T) => { await open(p); for (let i = 0; i < 12; i++) { await skip(p); await p.waitForTimeout(120); } T('skipping the basics reaches the halfway screen', await p.isVisible('#ready')); await p.click('#readyMore'); for (let i = 0; i < 11; i++) { await p.waitForTimeout(120); await p.click('#lessonSkip'); }
      await p.waitForTimeout(400); T('and the rest the last step', /Now win/.test(await p.textContent('#lessonText')) && await p.isHidden('#lessonSkip')); await p.click('#moreBtn'); await p.click('#menuBtn'); }),
    go('returner', async (p, T, says, mark) => { const step = () => p.evaluate(() => document.querySelector('#route').dataset.step), leave = async reload => { await p.click('#moreBtn'); await p.click('#menuBtn'); if (reload) { await p.reload(); await p.waitForTimeout(400); } }, back = async () => { await p.click('#learn'); await p.waitForTimeout(400); };
      await p.click('#learn'); T('the menu and sound start folded away', await p.isHidden('#menuBtn')); await p.click('#moreBtn'); T('and unfold', await p.isVisible('#menuBtn')); await p.mouse.click(300, 700); T('and a touch elsewhere folds them', await p.isHidden('#menuBtn')); await leave(); T('nothing to resume before the first tap', await p.isHidden('#relearn') && await p.textContent('#learn b') === 'Learn to play');
      await p.click('#learn'); await p.waitForTimeout(400); await p.mouse.click(...await mark()); await p.waitForTimeout(300); await leave(); await back(); await says(/^The small dots/);
      for (const id of await p.evaluate(() => Lesson.STEPS.map(q => q.id))) { if (id === 'charge') { await p.click('#readyMore'); await p.waitForTimeout(200); }
        const count = () => p.evaluate(() => [__game.s.troops.length, __game.s.structs.length, __game.s.walls.length].join()); await pace(p, 0); await p.waitForTimeout(100); const was = await count(); await leave(id !== 'tour'); if (id === 'build') await p.screenshot({ path: `${out}/L-return-menu.png` });
        await p.evaluate(() => { document.querySelector('#learn').click(); document.querySelector('[data-v="0"]').click(); }); await p.waitForTimeout(100); T(`comes back to ${id} as it was`, await step() === id && await count() === was); await pace(p, 1);
        if (id === 'dice') { await p.waitForTimeout(2000); await leave(true); await back(); T('the round starts over', await p.evaluate(() => __game.s.duel.t >= 0 && __game.s.duel.t < 2)); await p.waitForTimeout(5300); await says(/^5 beats 3/); }
        if (id === 'hold') T('with the barracks in view', await p.evaluate(() => { const c = __game.cam, b = __game.s.structs.find(b => b.k === 'barracks'); return Math.abs(b.x - c.x) * c.z < innerWidth / 2 && Math.abs(b.y - c.y) * c.z < innerHeight / 2; }));
        if (id !== 'take') { await p.waitForTimeout(100); await skip(p); await p.waitForTimeout(150); } }
      await leave(); await p.click('#relearn'); await p.waitForTimeout(300); T('or starts over from the first step', await step() === 'tour'); }),
    go('leaver', async (p, T) => { await open(p); for (let i = 0; i < 12; i++) await skip(p); await p.click('#readyPlay'); await p.waitForFunction(() => !__game.opening); T('may go to an easy war after the basics', await p.evaluate(() => __game.s.players.length === 2 && !document.querySelector('#hint').hidden && document.querySelector('#lesson').hidden)); T('which opens with the goal', /Take every rival base/.test(await p.textContent('#news'))); }),
    go('explorer', async (p, T) => { await p.evaluate(() => __game.begin(Sim.create({ players: 2, seed: 42, shape: 'plains', climate: 'meadow' }), 'easy')); const told = async (k, re) => T(`meeting a ${k} explains it`, await p.waitForFunction(r => !document.querySelector('#hint').hidden && new RegExp(r).test(document.querySelector('#hintText').textContent), re, { timeout: 26000 }).then(() => true, () => false));
      await p.evaluate(() => { const s = __game.s, t = s.troops.filter(t => t.o === 0), put = (t, x, y) => { t.x = t.px = t.tx = x; t.y = t.py = t.ty = y; }; s.nextDrop = 1e9; put(t[0], ...s.woods[0]); put(t[1], ...s.hills[0]); put(t[2], ...s.bridges[0]); });
      const got = []; for (let i = 0; i < 3; i++) { await p.waitForFunction(g => { const x = document.querySelector('#hintText').textContent; return /^(Forest|Hill|River)/.test(x) && !g.includes(x); }, got, { timeout: 16000 }); got.push(await p.textContent('#hintText')); if (!i) await p.screenshot({ path: `${out}/L-note.png` }); } T('forest, hill and river are each explained when met', got.length === 3);
      await p.evaluate(() => { __game.s.nextDrop = __game.s.t; }); await told('crate', '^A supply crate'); await p.click('#hintX'); T('and hiding tips hides them for good', await p.evaluate(() => document.querySelector('#hint').hidden && JSON.parse(localStorage.getItem('skirmish.prefs')).seen.length === 13)); }, { tips: 4, learnt: 1, wars: 1 }),
    go('veteran', async (p, T) => { T('keeps their menu', await p.evaluate(() => document.querySelector('#campaignBtn').className === 'go' && document.querySelector('#learn b').textContent === 'Tutorial')); await open(p); for (let i = 0; i < 12; i++) await skip(p); await p.click('#readyPlay'); await p.waitForTimeout(300); T('and their own settings', await p.evaluate(() => __game.s.players.length === 6)); }, { tips: 99, rivals: 5, level: 'hard' }),
  ]);
}
// The fights in the lesson are left to the dice, so play them often: each must end, however they fall.
function fights() {
  globalThis.self = globalThis; globalThis.Sim = require('../public/sim.js'); (0, eval)(require('fs').readFileSync(require('path').join(__dirname, '../public/tutorial.js'), 'utf8'));
  const { Lesson, Sim } = globalThis;
  for (const portrait of [true, false]) for (const id of ['raid', 'break', 'charge', 'wood', 'uphill']) { let stuck = 0, sum = 0; const N = 60, i = Lesson.STEPS.findIndex(q => q.id === id), st = Lesson.STEPS[i];
    for (let k = 0; k < N; k++) { const s = Sim.fit(Lesson.build(portrait, [0, 1])), e = { s, sel: 0 }, run = () => { s.ev.length = 0; s.players[0].offer = null; Lesson.care(s, i); Sim.step(s, 1 / 30); }; s.rng = k * 7919 + 1; for (const q of Lesson.STEPS.slice(0, i)) { q.enter?.(s); q.skip?.(s); } for (let j = 0; j < 30; j++) run();
      st.enter(s); if (id !== 'raid' && id !== 'uphill') Sim.apply(s, 0, ['go', ...st.mark(e)[0].at, '*']); let n = 0; for (; n < 90 * 30 && !st.done(e); n++) { st.tick?.(s, e); run(); } stuck += n >= 90 * 30; sum += n / 30; }
    ok(portrait ? 'phone' : 'desk', `${id} always ends: ${N - stuck} of ${N}, ${(sum / N).toFixed(0)} s on average`, !stuck); }
  // The troops that broke the wall must not already be fighting the camp of the next step, or it falls before anyone is asked to charge it.
  for (const portrait of [true, false]) { const at = id => Lesson.STEPS.findIndex(q => q.id === id), s = Sim.fit(Lesson.build(portrait, [0, 1])), e = { s, sel: 0 }, i = at('charge'), wall = Lesson.STEPS[at('break')], run = k => { s.ev.length = 0; s.players[0].offer = null; Lesson.care(s, k); Sim.step(s, 1 / 30); };
    for (const q of Lesson.STEPS.slice(0, at('break'))) { q.enter?.(s); q.skip?.(s); } wall.enter(s); Sim.apply(s, 0, ['go', ...wall.mark(e)[0].at, '*']); for (let n = 0; n < 90 * 30 && !wall.done(e); n++) run(at('break'));
    for (const q of Lesson.STEPS.slice(at('break') + 1, i)) { q.enter?.(s); q.skip?.(s); } for (let n = 0; n < 300; n++) run(i - 1); Lesson.STEPS[i].enter(s); for (let n = 0; n < 600; n++) run(i);
    ok(portrait ? 'phone' : 'desk', 'the camp waits to be charged', !Lesson.STEPS[i].done(e)); }
}
let srv; (async () => { fights(); srv = await require('./serve.js')(); const b = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  for (const r of await Promise.allSettled([...[0, 1].flatMap(part => [run(b, 'desk', { viewport: { width: 1280, height: 800 } }, false, part), run(b, 'phone', { ...devices['iPhone 13'], colorScheme: 'light' }, true, part)]), wrong(b)])) if (r.status === 'rejected') { console.log('FAIL', r.reason.message.slice(0, 500)); process.exitCode = 1; }
  await b.close(); srv.close(); })();
