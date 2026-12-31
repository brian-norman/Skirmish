// @ts-nocheck
// The endgame as people see it: the announcement, the siege crate, siege power and giving up.
import { DESK, NIGHT, PHONE, expect, test } from '../support/game-page.ts';

async function endgame({ open, picture }, opts, touch) {
  const { p, errs, get } = await open(opts);
  const shot = (n) => picture(p, n);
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
  expect.soft(await p.isHidden('#concede'), 'nobody can concede at the start').toBeTruthy();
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
  expect.soft(await news('The endgame'), 'the endgame is announced').toBeTruthy();
  await shot('1begins');
  expect.soft(await news('Siege crate coming'), 'and then the crate').toBeTruthy();
  await get(() => {
    const d = __game.s.drops[0];
    __game.cam.x = d.x;
    __game.cam.y = d.y;
  });
  await p.waitForTimeout(900);
  await shot('2marker');
  expect
    .soft(
      await get(() => __game.s.drops[0].k === 'siege' && __game.s.t < __game.s.drops[0].at),
      'the marker is on the map',
    )
    .toBeTruthy();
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
  expect.soft(await news('Siege power'), 'siege power is announced').toBeTruthy();
  await p.waitForTimeout(500);
  await shot('5power');
  expect
    .soft(
      await get(
        () =>
          document.querySelector('#powers .me').classList.contains('siege') &&
          /siege power/.test(document.querySelector('#powers .me').getAttribute('aria-label')),
      ),
      'and shown beside the player',
    )
    .toBeTruthy();
  await get(() => {
    const s = __game.s;
    s.t = (s.day + 1) * 45 - 0.1;
  });
  await p.waitForSelector('#dawn:not([hidden])');
  expect.soft(await p.textContent('#gift'), 'no walls are promised at dawn').toMatch(/no free walls/);
  await shot('6dawn');
  await press('#cards button >> nth=0');
  await press('#moreBtn');
  expect.soft(await p.isVisible('#concede'), 'conceding is offered').toBeTruthy();
  expect
    .soft(
      await get(() => {
        const r = document.querySelector('#concede').getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.height >= 44;
      }),
      'it fits on the screen',
    )
    .toBeTruthy();
  await press('#concede');
  await p.waitForTimeout(150);
  expect
    .soft(
      (await get(() => __game.s.over === null)) && /again/.test(await p.textContent('#concede')),
      'one tap only asks',
    )
    .toBeTruthy();
  await shot('7sure');
  await press('#moreBtn');
  await press('#moreBtn');
  expect.soft(await p.textContent('#concede'), 'and closing the menu forgets it').toBe('Concede');
  await press('#concede');
  await press('#concede');
  await p.waitForSelector('#end:not([hidden])');
  await p.waitForTimeout(300);
  expect
    .soft(
      (await p.textContent('#endTitle')) === 'You conceded' && (await get(() => __game.s.over === 1)),
      'two taps end it: ' + (await p.textContent('#endText')),
    )
    .toBeTruthy();
  await shot('8end');
  expect.soft(errs, 'no script errors').toEqual([]);
}
// The same with everyone still standing on the last day: warned the morning before, announced, and one giving up does not end it.
test('with everyone still standing on the last day', async ({ open, picture }) => {
  const { p, errs } = await open(PHONE);
  const shot = (n) => picture(p, n);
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
  expect.soft(/endgame/.test(await dawn(3)), 'no word of it two days before').toBeFalsy();
  await p.tap('#cards button >> nth=0');
  expect.soft(await dawn(2), 'a warning the morning before').toMatch(/endgame begins tomorrow/);
  await shot('1warned');
  expect
    .soft(
      await p.evaluate(() => {
        const r = document.querySelector('#cards').getBoundingClientRect();
        const g = document.querySelector('#gift').getBoundingClientRect();
        return g.top >= 0 && r.bottom <= innerHeight && g.right <= innerWidth;
      }),
      'it fits on the screen',
    )
    .toBeTruthy();
  await p.tap('#cards button >> nth=0');
  expect.soft(await dawn(1), 'and on the day').toMatch(/receive 4 walls.*begins today/);
  await p.tap('#cards button >> nth=0');
  expect
    .soft(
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
      'it begins with everyone still there',
    )
    .toBeTruthy();
  await shot('2begins');
  await p.tap('#moreBtn');
  await p.tap('#concede');
  await p.tap('#concede');
  await p.waitForSelector('#end:not([hidden])');
  expect
    .soft(
      (await p.textContent('#endTitle')) === 'You conceded' &&
        /others fight on/.test(await p.textContent('#endText')) &&
        (await p.evaluate(() => __game.s.over === null)),
      'giving up leaves the others at war',
    )
    .toBeTruthy();
  await p.waitForTimeout(400);
  await shot('3end');
  expect.soft(errs, 'no script errors').toEqual([]);
});

test('between two, with a mouse', ({ open, picture }) => endgame({ open, picture }, DESK));
test('between two, on a phone', ({ open, picture }) => endgame({ open, picture }, PHONE, true));
test('between two, in the dark and with reduced motion', ({ open, picture }) =>
  endgame({ open, picture }, { ...NIGHT, reducedMotion: 'reduce' }));
