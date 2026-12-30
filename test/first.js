// The first war, with its coach. In Node: somebody who does what the coach says should usually win, and somebody who does nothing should not.
// Then in a real browser, with mouse and touch: the basics, the prompts after them, leaving and coming back.
// node test/first.js [screenshot dir] [part]     part: only one of botsdesk, botsphone, desk, phone. All of them take about a minute
import * as Sim from '../src/sim.ts';
import * as AI from '../src/ai.ts';
import * as Coach from '../src/coach.ts';
import { DESK, PHONE, ok, browse, open, hand, onScreen, threeLines, inSight } from './page.js';

const out = process.argv[2] || '.';
const only = process.argv[3];
const part = (n) => !only || only === n;

// Told to go for their base: does it fall within a minute if everybody is sent there, once?
function falls(s) {
  s = JSON.parse(JSON.stringify(s));
  const b = s.structs.find((b) => b.k === 'base' && b.o === 1);
  const end = s.t + 60;
  Sim.apply(s, 0, ['go', b.x, b.y, '*']);
  while (s.over === null && s.t < end) {
    s.ev.length = 0;
    Sim.step(s, 1 / 30);
    AI.step(s, 1 / 30, 'easy');
    Coach.step(s);
    if (s.players[0].offer) Sim.choose(s, 0, 0);
  }
  return s.over === 0;
}
function war(portrait, seed, act) {
  // act: do what the prompts say. Otherwise only the basics are skipped
  let s = Coach.build({ portrait, seed });
  let last = 0;
  let was = null;
  const said = new Set();
  const long = [];
  const tries = [];
  if (!act) Coach.skip(s);
  while (s.over === null && s.day < 14) {
    s.ev.length = 0;
    Sim.step(s, 1 / 30);
    AI.step(s, 1 / 30, 'easy');
    Coach.step(s);
    if (s.players[0].offer) Sim.choose(s, 0, seed % 2);
    if (s.n % 900 === 0) s = JSON.parse(JSON.stringify(s)); // a saved war goes on alike
    if (!act || s.n % 6) continue;
    const e = {
      s,
      sel: s.n > 60 ? 1 : 0,
      busy: false,
      looked: true,
      touch: portrait,
      wait: was === 'look' ? 11 : 0,
      foe: 'Yellow',
    };
    const c = Coach.next(s, e);
    if (c?.id === 'attack' && was !== 'attack') tries.push(falls(s));
    was = c?.id;
    if (!c) continue;
    if (c.next) {
      if (c.say(e).length > 135) long.push(c.say(e));
      Coach.skip(s);
      continue;
    }
    const m = c.mark?.(e)[0];
    said.add(c.id);
    for (const sel of [0, 1]) {
      const text = c.say({ ...e, sel });
      if (text.length > 135) long.push(text);
    }
    if (s.n - last < 45) continue;
    last = s.n; // a second and a half between orders
    if (c.tray === 'wall') {
      const [[a, b], [x, y]] = m.line;
      const at = (k) => [a + ((x - a) * k) / 3, b + ((y - b) * k) / 3];
      for (let i = 0; i < 3; i++) {
        Sim.placeWall(s, 0, { x1: at(i)[0], y1: at(i)[1], x2: at(i + 1)[0], y2: at(i + 1)[1] });
      }
    } else if (c.tray === 'strike') {
      const b = s.structs.find((b) => b.k === 'base' && b.o === 1);
      Sim.place(s, 0, 'strike', b.x, b.y);
    } else if (c.tray) Sim.place(s, 0, c.tray, ...m.at);
    else if (m?.at) Sim.apply(s, 0, ['go', ...m.at, '*']);
  }
  return { won: s.over === 0, lost: s.over === 1, min: s.t / 60, said, long, tries };
}
function bots() {
  const N = 20;
  for (const portrait of [false, true]) {
    if (part(portrait ? 'botsphone' : 'botsdesk')) {
      const tag = portrait ? 'phone' : 'desk';
      const R = Array.from({ length: N }, (_, i) => war(portrait, 77 * i + 5, true));
      const won = R.filter((r) => r.won).length;
      const min = R.reduce((n, r) => n + r.min, 0) / N;
      const I = Array.from({ length: 6 }, (_, i) => war(portrait, 31 * i + 7, false));
      ok(
        tag,
        `doing what the coach says usually wins: ${won} of ${N}, ${min.toFixed(1)} minutes`,
        won >= N * 0.6 && min < 7,
      );
      ok(tag, `doing nothing never does: ${I.filter((r) => r.lost).length} of 6 lost`, !I.some((r) => r.won));
      const tries = R.flatMap((r) => r.tries);
      const fell = tries.filter(Boolean).length;
      ok(
        tag,
        `their base falls when the coach says it will: ${fell} of ${tries.length}`,
        tries.length >= N / 2 && fell >= tries.length * 0.75,
      );
      ok(tag, 'every prompt is short ' + (R.flatMap((r) => r.long)[0] || ''), !R.some((r) => r.long.length));
      const all = [...Coach.BASICS, ...Coach.CUES].map((c) => c.id);
      const miss = all.filter((id) => id !== 'gather' && !R.some((r) => r.said.has(id)));
      ok(tag, 'every prompt comes up in some war ' + miss, !miss.length);
    }
  }
}

async function play(b, tag, opts, touch) {
  const { ctx, p, errs, T } = await open(b, tag, opts);
  const shot = (n) => p.screenshot({ path: `${out}/F-${tag}-${n}.png` });
  try {
    await p.goto('/');
    await p.waitForTimeout(400);
    T(
      'the menu points a newcomer at the first war',
      await p.evaluate(
        () =>
          document.querySelector('#firstBtn').className === 'go' &&
          document.querySelector('#firstBtn b').textContent === 'Learn to play' &&
          document.querySelector('#learn').hidden,
      ),
    );
    T('every menu button is on screen', await inSight(p));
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
    const short = async (id) => T(id + ' says it in three lines', await threeLines(p));
    const reach = async (id, ms) => {
      T(
        'reaches ' + id,
        await until(
          (id) =>
            document.querySelector('#route').dataset.step === id && !document.querySelector('#lesson').hidden,
          id,
          ms,
        ),
      );
      await p.waitForTimeout(900);
      await shot(id);
      await short(id);
    };
    const clear = async (n, c) =>
      T(
        n + ' is not hidden behind a control',
        await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'map', c),
      );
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
      T('and waits to be read', (await p.textContent('#lessonSkip')) === 'Next');
      await p.waitForTimeout(12000);
      T('however long that takes', (await step()) === id + 'Well');
      await p.click('#lessonSkip');
    };
    T(
      'the screen begins almost empty',
      (await gone('#t-barracks', '#t-castle', '#t-wall', '#allBtn', '.date', '#powers')) &&
        (await seen('#moreBtn')),
    );
    await until(() => !document.querySelector('#finger').hidden);
    T(
      'a finger shows where to hold',
      await p.evaluate(([x, y]) => {
        const r = document.querySelector('#finger').getBoundingClientRect();
        return Math.abs(r.x + 18 - x) < 3 && Math.abs(r.y + 8 - y) < 14;
      }, c),
    );
    await shot('finger');
    await clear('the base', c);
    await down(c[0], c[1] - 105);
    await up();
    T('a tap is answered', await told(/^Nearly/));
    await down(...c);
    await p.waitForTimeout(900);
    await up();
    await reach('send');
    c = await mark();
    await clear('the barracks', c);
    await down(...c);
    await up();
    await reach('hold');
    T('the rival sleeps meanwhile', await p.evaluate(() => !__game.s.players[1].ai));
    await p.click('#moreBtn');
    await p.click('#menuBtn');
    await p.waitForTimeout(300);
    T(
      'left halfway, the menu leads back',
      (await p.textContent('#firstBtn b')) === 'Resume first war' &&
        (await p.evaluate(() => document.querySelector('#firstBtn').className === 'go')),
    );
    await p.reload();
    await p.waitForTimeout(400);
    await p.click('#firstBtn');
    await p.waitForTimeout(300);
    T('and goes on where it was', (await step()) === 'hold');
    await next('hold', 30000);
    await reach('build');
    T(
      'now there is a barracks to build, and nothing else',
      (await seen('#t-barracks')) && (await gone('#t-castle', '#t-wall', '.date')),
    );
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
    T(
      'the first morning waits',
      await p.evaluate(() => __game.s.day === 0 && document.querySelector('#dawn').hidden),
    );
    const v = p.viewportSize();
    await down(v.width / 2, v.height * 0.4);
    for (let i = 1; i < 14; i++) await move(v.width / 2 - i * 8, v.height * 0.4 + i * 3);
    await up();
    await next('look', 30000);
    T('then it is a real war', await until(() => __game.s.players[1].ai, null, 15000));
    await p.waitForTimeout(300);
    await shot('go');
    {
      const said = await p.textContent('#news');
      T('without a banner on top of it ' + said, !said);
    }
    T(
      'back at your own base',
      await p.evaluate(() => {
        const b = __game.s.structs.find((b) => b.k === 'base' && b.o === 0);
        const c = __game.cam;
        return Math.abs(b.x - c.x) * c.z < innerWidth / 2;
      }),
    );
    T(
      'and the basics are remembered',
      await p.evaluate(() => JSON.parse(localStorage.getItem('skirmish.prefs')).learnt === 1),
    );
    if (await p.isVisible('#lesson')) {
      const t = await p.evaluate(() => __game.s.t);
      await p.waitForTimeout(2000);
      T(
        'the war stands still while a prompt asks for something',
        await p.evaluate((t) => __game.s.t - t < 0.1, t),
      );
    }
    await p.evaluate(() => {
      __game.s.coach.now = null;
      for (const c of Coach.CUES) __game.s.coach.told[c.id] = 1e6;
    });
    T('the first morning comes', await until(() => !document.querySelector('#dawn').hidden, null, 40000));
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
    T('no other tip talks over the coach', await p.isHidden('#hint'));
    if ((await p.textContent('#lessonSkip')) === 'Show me') {
      await p.click('#lessonSkip');
      await p.waitForTimeout(1500);
    }
    await p.click('#lessonSkip');
    await p.waitForTimeout(200);
    T('a prompt can be waved away', (await step()) !== 'castle');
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
    T(
      'with the line in view',
      await p.evaluate(() => {
        const c = __game.cam;
        const foot = document.querySelector('#lesson').getBoundingClientRect().top;
        return __game.view.marks[0].line.every(([x, y]) => {
          const X = (x - c.x) * c.z + innerWidth / 2;
          const Y = (y - c.y) * c.z + innerHeight / 2;
          return X > 0 && X < innerWidth && Y > 0 && Y < foot;
        });
      }),
    );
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
      T('Show me brings it into view', at[0] > 0 && at[0] < v.width && at[1] > 0 && at[1] < v.height);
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
    T(
      'and what a siege crate is for',
      /troops, and the power to break walls/.test(await p.textContent('#lessonText')),
    );
    if ((await p.textContent('#lessonSkip')) === 'Show me') {
      await p.click('#lessonSkip');
      await p.waitForTimeout(1500);
    }
    await p.evaluate(() => {
      const d = __game.s.drops.find((d) => d.k === 'siege');
      Sim.apply(__game.s, 0, ['go', d.x, d.y, '*']);
    });
    T('then to hold its ring', await told(/^Hold the ring/));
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
    T('and to use its power', /^Siege power!/.test(await p.textContent('#lessonText')));
    await quiet();
    await p.evaluate(() => {
      __game.s.players[0].siege = 0;
    });
    await p.click('#moreBtn');
    await p.click('#menuBtn');
    await p.waitForTimeout(200);
    T(
      'an ordinary saved war has a place of its own',
      await p.evaluate(
        () => !!localStorage.getItem('skirmish.first') && !localStorage.getItem('skirmish.v1'),
      ),
    );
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
    T('it can be lost', await end(false));
    await p.waitForTimeout(300);
    await shot('lost');
    await p.click('#again');
    await p.waitForTimeout(400);
    T(
      'and tried again without the basics',
      await p.evaluate(() => !!__game.s.coach && !Coach.learning(__game.s) && __game.s.day === 0),
    );
    T('it can be won', await end(true));
    await p.waitForTimeout(300);
    await shot('won');
    await p.click('#again');
    await p.waitForTimeout(400);
    T(
      'and leads to an easy war against two',
      await p.evaluate(
        () =>
          !__game.s.coach &&
          __game.s.players.length === 3 &&
          JSON.parse(localStorage.getItem('skirmish.prefs')).level === 'easy' &&
          document.querySelector('#lesson').hidden &&
          !localStorage.getItem('skirmish.first'),
      ),
    );
    await p.waitForFunction(() => !__game.opening);
    await p.click('#moreBtn');
    await p.click('#menuBtn');
    await p.waitForTimeout(300);
    T(
      'the menu now offers tactics, and the first war as a link',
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
    );
    T('and every button still fits', await inSight(p));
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
    T('whoever skips the basics is told how to win', /base to win/.test(await p.textContent('#news')));
    T(
      'whoever knows the basics skips them all at once',
      await p.evaluate(() => !Coach.learning(__game.s) && __game.s.players[1].ai),
    );
  } catch (e) {
    T(e.message.slice(0, 400), false);
  }
  T('no script errors ' + errs, !errs.length);
  await ctx.close();
}
bots();
if (!/^bots/.test(only)) {
  browse((b) => [part('desk') && play(b, 'desk', DESK), part('phone') && play(b, 'phone', PHONE, true)]);
}
