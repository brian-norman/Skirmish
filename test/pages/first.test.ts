// @ts-nocheck
// The first war, with its coach, in a real browser, with mouse and touch: the basics, the prompts after them, leaving and coming back.
// Whether doing what the coach says wins is test/unit/first-war.test.ts.
import { DESK, PHONE, expect, hand, inSight, onScreen, test, threeLines } from '../support/game-page.ts';

async function firstWar({ open, picture }, opts, touch) {
  const { p, errs } = await open(opts);
  const shot = (n) => picture(p, n);
  await p.goto('/');
  await p.waitForTimeout(400);
  expect
    .soft(
      await p.evaluate(
        () =>
          document.querySelector('#firstBtn').className === 'go' &&
          document.querySelector('#firstBtn b').textContent === 'Learn to play' &&
          document.querySelector('#learn').hidden,
      ),
      'the menu points a newcomer at the first war',
    )
    .toBeTruthy();
  expect.soft(await inSight(p), 'every menu button is on screen').toBeTruthy();
  await shot('menu');
  await p.click('#firstBtn');
  const { down, move, up } = await hand(p, touch);
  const mark = async () => onScreen(p, ...(await p.evaluate(() => __game.view.marks[0].at)));
  const step = () =>
    p.evaluate(() =>
      document.querySelector('#lesson').hidden ? '' : document.querySelector('#route').dataset.step,
    );
  const until = (f, a, ms = 8000) =>
    p.waitForFunction(f, a, { timeout: ms, polling: 50 }).then(
      () => true,
      () => false,
    );
  const told = (re) =>
    until((r) => new RegExp(r).test(document.querySelector('#lessonText').textContent), re.source, 2000);
  const short = async (id) => expect.soft(await threeLines(p), id + ' says it in three lines').toBeTruthy();
  const reach = async (id, ms) => {
    expect
      .soft(
        await until(
          (id) =>
            document.querySelector('#route').dataset.step === id && !document.querySelector('#lesson').hidden,
          id,
          ms,
        ),
        'reaches ' + id,
      )
      .toBeTruthy();
    await p.waitForTimeout(900);
    await shot(id);
    await short(id);
  };
  const clear = async (n, c) =>
    expect
      .soft(
        await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'map', c),
        n + ' is not hidden behind a control',
      )
      .toBeTruthy();
  // the basics, with a slip on the way
  await reach('gather');
  let c = await mark();
  const seen = (q) =>
    p.evaluate((q) => {
      const e = document.querySelector(q);
      const r = e.getBoundingClientRect();
      return !!r.width && getComputedStyle(e).visibility === 'visible';
    }, q);
  const gone = async (...q) => !(await Promise.all(q.map(seen))).some(Boolean);
  const next = async (id, m) => {
    await reach(id + 'Well', m);
    expect.soft(await p.textContent('#lessonSkip'), 'and waits to be read').toBe('Next');
    await p.waitForTimeout(12000);
    expect.soft(await step(), 'however long that takes').toBe(id + 'Well');
    await p.click('#lessonSkip');
  };
  expect
    .soft(
      (await gone('#t-barracks', '#t-castle', '#t-wall', '#allBtn', '.date', '#powers')) &&
        (await seen('#moreBtn')),
      'the screen begins almost empty',
    )
    .toBeTruthy();
  await until(() => !document.querySelector('#finger').hidden);
  expect
    .soft(
      await p.evaluate(([x, y]) => {
        const r = document.querySelector('#finger').getBoundingClientRect();
        return Math.abs(r.x + 18 - x) < 3 && Math.abs(r.y + 8 - y) < 14;
      }, c),
      'a finger shows where to hold',
    )
    .toBeTruthy();
  await shot('finger');
  await clear('the base', c);
  await down(c[0], c[1] - 105);
  await up();
  expect.soft(await told(/^Nearly/), 'a tap is answered').toBeTruthy();
  await down(...c);
  await p.waitForTimeout(900);
  await up();
  await reach('send');
  c = await mark();
  await clear('the barracks', c);
  await down(...c);
  await up();
  await reach('hold');
  expect.soft(await p.evaluate(() => !__game.s.players[1].ai), 'the rival sleeps meanwhile').toBeTruthy();
  await p.click('#moreBtn');
  await p.click('#menuBtn');
  await p.waitForTimeout(300);
  expect
    .soft(
      (await p.textContent('#firstBtn b')) === 'Resume first war' &&
        (await p.evaluate(() => document.querySelector('#firstBtn').className === 'go')),
      'left halfway, the menu leads back',
    )
    .toBeTruthy();
  await p.reload();
  await p.waitForTimeout(400);
  await p.click('#firstBtn');
  await p.waitForTimeout(300);
  expect.soft(await step(), 'and goes on where it was').toBe('hold');
  await next('hold', 30000);
  await reach('build');
  expect
    .soft(
      (await seen('#t-barracks')) && (await gone('#t-castle', '#t-wall', '.date')),
      'now there is a barracks to build, and nothing else',
    )
    .toBeTruthy();
  c = await mark();
  await clear('the building spot', c);
  const t = await p.locator('#t-barracks').boundingBox();
  const t0 = [t.x + t.width / 2, t.y + t.height / 2];
  const L = touch ? 56 : 0;
  await down(...t0);
  await move(t0[0], t0[1] - 40);
  await move(c[0], c[1] + L);
  await p.waitForTimeout(80);
  await up();
  await next('build');
  await reach('look');
  await p.evaluate(() => {
    __game.s.t = 44;
  });
  await p.waitForTimeout(500);
  expect
    .soft(
      await p.evaluate(() => __game.s.day === 0 && document.querySelector('#dawn').hidden),
      'the first morning waits',
    )
    .toBeTruthy();
  const v = p.viewportSize();
  await down(v.width / 2, v.height * 0.4);
  for (let i = 1; i < 14; i++) await move(v.width / 2 - i * 8, v.height * 0.4 + i * 3);
  await up();
  await next('look', 30000);
  expect.soft(await until(() => __game.s.players[1].ai, null, 15000), 'then it is a real war').toBeTruthy();
  await p.waitForTimeout(300);
  await shot('go');
  {
    const said = await p.textContent('#news');
    expect.soft(said, 'without a banner on top of it ' + said).toBeFalsy();
  }
  expect
    .soft(
      await p.evaluate(() => {
        const b = __game.s.structs.find((b) => b.k === 'base' && b.o === 0);
        const c = __game.cam;
        return Math.abs(b.x - c.x) * c.z < innerWidth / 2;
      }),
      'back at your own base',
    )
    .toBeTruthy();
  expect
    .soft(
      await p.evaluate(() => JSON.parse(localStorage.getItem('skirmish.prefs')).learnt === 1),
      'and the basics are remembered',
    )
    .toBeTruthy();
  if (await p.isVisible('#lesson')) {
    const t = await p.evaluate(() => __game.s.t);
    await p.waitForTimeout(2000);
    expect
      .soft(
        await p.evaluate((t) => __game.s.t - t < 0.1, t),
        'the war stands still while a prompt asks for something',
      )
      .toBeTruthy();
  }
  await p.evaluate(() => {
    __game.s.coach.now = null;
    for (const c of Coach.CUES) __game.s.coach.told[c.id] = 1e6;
  });
  expect
    .soft(await until(() => !document.querySelector('#dawn').hidden, null, 40000), 'the first morning comes')
    .toBeTruthy();
  await shot('dawn');
  await p.click('#cards button >> nth=1');
  // the prompts that follow, each when there is a reason for it
  const quiet = () =>
    p.evaluate(() => {
      const s = __game.s;
      const q = s.coach;
      q.now = null;
      q.rest = 0;
      for (const c of Coach.CUES) q.told[c.id] = s.t + 1e6;
    });
  const wake = (id) =>
    p.evaluate((id) => {
      delete __game.s.coach.told[id];
    }, id);
  await quiet();
  await wake('castle');
  await reach('castle');
  expect.soft(await p.isHidden('#hint'), 'no other tip talks over the coach').toBeTruthy();
  if ((await p.textContent('#lessonSkip')) === 'Show me') {
    await p.click('#lessonSkip');
    await p.waitForTimeout(1500);
  }
  await p.click('#lessonSkip');
  await p.waitForTimeout(200);
  expect.soft(await step(), 'a prompt can be waved away').not.toBe('castle');
  await quiet();
  await wake('raid');
  await p.evaluate(() => {
    const s = __game.s;
    const to = s.structs.find((b) => b.k === 'base' && b.o === 0);
    Sim.order(
      s,
      1,
      s.troops
        .filter((t) => t.o === 1)
        .slice(0, 6)
        .map((t) => t.id),
      to.x,
      to.y,
    );
  });
  await reach('raid');
  expect
    .soft(
      await p.evaluate(() => {
        const c = __game.cam;
        const foot = document.querySelector('#lesson').getBoundingClientRect().top;
        return __game.view.marks[0].line.every(([x, y]) => {
          const X = (x - c.x) * c.z + innerWidth / 2;
          const Y = (y - c.y) * c.z + innerHeight / 2;
          return X > 0 && X < innerWidth && Y > 0 && Y < foot;
        });
      }),
      'with the line in view',
    )
    .toBeTruthy();
  await quiet();
  await wake('crate');
  await p.evaluate(() => {
    __game.s.nextDrop = __game.s.t;
    __game.s.coach.now = null;
  });
  await reach('crate');
  if ((await p.textContent('#lessonSkip')) === 'Show me') {
    await p.click('#lessonSkip');
    await p.waitForTimeout(1500);
    const at = await mark();
    expect
      .soft(at[0] > 0 && at[0] < v.width && at[1] > 0 && at[1] < v.height, 'Show me brings it into view')
      .toBeTruthy();
    await clear('the crate', at);
  }
  await quiet();
  await wake('siege');
  await p.evaluate(() => {
    const s = __game.s;
    s.drops = [];
    s.final = s.t;
    s.siegeAt = s.t + 22;
  });
  await reach('siege');
  expect
    .soft(await p.textContent('#lessonText'), 'and what a siege crate is for')
    .toMatch(/troops, and the power to break walls/);
  if ((await p.textContent('#lessonSkip')) === 'Show me') {
    await p.click('#lessonSkip');
    await p.waitForTimeout(1500);
  }
  await p.evaluate(() => {
    const d = __game.s.drops.find((d) => d.k === 'siege');
    Sim.apply(__game.s, 0, ['go', d.x, d.y, '*']);
  });
  expect.soft(await told(/^Hold the ring/), 'then to hold its ring').toBeTruthy();
  await shot('siege2');
  await short('siege');
  await wake('attack');
  await p.evaluate(() => {
    const s = __game.s;
    const b = s.structs.find((b) => b.k === 'base' && b.o === 0);
    s.troops = s.troops.filter((t, i) => t.o === 0 || i % 4 === 0);
    s.players[0].siege = s.t + 45;
    s.drops = [];
    Sim.apply(s, 0, ['go', b.x, b.y, '*']);
    for (let i = 0; i < 25; i++) Sim.addTroop(s, 0, b.x + 50, b.y);
    s.coach.rest = 0;
  });
  await reach('attack', 12000);
  expect.soft(await p.textContent('#lessonText'), 'and to use its power').toMatch(/^Siege power!/);
  await quiet();
  await p.evaluate(() => {
    __game.s.players[0].siege = 0;
  });
  await p.click('#moreBtn');
  await p.click('#menuBtn');
  await p.waitForTimeout(200);
  expect
    .soft(
      await p.evaluate(
        () => !!localStorage.getItem('skirmish.first') && !localStorage.getItem('skirmish.v1'),
      ),
      'an ordinary saved war has a place of its own',
    )
    .toBeTruthy();
  await p.click('#firstBtn');
  await p.waitForTimeout(300);
  // losing, then winning
  const end = async (won) => {
    await quiet();
    await p.evaluate((won) => {
      const s = __game.s;
      const b = s.structs.find((b) => b.k === 'base' && b.o === (won ? 1 : 0));
      s.troops = s.troops.filter((t) => t.o === (won ? 0 : 1));
      b.capBy = won ? 0 : 1;
      b.cap = 0.999;
      const t = s.troops[0];
      t.x = t.px = t.tx = b.x + 45;
      t.y = t.py = t.ty = b.y;
      t.moving = false;
    }, won);
    return until(() => !document.querySelector('#end').hidden, null, 9000);
  };
  expect.soft(await end(false), 'it can be lost').toBeTruthy();
  await p.waitForTimeout(300);
  await shot('lost');
  await p.click('#again');
  await p.waitForTimeout(400);
  expect
    .soft(
      await p.evaluate(() => !!__game.s.coach && !Coach.learning(__game.s) && __game.s.day === 0),
      'and tried again without the basics',
    )
    .toBeTruthy();
  expect.soft(await end(true), 'it can be won').toBeTruthy();
  await p.waitForTimeout(300);
  await shot('won');
  await p.click('#again');
  await p.waitForTimeout(400);
  expect
    .soft(
      await p.evaluate(
        () =>
          !__game.s.coach &&
          __game.s.players.length === 3 &&
          JSON.parse(localStorage.getItem('skirmish.prefs')).level === 'easy' &&
          document.querySelector('#lesson').hidden &&
          !localStorage.getItem('skirmish.first'),
      ),
      'and leads to an easy war against two',
    )
    .toBeTruthy();
  await p.waitForFunction(() => !__game.opening);
  await p.click('#moreBtn');
  await p.click('#menuBtn');
  await p.waitForTimeout(300);
  expect
    .soft(
      await p.evaluate(() => {
        const l = document.querySelector('#learn');
        const f = document.querySelector('#firstBtn');
        return (
          l.className === 'pill' &&
          l.textContent === 'Practice tactics' &&
          !f.hidden &&
          f.parentNode.id === 'links'
        );
      }),
      'the menu now offers tactics, and the first war as a link',
    )
    .toBeTruthy();
  expect.soft(await inSight(p), 'and every button still fits').toBeTruthy();
  await shot('menu2');
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.waitForTimeout(400);
  await p.click('#firstBtn');
  await p.waitForTimeout(300);
  await p.click('#lessonSkip');
  await p.waitForTimeout(300);
  for (let i = 0; i < 3 && (await p.isVisible('#lesson')); i++) {
    await p.click('#lessonSkip');
    await p.waitForTimeout(900);
  }
  expect
    .soft(await p.textContent('#news'), 'whoever skips the basics is told how to win')
    .toMatch(/base to win/);
  expect
    .soft(
      await p.evaluate(() => !Coach.learning(__game.s) && __game.s.players[1].ai),
      'whoever knows the basics skips them all at once',
    )
    .toBeTruthy();
  expect.soft(errs, 'no script errors').toEqual([]);
}

test('the first war, with a mouse', ({ open, picture }) => firstWar({ open, picture }, DESK));
test('the first war, on a phone', ({ open, picture }) => firstWar({ open, picture }, PHONE, true));
