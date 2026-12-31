// @ts-nocheck
// Does the game answer the hand? A phone, with real touches, and time at its real pace, as this is about how long a touch takes.
import { PHONE, expect, hand, onScreen, test } from '../support/game-page.ts';

test('the game answers the hand', async ({ open, picture }) => {
  const { p, errs, get } = await open(PHONE, { fast: false });
  await p.addInitScript(() => {
    localStorage.setItem('skirmish.prefs', JSON.stringify({ tips: 99 }));
    self.buzzes = [];
    self.locks = [];
    navigator.vibrate = (x) => {
      buzzes.push(x);
      return true;
    };
    Object.defineProperty(navigator, 'wakeLock', {
      value: {
        request: async () => {
          const l = new EventTarget();
          l.release = async () => {
            locks.push('off');
            l.dispatchEvent(new Event('release'));
          };
          locks.push('on');
          return l;
        },
      },
    });
  });
  await p.goto('/');
  await p.waitForTimeout(300);
  expect.soft(await p.evaluate(() => !locks.length), 'the menu does not keep the phone awake').toBeTruthy();
  await p.click('#soloBtn');
  await p.click('#play');
  await p.waitForTimeout(500);
  {
    const [x, y] = [p.viewportSize().width / 2, p.viewportSize().height * 0.4];
    const z = () => p.evaluate(() => __game.cam.z);
    const wide = await z();
    await p.mouse.move(x, y);
    await p.mouse.wheel(0, -120);
    await p.waitForTimeout(400);
    const mine = await z();
    await p.waitForTimeout(3000);
    expect
      .soft(
        mine > wide && (await p.evaluate(() => !__game.opening)) && Math.abs((await z()) - mine) < 0.01,
        'moving the map ends the opening view',
      )
      .toBeTruthy();
  }
  await p.click('#moreBtn');
  await p.click('#menuBtn');
  await p.click('#soloBtn');
  await p.click('#play');
  await p.waitForFunction(() => !__game.opening);
  const { touches: send } = await hand(p, true);
  const { width: W, height: H } = p.viewportSize();
  const nap = (t) => p.waitForTimeout(t);
  const cam = () => get(() => [__game.cam.x, __game.cam.y, __game.cam.z]);
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const on = (x, y) => onScreen(p, x, y);
  expect.soft(await get(() => locks.at(-1) === 'on'), 'a war keeps the phone awake').toBeTruthy();
  // tap your own troops, tap nothing, hold, send
  const t = await get(() => {
    const t = __game.s.troops.find((t) => t.o === 0);
    return [t.x, t.y];
  });
  const T = await on(...t);
  await send('touchStart', [T]);
  await send('touchEnd', []);
  await nap(60);
  const n = await get(() => __game.view.sel.size);
  expect.soft(n, 'a tap on your troops picks up the bunch: ' + n).toBeGreaterThanOrEqual(5);
  expect.soft(await get(() => buzzes.length > 0), 'and buzzes').toBeTruthy();
  await p.click('#selChip');
  const empty = [W / 2, H * 0.28];
  await send('touchStart', [empty]);
  await send('touchEnd', []);
  await nap(60);
  expect
    .soft(
      (await get(() => document.querySelector('#allBtn').classList.contains('wiggle'))) &&
        (await get(() => !__game.view.sel.size)),
      'a tap on nothing points at Select all',
    )
    .toBeTruthy();
  const base = await on(
    ...(await get(() => {
      const b = __game.s.structs[0];
      return [b.x, b.y];
    })),
  );
  await get(() => {
    buzzes.length = 0;
  });
  base[0] -= 55;
  await send('touchStart', [base]);
  await nap(110);
  await picture(p, 'press');
  await nap(330);
  await picture(p, 'hold');
  await nap(500);
  await send('touchEnd', []);
  expect
    .soft(
      await get(() => buzzes.length >= 2 && __game.view.sel.size >= 12),
      'gathering ticks as troops join: ' + (await get(() => buzzes.length)),
    )
    .toBeTruthy();
  await get(() => {
    __game.cam.x = __game.s.w / 2;
    __game.cam.y = __game.s.h / 2;
  });
  await nap(60); // the war is a random one, and its base may be near an edge
  await send('touchStart', [empty]);
  await send('touchEnd', []);
  await nap(130);
  await picture(p, 'send');
  expect
    .soft(await get(() => !!__game.view.goal && !!__game.view.trail), 'an order leaves a mark on the map')
    .toBeTruthy();
  // off the map is nowhere to go (an order lets go of the troops, so pick them up again)
  await p.click('#allBtn');
  await get(() => {
    __game.cam.x = 0;
    __game.cam.y = __game.s.h / 2;
    __game.view.goal = null;
    buzzes.length = 0;
  });
  await nap(60);
  const aims = () =>
    get(() =>
      __game.s.troops
        .filter((t) => t.o === 0 && __game.view.sel.has(t.id))
        .map((t) => [t.id, t.tx, t.ty].join())
        .join(';'),
    );
  const aim = await aims();
  const off = await on(-60, await get(() => __game.s.h / 2));
  await send('touchStart', [off]);
  await send('touchEnd', []);
  await nap(60);
  expect
    .soft(
      off[0] > 0 &&
        aim &&
        aim === (await aims()) &&
        (await get(() => !__game.view.goal && buzzes.length === 1)),
      'a tap off the map sends nobody, and they stay selected',
    )
    .toBeTruthy();
  // flick, and catch it
  const flick = async () => {
    await send('touchStart', [[W * 0.3, H * 0.4]]);
    for (let i = 1; i <= 7; i++) {
      await send('touchMove', [[W * 0.3 + i * 16, H * 0.4 + i * 6]]);
      await nap(12);
    }
    await send('touchEnd', []);
  };
  await get(() => {
    __game.cam.x = __game.s.w / 2;
    __game.cam.y = __game.s.h / 2;
  });
  await flick();
  const a = await cam();
  await nap(350);
  const c = await cam();
  expect.soft(far(a, c), 'a flick keeps the map gliding: ' + far(a, c).toFixed(0)).toBeGreaterThan(15);
  await nap(1700);
  const d = await cam();
  await nap(300);
  expect.soft(far(d, await cam()), 'and it comes to rest').toBeLessThan(0.01);
  await get(() => {
    __game.cam.x = __game.s.w / 2;
    __game.cam.y = __game.s.h / 2;
  });
  await flick();
  const tray = await p.locator('#t-barracks').boundingBox();
  await send('touchStart', [[tray.x + 30, tray.y + 30]]);
  await nap(50);
  const e = await cam();
  await nap(250);
  expect.soft(far(e, await cam()), 'any touch catches it').toBeLessThan(0.01);
  await send('touchEnd', []);
  await nap(100);
  await get(() => {
    document.querySelector('#t-barracks').getAttribute('aria-pressed') === 'true' &&
      document.querySelector('#t-barracks').click();
  });
  // held still before letting go: no glide
  await send('touchStart', [[W * 0.3, H * 0.4]]);
  for (let i = 1; i <= 7; i++) {
    await send('touchMove', [[W * 0.3 + i * 16, H * 0.4]]);
    await nap(12);
  }
  await nap(160);
  await send('touchEnd', []);
  const f = await cam();
  await nap(200);
  expect.soft(far(f, await cam()), 'stopping first means stopping').toBeLessThan(0.01);
  // pinch, then lift one finger and keep dragging
  await send('touchStart', [
    [W * 0.35, H * 0.4],
    [W * 0.65, H * 0.4],
  ]);
  for (let i = 1; i <= 6; i++) {
    await send('touchMove', [
      [W * 0.35 - i * 6, H * 0.4],
      [W * 0.65 + i * 6, H * 0.4],
    ]);
    await nap(12);
  }
  const g = await cam();
  expect.soft(g[2], 'pinch zooms').toBeGreaterThan(c[2] * 1.1);
  await send('touchEnd', [[W * 0.35 - 36, H * 0.4]]);
  await nap(30);
  const h = await cam();
  for (let i = 1; i <= 6; i++) {
    await send('touchMove', [[W * 0.35 - 36 + i * 9, H * 0.4 + i * 5]]);
    await nap(12);
  }
  expect.soft(far(h, await cam()), 'one finger left carries on as a drag').toBeGreaterThan(12);
  await nap(120);
  await send('touchEnd', []);
  // pinch out until the whole map is small. A copy from past the edge of a picture is stretched by some browsers, though not by this one, so look for the copy itself
  await get(() => {
    self.pasts = 0;
    self.copies = 0;
    const P = CanvasRenderingContext2D.prototype;
    const f = P.drawImage;
    P.drawImage = function (c, ...v) {
      if (v.length === 8) {
        copies++;
        const [x, y, w, h] = v;
        if (x < 0 || y < 0 || x + w > c.width + 0.01 || y + h > c.height + 0.01) pasts++;
      }
      return f.call(this, c, ...v);
    };
  });
  for (let n = 0; n < 4; n++) {
    await send('touchStart', [
      [W * 0.1, H * 0.4],
      [W * 0.9, H * 0.4],
    ]);
    for (let i = 1; i <= 12; i++) {
      await send('touchMove', [
        [W * (0.1 + i * 0.025), H * 0.4],
        [W * (0.9 - i * 0.025), H * 0.4],
      ]);
      await nap(16);
    }
    await send('touchEnd', []);
  }
  const [beyond, drawn] = await get(() => [pasts, copies]);
  await picture(p, 'pinch');
  expect
    .soft(
      drawn > 0 && !beyond,
      `pinching out never stretches the map: ${drawn} copies, ${beyond} from past the edge`,
    )
    .toBeTruthy();
  expect.soft(errs, 'no script errors').toEqual([]);
});
