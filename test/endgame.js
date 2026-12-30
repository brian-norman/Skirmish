// The endgame as people see it: the announcement, the siege crate, siege power and giving up. node test/endgame.js [screenshot dir]
import { DESK, PHONE, browse, open } from './page.js';

const out = process.argv[2] || '.';
async function run(b, tag, opts, touch) {
  const { ctx, p, errs, T, get } = await open(b, tag, opts);
  const shot = (n) => p.screenshot({ path: `${out}/E-${tag}-${n}.png` });
  const press = (q) => (touch ? p.tap(q) : p.click(q));
  const news = (re) =>
    p
      .waitForFunction((r) => new RegExp(r).test(document.querySelector('#news').textContent), re, {
        timeout: 8000,
      })
      .then(
        () => true,
        () => false,
      );
  await p.goto('/');
  await p.waitForTimeout(400);
  await press('#soloBtn');
  await press('#play');
  await p.waitForTimeout(400);
  await p.waitForFunction(() => !__game.opening);
  await press('#moreBtn');
  T('nobody can concede at the start', await p.isHidden('#concede'));
  await press('#moreBtn');
  // two players left, late in the war, with nobody else about to spoil the picture
  await get(() => {
    const s = __game.s;
    const dead = s.players.filter((q) => q.id > 1).map((q) => q.id);
    for (const q of s.players) {
      q.ai = false;
      q.offer = null;
      if (dead.includes(q.id)) q.alive = false;
    }
    s.structs = s.structs.filter((b) => !dead.includes(b.o));
    s.troops = s.troops.filter((t) => !dead.includes(t.o));
    s.walls = s.walls.filter((w) => !dead.includes(w.o));
    s.day = Sim.RULES.final.from;
    s.t = s.day * 45 + 1;
    s.nextDrop = 1e9;
  });
  T('the endgame is announced', await news('The endgame'));
  await shot('1begins');
  T('and then the crate', await news('Siege crate coming'));
  await get(() => {
    const d = __game.s.drops[0];
    __game.cam.x = d.x;
    __game.cam.y = d.y;
  });
  await p.waitForTimeout(900);
  await shot('2marker');
  T(
    'the marker is on the map',
    await get(() => __game.s.drops[0].k === 'siege' && __game.s.t < __game.s.drops[0].at),
  );
  await get(() => {
    const s = __game.s;
    const d = s.drops[0];
    let i = 0;
    for (const t of s.troops) {
      if (t.o === 0) {
        t.x = t.px = t.tx = d.x + (i % 5) * 14 - 28;
        t.y = t.py = t.ty = d.y + 40 + ((i++ / 5) | 0) * 14;
      }
    }
    s.t = d.at - 3;
  });
  await p.waitForTimeout(1300);
  await shot('3falling');
  await get(() => {
    const d = __game.s.drops[0];
    __game.s.t = d.at;
    d.capBy = 0;
    d.cap = 0.5;
  });
  await p.waitForTimeout(700);
  await shot('4holding');
  await get(() => {
    __game.s.drops[0].cap = 0.99;
  });
  T('siege power is announced', await news('Siege power'));
  await p.waitForTimeout(500);
  await shot('5power');
  T(
    'and shown beside the player',
    await get(
      () =>
        document.querySelector('#powers .me').classList.contains('siege') &&
        /siege power/.test(document.querySelector('#powers .me').getAttribute('aria-label')),
    ),
  );
  await get(() => {
    const s = __game.s;
    s.t = (s.day + 1) * 45 - 0.1;
  });
  await p.waitForSelector('#dawn:not([hidden])');
  T('no walls are promised at dawn', /no free walls/.test(await p.textContent('#gift')));
  await shot('6dawn');
  await press('#cards button >> nth=0');
  await press('#moreBtn');
  T('conceding is offered', await p.isVisible('#concede'));
  T(
    'it fits on the screen',
    await get(() => {
      const r = document.querySelector('#concede').getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.height >= 44;
    }),
  );
  await press('#concede');
  await p.waitForTimeout(150);
  T(
    'one tap only asks',
    (await get(() => __game.s.over === null)) && /again/.test(await p.textContent('#concede')),
  );
  await shot('7sure');
  await press('#moreBtn');
  await press('#moreBtn');
  T('and closing the menu forgets it', (await p.textContent('#concede')) === 'Concede');
  await press('#concede');
  await press('#concede');
  await p.waitForSelector('#end:not([hidden])');
  await p.waitForTimeout(300);
  T(
    'two taps end it: ' + (await p.textContent('#endText')),
    (await p.textContent('#endTitle')) === 'You conceded' && (await get(() => __game.s.over === 1)),
  );
  await shot('8end');
  T('no script errors ' + errs, !errs.length);
  await ctx.close();
}
// The same with everyone still standing on the last day: warned the morning before, announced, and one giving up does not end it.
async function long(b) {
  const { ctx, p, errs, T } = await open(b, 'long', PHONE);
  const shot = (n) => p.screenshot({ path: `${out}/E-long-${n}.png` });
  await p.goto('/');
  await p.waitForTimeout(400);
  await p.tap('#soloBtn');
  await p.tap('#play');
  await p.waitForTimeout(400);
  await p.waitForFunction(() => !__game.opening);
  const dawn = async (days) => {
    await p.evaluate((k) => {
      const s = __game.s;
      for (const q of s.players) {
        q.ai = false;
        q.offer = null;
      }
      s.nextDrop = 1e9;
      s.day = Sim.RULES.final.late - k;
      s.t = (s.day + 1) * 45 - 1 / 60;
      s.n =
        Math.ceil(s.n / 30) * 30 +
        29; /* the morning and the start of the endgame in one step, as in a real war */
    }, days);
    await p.waitForSelector('#dawn:not([hidden])');
    return p.textContent('#gift');
  };
  T('no word of it two days before', !/endgame/.test(await dawn(3)));
  await p.tap('#cards button >> nth=0');
  T('a warning the morning before', /endgame begins tomorrow/.test(await dawn(2)));
  await shot('1warned');
  T(
    'it fits on the screen',
    await p.evaluate(() => {
      const r = document.querySelector('#cards').getBoundingClientRect();
      const g = document.querySelector('#gift').getBoundingClientRect();
      return g.top >= 0 && r.bottom <= innerHeight && g.right <= innerWidth;
    }),
  );
  await p.tap('#cards button >> nth=0');
  T('and on the day', /receive 4 walls.*begins today/.test(await dawn(1)));
  await p.tap('#cards button >> nth=0');
  T(
    'it begins with everyone still there',
    await p
      .waitForFunction(
        () =>
          /The endgame/.test(document.querySelector('#news').textContent) &&
          __game.s.final !== null &&
          __game.s.players.every((q) => q.alive),
        null,
        { timeout: 8000 },
      )
      .then(
        () => true,
        () => false,
      ),
  );
  await shot('2begins');
  await p.tap('#moreBtn');
  await p.tap('#concede');
  await p.tap('#concede');
  await p.waitForSelector('#end:not([hidden])');
  T(
    'giving up leaves the others at war',
    (await p.textContent('#endTitle')) === 'You conceded' &&
      /others fight on/.test(await p.textContent('#endText')) &&
      (await p.evaluate(() => __game.s.over === null)),
  );
  await p.waitForTimeout(400);
  await shot('3end');
  T('no script errors ' + errs, !errs.length);
  await ctx.close();
}
browse((b) => [
  run(b, 'desk', DESK),
  run(b, 'phone', PHONE, true),
  run(b, 'night', { viewport: { width: 740, height: 700 }, colorScheme: 'dark', reducedMotion: 'reduce' }),
  long(b),
]);
