// Several real pages in one room. node test/net.js [screenshot dir] [case]
// The room is the real one, run in this process behind bad phone networks (room.js). With RELAY=http://... the pages use a running copy of the relay instead, and the cases in FAULTS cannot run.
import { chromium } from 'playwright';
import rooms from './room.js';
import cp from 'node:child_process';
import serve, { builtGame } from './serve.js';

const out = process.argv[2] || '.';
const only = process.argv[3];
const relay = process.env.RELAY;
const FAULTS = ['faults', 'restart', 'drift'];
const FPS = 15;
// Pages that draw only so many frames a second, since drawing is most of the work here and nobody is watching. The war itself keeps time by the clock, so it goes at its usual pace.
function slowly(fps) {
  const f = requestAnimationFrame.bind(self);
  let last = 0;
  self.requestAnimationFrame = (cb) => {
    const go = (t) => (t !== last && t - last < 1000 / fps - 4 ? f(go) : cb((last = t)));
    return f(go);
  };
}
const cases = {
  async codes(h) {
    // wrong code, full flow by hand, screens
    const a = await h.page('Ana', { width: 1280, height: 800 });
    const b = await h.page('Ben', { width: 390, height: 664 });
    const c = await h.page('Cy');
    await b.click('#friendsBtn');
    await b.fill('#frCode', 'zzzz');
    await b.waitForFunction(() => Net.status === 'ready');
    await b.screenshot({ path: `${out}/N-door.png` });
    await b.click('#frGo');
    await b.waitForFunction(() => /No room/.test(document.querySelector('#frSay').textContent), null, {
      timeout: 9000,
    });
    h.ok('unknown code is explained', true);
    const code = await h.host(a);
    h.ok('code is four letters: ' + code, /^[A-Z]{4}$/.test(code));
    await h.join(b, code.toLowerCase());
    await h.join(c, code);
    await a.waitForFunction(() => Net.view.seats.length === 3);
    const cols = await a.evaluate(() => Net.view.seats.map((x) => x[1]));
    h.ok('everyone gets a different colour', new Set(cols).size === 3);
    h.ok('guest cannot start', await b.isHidden('#frStart'));
    await a.waitForTimeout(400);
    await a.screenshot({ path: `${out}/N-host.png` });
    await b.screenshot({ path: `${out}/N-guest.png` });
    await a.check('#frBot-1');
    await a.click('#frStart');
    await h.started([a, b, c]);
    h.ok('seats differ', new Set(await h.each([a, b, c], () => __game.me)).size === 3);
    const d = await h.page('Dee');
    await d.click('#friendsBtn');
    await d.waitForFunction(() => Net.status === 'ready');
    await d.fill('#frCode', code);
    await d.click('#frGo');
    await d.waitForFunction(
      () => /already started/.test(document.querySelector('#frSay').textContent),
      null,
      { timeout: 9000 },
    );
    h.ok('late arrival is told', true);
    await d.close();
    // real input on the phone-size guest moves its troops everywhere
    await b.waitForFunction(() => !__game.opening);
    const me = await b.evaluate(() => __game.me);
    const pos = await b.evaluate(() => {
      const s = __game.s;
      const q = s.structs.find((x) => x.k === 'base' && x.o === __game.me);
      const k = __game.cam;
      return [(q.x - k.x) * k.z + innerWidth / 2, (q.y - k.y) * k.z + innerHeight / 2];
    });
    await b.mouse.move(...pos);
    await b.mouse.down();
    await b.waitForTimeout(900);
    await b.mouse.up();
    await b.mouse.click(pos[0] + 40, pos[1] - 110);
    await a.waitForFunction((me) => __game.s.troops.filter((t) => t.o === me && t.moving).length > 5, me, {
      timeout: 5000,
    });
    h.ok('a guest order reaches the host screen', true);
    await b.waitForTimeout(700);
    await b.screenshot({ path: `${out}/N-play.png` });
    await h.insync([a, b, c], 14);
  },
  async door(h) {
    // getting into a room when things go wrong
    const a = await h.page('Ana');
    const b = await h.page('Ben', { width: 390, height: 664 });
    const c = await h.page('Cy');
    const says = (p, re) =>
      p.waitForFunction((re) => new RegExp(re).test(document.querySelector('#frSay').textContent), re, {
        timeout: 12000,
      });
    const sees = (p, n) => p.waitForFunction((n) => Net.view?.seats.length === n, n, { timeout: 12000 });
    const code = await h.host(a);
    await a.evaluate(() => __cut(true));
    await b.click('#friendsBtn');
    await b.waitForFunction(() => Net.status === 'ready');
    await b.fill('#frCode', code);
    await b.click('#frGo');
    await says(b, 'wait here');
    h.ok('a guest can wait for a host who is away', await b.isEnabled('#frGo'));
    await b.screenshot({ path: `${out}/N-wait-door.png` });
    await a.evaluate(() => __cut(false));
    await b.waitForSelector('#frRoom:not([hidden])', { timeout: 9000 });
    await sees(a, 2);
    h.ok('and is let in when they are back', true);
    await a.evaluate(() => __cut(true));
    await says(b, 'to come back');
    await a.evaluate(() => __cut(false));
    await says(b, 'to start');
    h.ok('inside, a line says that the host is away', true);
    await c.click('#friendsBtn');
    await c.fill('#frCode', 'zzzz');
    await c.click('#frGo:not([disabled])');
    await c.waitForTimeout(400);
    await c.click('#frBack');
    await c.click('#frHost:not([disabled])');
    await c.waitForSelector('#frRoom:not([hidden])');
    await c.waitForTimeout(6000);
    h.ok(
      'changing your mind on the way in does no harm',
      await c.evaluate(() => Net.phase === 'lobby' && Net.host),
    );
    await c.click('#frBack');
    await h.join(c, code);
    await sees(a, 3);
    await c.evaluate(() => __cut(true));
    await sees(a, 2);
    await a.click('#frStart');
    await h.started([a, b]);
    await c.evaluate(() => __cut(false));
    await says(c, 'already started');
    h.ok('whoever was out of touch when the war began is told so', await c.isVisible('#frDoor'));
    const d = await h.page('Dee');
    await d.route('**/relay', (r) => r.abort());
    await d.reload();
    await d.click('#friendsBtn');
    await says(d, 'did not answer');
    await d.unroute('**/relay');
    await d.route('**/relay', (r) => r.fulfill({ json: { relay: 1 } }));
    await d.waitForFunction(() => Net.status === 'ready', null, { timeout: 12000 });
    h.ok('without a network it tries again by itself', await d.isEnabled('#frHost'));
  },
  async hostBack(h) {
    // the host's page is reloaded, or closed by the phone, before the war
    const a = await h.page('Ana', { width: 390, height: 664 });
    const b = await h.page('Ben');
    const c = await h.page('Cy');
    const code = await h.host(a);
    const sees = (p, n) => p.waitForFunction((n) => Net.view?.seats.length === n, n, { timeout: 12000 });
    const what = (p) =>
      p.evaluate(() => JSON.stringify([Net.view.mode, Net.view.bots, Net.view.level, Net.view.seats]));
    await h.join(b, code);
    await sees(a, 2);
    await a.check('#frMode-sides');
    await a.check('#frBot-2');
    await a.check('#frLevel-hard');
    await a.click('#frSide1 button');
    await b.waitForFunction(() => Net.view.level === 'hard' && Net.view.seats[0][3] === 1);
    const was = await what(b);
    const id = await a.evaluate(() => Net.me);
    await h.leave(a);
    h.ok(
      'the menu leads with the way back: ' + (await a.textContent('#rejoin')),
      (await a.textContent('#rejoin')).includes(`Back to room ${code}`) &&
        (await a.evaluate(() => document.querySelector('#rejoin').className === 'go')),
    );
    await a.waitForTimeout(400);
    await a.screenshot({ path: `${out}/N-host-menu.png` });
    await c.click('#friendsBtn');
    await c.fill('#frCode', code);
    await c.click('#frGo:not([disabled])');
    await b.waitForFunction(() => /to come back/.test(document.querySelector('#frSay').textContent));
    await h.enter(a);
    await a.waitForSelector('#frRoom:not([hidden])');
    await sees(a, 3);
    await sees(b, 3);
    await c.waitForSelector('#frRoom:not([hidden])', { timeout: 9000 });
    h.ok(
      'the room, its settings and its people are as they were',
      (await a.textContent('#frShown')) === code &&
        (await a.evaluate(() => Net.host && Net.me)) === id &&
        JSON.stringify(JSON.parse(await what(b)).with(3, JSON.parse(await what(b))[3].slice(0, 2))) === was,
    );
    h.ok('and someone who came meanwhile is let in', true);
    await a.waitForTimeout(300);
    await a.screenshot({ path: `${out}/N-host-back.png` });
    if (h.rooms) {
      // the page goes after the server began the war, and before it heard of that
      const { room } = h.rooms.rooms.get(code.toLowerCase());
      await a.evaluate(() => {
        Net.start();
      });
      while (!room.war) await new Promise((r) => setTimeout(r, 1));
      a.net.die();
      await h.leave(a);
      await h.started([b, c]);
      h.ok(
        'the way back leads into the war if it has begun',
        (await a.textContent('#rejoin')).includes(code),
      );
      await h.enter(a);
      await h.back([a, b, c], 0);
      await h.insync([a, b, c], 6);
      await a.click('#moreBtn');
      await a.click('#menuBtn');
      h.ok('from then on the menu offers the war', /Rejoin room/.test(await a.textContent('#rejoin')));
    }
    const d = await h.page('Dee');
    const code2 = await h.host(d);
    await d.click('#frBack');
    await d.click('#frBack');
    h.ok('a host who left on purpose is not asked back', await d.isHidden('#rejoin'));
    await h.host(d);
    const lost = await d.textContent('#frShown');
    await h.leave(d);
    await d.evaluate(() => {
      const o = JSON.parse(localStorage['skirmish.host']);
      o.key = 'k'.repeat(20);
      localStorage['skirmish.host'] = JSON.stringify(o);
    });
    const e = await d.context().newPage();
    if (h.rooms) await h.rooms.link(e);
    await e.goto(d.url());
    await h.enter(e);
    await e.waitForSelector('#frRoom:not([hidden])');
    await d.evaluate(() => {
      const o = JSON.parse(localStorage['skirmish.host']);
      o.key = 'q'.repeat(20);
      localStorage['skirmish.host'] = JSON.stringify(o);
    });
    await h.enter(d);
    await d.waitForFunction(
      () => /Somebody else has that room/.test(document.querySelector('#frSay').textContent),
      null,
      { timeout: 9000 },
    );
    h.ok(
      'nobody takes a room that has another host by now',
      (await d.evaluate(() => Net.phase === 'idle')) &&
        (await e.evaluate(() => Net.phase === 'lobby')) &&
        lost !== code2,
    );
  },
  async morning(h) {
    const a = await h.page('Ana');
    const b = await h.page('Ben');
    await h.quick([a, b], 1);
    await a.waitForSelector('#dawn:not([hidden])', { timeout: 75000 });
    await b.waitForSelector('#dawn:not([hidden])');
    await a.click('#cards button >> nth=0');
    await a.waitForFunction(() => /others/.test(document.querySelector('#netNote').textContent));
    await a.screenshot({ path: `${out}/N-wait.png` });
    const t = await a.evaluate(() => __game.s.t);
    await a.waitForTimeout(1200);
    h.ok('the world waits for the slower player', (await a.evaluate(() => __game.s.t)) === t);
    await a.waitForFunction((t) => __game.s.t > t, t, { timeout: 17000 });
    await b.waitForSelector('#dawn', { state: 'hidden', timeout: 3000 });
    h.ok('and moves on when time runs out', true);
    await h.insync([a, b], 10);
  },
  async hostLeaves(h) {
    const p = await Promise.all(['Ana', 'Ben', 'Cy'].map((n) => h.page(n)));
    await h.quick(p, 1);
    await h.bots(p);
    await p[0].waitForTimeout(4000);
    const r = [p[1], p[2]];
    await h.watch(r);
    await p[0].close();
    await r[0].waitForFunction(() => __game.s.players[0].ai, null, { timeout: 15000 });
    await h.smooth(r, 'the war goes on without the host');
    h.ok(
      'a line says so',
      (await r[0].evaluate(() => __said)).some((x) => /computer plays for Ana/.test(x)),
    );
    await h.insync(r, 8);
    await r[0].click('#moreBtn');
    await r[0].click('#menuBtn');
    await r[1].waitForFunction(() => __game.s.players[1].ai, null, { timeout: 3000 });
    h.ok('whoever leaves on purpose is replaced at once', true);
    await h.smooth([r[1]], 'and with only one person left it goes on');
  },
  async faults(h) {
    // one phone after another has a bad moment, the host's too. Nobody else may notice
    const p = await Promise.all(['Ana', 'Ben', 'Cy'].map((n) => h.page(n)));
    await h.quick(p, 1);
    await h.bots(p);
    await h.watch(p);
    for (const [i, what, f] of [
      [1, 'a guest whose network hangs for six seconds', (n) => n.freeze(6)],
      [1, 'a guest whose connection dies unnoticed', (n) => n.die()],
      [0, 'the host whose connection dies unnoticed', (n) => n.die()],
    ]) {
      const rest = p.filter((q) => q !== p[i]);
      await h.watch(p);
      f(p[i].net);
      await p[i].waitForFunction(() => Net.away > 0, null, { timeout: 9000 });
      await p[i].waitForFunction(() => !Net.away, null, { timeout: 12000 });
      await p[i].waitForTimeout(500);
      await h.smooth(rest, what + ' stops nobody else');
      h.ok(
        `and is back within ${((await p[i].evaluate(() => __stop.most)) / 1000).toFixed(1)} s, still in command`,
        !(await h.each(p, (i) => __game.s.players[i].ai, i)).includes(true),
      );
    }
    await h.insync(p, 8);
  },
  async restart(h) {
    // the server forgets the war, as when a new version of the game goes live
    const p = await Promise.all(['Ana', 'Ben', 'Cy'].map((n) => h.page(n)));
    await h.quick(p, 1);
    await h.bots(p);
    await p[0].waitForTimeout(3000);
    const t = Math.max(...(await h.each(p, () => __game.s.t)));
    await h.watch(p);
    h.rooms.restart();
    await p[0].waitForTimeout(5000);
    const most = Math.max(...(await h.each(p, () => __stop.most)));
    h.ok(
      `a new server goes on with the war after ${(most / 1000).toFixed(1)} s`,
      most < 4000 &&
        (await h.each(p, () => __game.s.t)).every((x) => x > t) &&
        !(await h.each(p, () => __game.s.players.slice(0, 3).some((q) => q.ai))).includes(true),
    );
    await h.insync(p, 8);
  },
  async drift(h) {
    // one copy goes wrong, and later one that is too old to go on from: each gets another player's
    const p = await Promise.all(['Ana', 'Ben', 'Cy'].map((n) => h.page(n)));
    await h.quick(p, 1);
    await h.watch(p);
    h.mayDrift = true;
    await p[2].evaluate(() => {
      __game.s.troops[0].x += 9;
      self.__was = __game.s;
    });
    await p[2].waitForFunction(() => __game.s !== __was && Net.debug.live, null, { timeout: 25000 });
    h.ok('a copy that is out of step is replaced', true);
    await h.insync(p, 6);
    await p[0].evaluate(() => {
      self.__was = __game.s;
      Net.debug.eras = [['another', 0]];
      Net.debug.live = false;
    });
    await p[0].waitForFunction(() => __game.s !== __was && Net.debug.live, null, { timeout: 25000 });
    h.ok('and one from another course of the war', true);
    await h.smooth([p[1]], 'without stopping the others');
    await h.insync(p, 6);
  },
  async blip(h) {
    const p = await Promise.all(['Ana', 'Ben'].map((n) => h.page(n)));
    await h.quick(p, 1);
    await h.bots(p);
    await p[1].waitForTimeout(3000);
    await h.watch(p);
    await p[1].evaluate(() => __cut(true));
    await p[1].waitForTimeout(4500);
    await p[1].evaluate(() => __cut(false));
    await p[1].waitForTimeout(3000);
    h.ok(
      'a five-second dropout is survived',
      (await p[1].isHidden('#end')) && !(await p[0].evaluate(() => __game.s.players[1].ai)),
    );
    await h.smooth([p[0]], 'and the other player never waits');
    await h.insync(p, 12);
  },
  async dropout(h) {
    // out of touch for so long that the computer steps in
    const p = await Promise.all(['Ana', 'Ben'].map((n) => h.page(n)));
    await h.quick(p, 1);
    await h.bots(p);
    await p[1].evaluate(() => __cut(true));
    await p[1].waitForSelector('#away:not([hidden])', { timeout: 20000 });
    await p[1].screenshot({ path: `${out}/N-away.png` });
    h.ok('a long dropout says so', true);
    await p[0].waitForFunction(() => __game.s.players[1].ai, null, { timeout: 25000 });
    h.ok('and the computer steps in', true);
    await p[0].waitForTimeout(2500);
    await p[1].evaluate(() => __cut(false));
    await h.back(p, 1);
    await h.insync(p, 8);
    await p[0].evaluate(() => __cut(true));
    await p[1].waitForFunction(() => __game.s.players[0].ai, null, { timeout: 25000 });
    h.ok('the host may drop out too', true);
    await p[1].waitForTimeout(3000);
    await p[0].evaluate(() => __cut(false));
    await h.back(p, 0);
    await h.insync(p, 8);
  },
  async asleep(h) {
    // a locked phone runs nothing at all, then goes on as if no time had passed
    const nap = (q) =>
      q.evaluate(() => {
        setTimeout(() => {
          const t = performance.now() + 17000;
          while (performance.now() < t);
        }, 0);
      });
    const p = await Promise.all(['Ana', 'Ben', 'Cy'].map((n) => h.page(n)));
    const c = await h.host(p[0]);
    for (const q of p.slice(1)) await h.join(q, c);
    await p[0].waitForFunction(() => Net.view.seats.length === 3);
    await p[0].check('#frBot-1');
    await nap(p[2]);
    await p[0].click('#frStart');
    await h.started(p.slice(0, 2));
    await h.bots(p.slice(0, 2));
    await p[0].waitForFunction(() => __game.s.players[2].ai, null, { timeout: 25000 });
    await h.back(p, 2);
    h.ok('sleeping through the start is no harm', true);
    await h.insync(p, 6);
    await nap(p[0]);
    await p[1].waitForFunction(() => __game.s.players[0].ai, null, { timeout: 25000 });
    await h.back(p, 0);
    h.ok('a host who dozes off comes back', true);
    await h.insync(p, 6);
  },
  async glance(h) {
    // looking at a message, first for a moment and then for long
    const p = await Promise.all(['Ana', 'Ben', 'Cy'].map((n) => h.page(n)));
    const hide = (v) =>
      p[1].evaluate((v) => {
        Object.defineProperty(document, 'hidden', { get: () => v, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      }, v);
    await h.quick(p, 1);
    await h.watch(p);
    await hide(true);
    await p[0].waitForTimeout(5000);
    await hide(false);
    await p[0].waitForTimeout(1000);
    h.ok('a look at a message costs nothing', !(await p[0].evaluate(() => __game.s.players[1].ai)));
    await hide(true);
    await p[0].waitForFunction(() => __game.s.players[1].ai, null, { timeout: 14000 });
    await h.smooth([p[0], p[2]], 'a long one gives the seat to the computer, and nobody waits');
    await hide(false);
    await h.back(p, 1);
    await h.insync(p, 6);
  },
  async reload(h) {
    // the page is closed in the middle of a war, by a guest and then by the host
    const p = await Promise.all(['Ana', 'Ben', 'Cy'].map((n) => h.page(n)));
    await h.quick(p, 1);
    await h.bots(p);
    await p[0].waitForTimeout(6000);
    await h.leave(p[1]);
    await h.enter(p[1]);
    await h.back(p, 1);
    await h.insync(p, 8);
    await h.leave(p[0]);
    await h.enter(p[0]);
    await h.back(p, 0);
    await h.insync(p, 8);
    await p[2].click('#moreBtn');
    await p[2].click('#menuBtn');
    h.ok('the menu offers the way back', await p[2].isVisible('#rejoin'));
    await p[2].screenshot({ path: `${out}/N-rejoin.png` });
    await p[0].waitForFunction(() => __game.s.players[2].ai, null, { timeout: 9000 });
    await h.enter(p[2]);
    await h.back(p, 2);
    await h.insync(p, 6);
  },
  async alone(h) {
    // everyone closed the page, so nobody can hand the war over: the browser's own copy has to do
    const p = await Promise.all(['Ana', 'Ben'].map((n) => h.page(n)));
    await h.quick(p, 1);
    await h.bots(p);
    await p[0].waitForTimeout(6000);
    const t = await p[0].evaluate(() => __game.s.t);
    for (const q of p) await h.leave(q);
    await p[0].waitForTimeout(1000);
    for (const q of p) await h.enter(q);
    await Promise.all(
      p.map((q) =>
        q.waitForFunction(
          () =>
            Net.phase === 'play' &&
            Net.debug.s &&
            !Net.debug.back &&
            __game.s === Net.debug.s &&
            !__game.s.players[__game.me].ai,
          null,
          { timeout: 30000 },
        ),
      ),
    );
    h.ok('both come back to an empty room', true);
    h.ok('about where they left', (await p[0].evaluate(() => __game.s.t)) > t - 7);
    await h.insync(p, 8);
  },
  async eight(h) {
    // a full room, on small screens so one computer can draw them all
    const names = ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'];
    const p = [];
    for (const [i, n] of names.entries()) {
      p.push(await h.page(n, i === 1 ? { width: 390, height: 664 } : { width: 340, height: 300 }));
    }
    const c = await h.host(p[0]);
    await Promise.all(p.slice(1).map((q) => h.join(q, c)));
    await p[0].waitForFunction(() => Net.view.seats.length === 8);
    h.ok(
      'eight different colours',
      new Set(await p[0].evaluate(() => Net.view.seats.map((x) => x[1]))).size === 8,
    );
    await p[1].waitForFunction(() => Net.view.seats.length === 8);
    await p[1].screenshot({ path: `${out}/N-eight-room.png` });
    const z = await h.page('Zed', { width: 340, height: 300 });
    await z.click('#friendsBtn');
    await z.waitForFunction(() => Net.status === 'ready');
    await z.fill('#frCode', c);
    await z.click('#frGo');
    await z.waitForFunction(() => /full/.test(document.querySelector('#frSay').textContent), null, {
      timeout: 9000,
    });
    h.ok('a ninth is told it is full', true);
    await z.close();
    await p[0].evaluate(() => document.querySelector('#frStart').click());
    await h.started(p);
    h.ok('eight seats', new Set(await h.each(p, () => __game.me)).size === 8);
    await h.bots(p, 500);
    const w0 = await h.each(p, () => __wire.sent);
    const t0 = Date.now();
    await h.insync(p, 20, 30000);
    await p[1].screenshot({ path: `${out}/N-eight-play.png` });
    const w = await h.each(p, () => __wire);
    h.ok(
      `largest message ${Math.max(...w.map((x) => x.max))} bytes, ${((w.reduce((a, x, i) => a + x.sent - w0[i], 0) / (Date.now() - t0)) * 1000).toFixed(0)} messages a second in all`,
      w.every((x) => !x.over),
    );
  },
  async teams(h) {
    // picking sides, then a war in which two people are on one team
    const a = await h.page('Ana');
    const b = await h.page('Ben', { width: 390, height: 664 });
    const c = await h.page('Cy');
    const code = await h.host(a);
    const sides = (p) => p.evaluate(() => Net.teams(Net.view));
    await h.join(b, code);
    await h.join(c, code);
    await a.waitForFunction(() => Net.view.seats.length === 3);
    await a.check('#frMode-sides');
    await a.check('#frBot-1');
    await b.waitForFunction(() => Net.view.mode === 'sides');
    h.ok(
      'people and computers are spread evenly: ' + (await sides(a)),
      (await sides(a)).reduce((n, k) => n + k, 0) === 2,
    );
    const to = (await sides(a))[0];
    const bs = (await sides(a))[1];
    if (bs !== to) await b.click(`#frSide${to} button`);
    await c.click(`#frSide${1 - to} button`, { timeout: 800 }).catch(() => {});
    const want = [to, to, 1 - to, 1 - to].join();
    await a.waitForFunction((w) => Net.teams(Net.view).join() === w, want, { timeout: 5000 });
    h.ok('a guest can switch, and the computer fills the smaller team', true);
    await b.waitForFunction((w) => Net.teams(Net.view).join() === w, want);
    await a.waitForTimeout(400);
    await a.screenshot({ path: `${out}/N-teams-host.png` });
    await b.screenshot({ path: `${out}/N-teams-guest.png` });
    await a.check('#frBot-0');
    await c.click(`#frSide${to} button`);
    await a.waitForFunction(() => document.querySelector('#frStart').disabled);
    h.ok('no war without somebody to fight', /same team/.test(await a.textContent('#frSay')));
    await c.click(`#frSide${1 - to} button`);
    await a.waitForFunction(() => !document.querySelector('#frStart').disabled);
    await a.check('#frBot-1');
    await a.waitForTimeout(300);
    await a.click('#frStart');
    await h.started([a, b, c]);
    h.ok(
      'everyone has the same teams',
      (await h.each([a, b, c], () => __game.s.players.map((p) => p.team).join())).every((x) => x === want),
    );
    await a.waitForTimeout(300);
    await b.screenshot({ path: `${out}/N-teams-play.png` });
    await h.bots([a, b, c]);
    await h.insync([a, b, c], 14);
    await a.screenshot({ path: `${out}/N-teams-war.png` });
    // Ben falls, then his team wins. The same is done to every copy, so this checks the screens and not the network.
    const all = (f, x) => h.each([a, b, c], f, x);
    await all(() => {
      const p = __game.s.players[1];
      p.alive = false;
      p.by = 2;
    });
    await b.waitForSelector('#end:not([hidden])');
    h.ok(
      'and by whom: ' + (await b.textContent('#endText')),
      /^Cy took your last base\. /.test(await b.textContent('#endText')),
    );
    h.ok(
      'someone who falls is told the team fights on',
      /team fights on/.test(await b.textContent('#endText')) &&
        (await b.isVisible('#watch')) &&
        (await a.isHidden('#end')),
    );
    await all(() => {
      __game.s.over = 0;
    });
    await b.waitForFunction(() => /team wins/.test(document.querySelector('#endTitle').textContent));
    await a.waitForFunction(() => /team wins/.test(document.querySelector('#endTitle').textContent));
    await c.waitForFunction(() => /beaten/.test(document.querySelector('#endTitle').textContent));
    h.ok(
      'and wins or loses with it: ' + (await c.textContent('#endText')),
      /Ana and Ben/.test(await c.textContent('#endText')),
    );
    await b.waitForTimeout(300);
    await b.screenshot({ path: `${out}/N-teams-end.png` });
  },
  async concede(h) {
    // two people in the endgame, and one of them has had enough. The endgame is set by hand in every copy.
    const p = await Promise.all(['Ana', 'Ben', 'Cy'].map((n) => h.page(n)));
    await h.quick(p, 0);
    await h.each(p, () => {
      const s = __game.s;
      s.players[2].alive = false;
      s.final = 1;
      s.siegeAt = 1e6;
    });
    const b = p[1];
    await b.click('#moreBtn');
    await b.click('#concede');
    await b.waitForTimeout(300);
    h.ok('one tap changes nothing', (await p[0].evaluate(() => __game.s.over)) === null);
    await b.click('#concede');
    await Promise.all(
      p.slice(0, 2).map((q) =>
        q.waitForFunction(() => __game.s.over === 0 && !document.querySelector('#end').hidden, null, {
          timeout: 9000,
        }),
      ),
    );
    h.ok(
      'the other side wins: ' + (await p[0].textContent('#endText')),
      /Ben conceded/.test(await p[0].textContent('#endText')),
    );
    h.ok(
      'and whoever gave up is told: ' + (await b.textContent('#endText')),
      /You conceded/.test(await b.textContent('#endTitle')) && /Ana/.test(await b.textContent('#endText')),
    );
    if (h.rooms) {
      const room = [...h.rooms.rooms.values()][0].room;
      const calls = () => p.map((q) => q.net.wires.size).join();
      const n = calls();
      for (let i = 0; i < 60 && room.timer; i++) await b.waitForTimeout(500);
      h.ok('with the end on every screen the clock stops', !room.timer);
      const m = room.war.turn;
      await b.waitForTimeout(6000);
      h.ok(
        'and nobody calls again or starts it',
        !room.timer &&
          room.war.turn === m &&
          calls() === n &&
          (await b.isVisible('#end')) &&
          (await b.isHidden('#away')) &&
          (await b.isHidden('#netNote')),
      );
    }
  },
  async rematch(h) {
    // the end is brought about by hand, at the same turn in every copy so that they stay alike
    const p = await Promise.all(
      ['Ana', 'Ben', 'Cy'].map((n, i) => h.page(n, i === 1 ? { width: 390, height: 664 } : undefined)),
    );
    const [a, b, c] = p;
    const seats = (q, n) =>
      q.waitForFunction((n) => Net.phase === 'lobby' && Net.view?.seats.length === n, n, { timeout: 9000 });
    const end = async () => {
      const n = Math.max(...(await h.each(p, () => Net.debug.recv))) + 20;
      await h.each(
        p,
        (n) => {
          const f = Net.parts.Sim.step;
          const step = (s, dt) => {
            if (Net.debug?.at === n) {
              s.players[2].alive = false;
              s.final = 1;
              s.siegeAt = 1e6;
              Net.parts.Sim = { ...Net.parts.Sim, step: f };
            }
            return f(s, dt);
          };
          Net.parts.Sim = { ...Net.parts.Sim, step };
        },
        n,
      );
      await Promise.all(p.map((q) => q.waitForFunction(() => __game.s.final === 1)));
      const loser = (await a.evaluate(() => __game.me)) === 0 ? b : a;
      await loser.click('#moreBtn');
      await loser.click('#concede');
      await loser.click('#concede');
      await Promise.all(
        p.map((q) =>
          q.waitForFunction(
            () => __game.s.over !== null && document.querySelector('#again').textContent === 'Rematch',
            null,
            { timeout: 9000 },
          ),
        ),
      );
    };
    await h.quick(p, 0);
    const code = await a.evaluate(() => Net.code);
    const first = await a.evaluate(() => Net.warId);
    await end();
    await a.evaluate(() => localStorage.setItem('skirmish.v1', '{"s":{"day":1}}'));
    await b.click('#again');
    await seats(b, 1);
    h.ok(
      'whoever asks first is the host, in the same room',
      (await b.evaluate(() => Net.host && Net.code)) === code,
    );
    await b.waitForTimeout(400);
    await b.screenshot({ path: `${out}/N-rematch-room.png` });
    await a.waitForFunction(() =>
      /^Ben wants a rematch$/.test(document.querySelector('#endNote').textContent),
    );
    h.ok('the others are told', true);
    await a.screenshot({ path: `${out}/N-rematch-end.png` });
    h.ok('and have no seat until they ask too', (await b.evaluate(() => Net.view.seats.length)) === 1);
    await a.click('#again');
    await seats(b, 2);
    await seats(a, 2);
    await c.waitForFunction(() =>
      /^Ana and Ben want|^Ben and Ana want/.test(document.querySelector('#endNote').textContent),
    );
    await c.click('#toMenu');
    await h.join(c, code);
    await seats(b, 3);
    h.ok('someone who had left comes in with the code', true);
    h.ok(
      'the settings are as they were',
      await b.evaluate(() => Net.view.bots === 0 && Net.view.mode === 'free'),
    );
    await b.click('#frStart');
    await h.started(p);
    h.ok(
      'another war begins for all',
      (await h.each(p, () => Net.warId)).every((w, i, l) => w === l[0] && w !== first) &&
        (await a.isHidden('#end')),
    );
    h.ok(
      'a solo war that was left is still there',
      (await a.evaluate(() => localStorage.getItem('skirmish.v1'))) === '{"s":{"day":1}}',
    );
    await h.bots(p);
    await h.insync(p, 6);
    await h.each(p, () => clearInterval(__fingers));
    await end();
    await Promise.all([a.click('#again'), b.click('#again')]);
    await seats(a, 2);
    await seats(b, 2);
    h.ok(
      'two who ask at once end up in one room',
      (await h.each([a, b], () => Net.host)).filter(Boolean).length === 1,
    );
    const lead = (await a.evaluate(() => Net.host)) ? a : b;
    await h.leave(lead);
    await h.enter(lead);
    await seats(lead, 2);
    h.ok('its host can reload the page', await lead.evaluate(() => Net.host && Net.view.bots === 0));
    await lead.click('#frStart');
    await h.started([a, b]);
    await c.waitForTimeout(6000);
    h.ok(
      'who stays out is left in peace',
      /Rematch/.test(await c.textContent('#again')) &&
        (await c.isHidden('#away')) &&
        (await a.evaluate(() => __game.s.players.length)) === 2,
    );
  },
  async coop(h) {
    const p = await Promise.all(['Ana', 'Ben'].map((n) => h.page(n)));
    const code = await h.host(p[0]);
    await h.join(p[1], code);
    await p[0].waitForFunction(() => Net.view.seats.length === 2);
    await p[0].check('#frBot-0');
    await p[0].check('#frMode-coop');
    await p[0].waitForFunction(() => Net.view.bots === 1);
    h.ok('there is always a computer to fight', await p[0].isDisabled('#frBot-0'));
    await p[0].check('#frBot-3');
    await p[0].waitForTimeout(300);
    await p[0].screenshot({ path: `${out}/N-coop-host.png` });
    await p[0].click('#frStart');
    await h.started(p);
    h.ok(
      'people are one team and computers the other',
      (await h.each(p, () => __game.s.players.map((q) => q.team).join())).every((x) => x === '0,0,1,1,1'),
    );
    await h.bots(p);
    await h.leave(p[1]);
    await h.enter(p[1]);
    await h.back(p, 1);
    h.ok('coming back to a team war', await p[1].evaluate(() => Sim.ally(__game.s, 0, 1)));
    await h.insync(p, 12);
    await p[0].close();
    await p[1].waitForFunction(() => __game.s.players[0].ai, null, { timeout: 25000 });
    h.ok('a computer that takes over stays on the team', await p[1].evaluate(() => Sim.ally(__game.s, 0, 1)));
  },
  async war(h) {
    const p = await Promise.all(['Ana', 'Ben', 'Cy', 'Dee'].map((n) => h.page(n)));
    await h.quick(p, 1);
    await h.bots(p, 250);
    const w0 = await h.each(p, () => __wire.sent);
    await h.insync(p, 30, 40000);
    const w = await h.each(p, () => __wire);
    h.ok(
      'messages sent per player per second: ' +
        w.map((x, i) => ((x.sent - w0[i]) / 30).toFixed(1)).join(', '),
      true,
    );
    h.ok(
      'messages fit: largest ' + Math.max(...w.map((x) => x.max)) + ' bytes',
      w.every((x) => !x.over),
    );
  },
};
async function run(name) {
  const b = await chromium.launch();
  const errs = [];
  const ok = (n, v) => {
    console.log(v ? 'ok  ' : 'FAIL', name + ':', n);
    if (!v) process.exitCode = 1;
  };
  const srv = relay ? null : await serve();
  const home = relay ? relay + '/' : `http://localhost:${srv.address().port}/`;
  const h = {
    ok,
    rooms: relay ? null : await rooms(),
    each: (ps, f, x) => Promise.all(ps.map((p) => p.evaluate(f, x))),
    async page(n, viewport) {
      const p = await (await b.newContext({ viewport: { width: 760, height: 640 } })).newPage();
      await p.addInitScript(slowly, FPS);
      if (b.contexts().length > 1) {
        await p.addInitScript(
          () =>
            location.protocol === 'about:' ||
            localStorage.getItem('skirmish.prefs') ||
            localStorage.setItem('skirmish.prefs', '{"sound":false}'),
        );
      }
      /* one page with music is enough to hear */ if (!relay) p.net = await h.rooms.link(p);
      if (viewport) await p.setViewportSize(viewport);
      p.on('pageerror', (e) => errs.push(n + ' ' + e.stack.slice(0, 300)));
      p.on('console', (m) => /drifted/.test(m.text()) && !h.mayDrift && errs.push(m.text()));
      await p.goto(home);
      await p.evaluate(() => {
        self.__wire = Relay.stats;
        self.__cut = Relay.cut;
      });
      await p.click('#friendsBtn');
      await p.fill('#frName', n);
      await p.click('#frBack');
      return p;
    },
    async host(p) {
      await p.click('#friendsBtn');
      await p.click('#frHost:not([disabled])');
      await p.waitForSelector('#frRoom:not([hidden])');
      return p.textContent('#frShown');
    },
    async join(p, c) {
      if (await p.isVisible('#friendsBtn')) await p.click('#friendsBtn');
      await p.waitForFunction(() => Net.status === 'ready');
      await p.fill('#frCode', c);
      await p.click('#frGo');
      await p.waitForSelector('#frRoom:not([hidden])', { timeout: 9000 });
    },
    started: (ps) =>
      Promise.all(
        ps.map((p) =>
          p.waitForFunction(() => Net.phase === 'play' && __game.s.t > 1, null, { timeout: 12000 }),
        ),
      ),
    async quick(ps, bots) {
      const c = await h.host(ps[0]);
      for (const p of ps.slice(1)) await h.join(p, c);
      await ps[0].waitForFunction((n) => Net.view.seats.length === n, ps.length);
      await ps[0].check('#frBot-' + bots);
      await ps[0].waitForTimeout(150);
      await ps[0].click('#frStart');
      await h.started(ps);
    },
    // close the page, come back, and get the seat again
    async leave(p) {
      await p.goto('about:blank');
      await p.goto(home);
      await p.evaluate(() => {
        self.__wire = Relay.stats;
        self.__cut = Relay.cut;
      });
    },
    enter: (p) => p.click('#rejoin'),
    // the longest time, in ms, for which the war stood still on a screen, not counting mornings; and the lines that were shown
    watch: (ps) =>
      h.each(ps, () => {
        clearInterval(self.__stop?.timer);
        const S = (self.__stop = { most: 0 });
        self.__said ||= [];
        let t = -1;
        let at = performance.now();
        let was = at;
        S.timer = setInterval(() => {
          const n = performance.now();
          const s = __game.s;
          for (const l of document.querySelectorAll('#news p, #netNote:not([hidden])')) {
            if (!__said.includes(l.textContent)) __said.push(l.textContent);
          }
          if (n - was > 400) at += n - was;
          was = n;
          if (s.t !== t || s.players.some((p) => !p.ai && p.alive && p.offer)) {
            t = s.t;
            at = n;
          } else S.most = Math.max(S.most, n - at);
        }, 40);
      }),
    async smooth(ps, what) {
      const l = await h.each(ps, () => Math.round(__stop.most));
      ok(
        `${what} (longest stop ${l.join(', ')} ms)`,
        l.every((x) => x < 1000),
      );
      await h.watch(ps);
    },
    async back(ps, i) {
      const t0 = Date.now();
      await Promise.all(
        ps.map((q) =>
          q.waitForFunction(
            (i) =>
              Net.phase === 'play' &&
              !Net.debug.back &&
              !Net.debug.gone.has(i) &&
              !__game.s.players[i].ai &&
              document.querySelector('#away').hidden &&
              document.querySelector('#friends').hidden,
            i,
            { timeout: 30000 },
          ),
        ),
      );
      ok(`seat ${i} is theirs again after ${((Date.now() - t0) / 1000).toFixed(1)} s`, true);
      await this.bots([ps[i]]);
    },
    // stand-in fingers: each page keeps ordering, building and choosing for its own colour
    bots: (ps, ms = 600) =>
      h.each(
        ps,
        (ms) => {
          clearInterval(self.__fingers);
          self.__fingers = setInterval(() => {
            const s = __game.s;
            const me = __game.me;
            const p = s.players[me];
            if (Net.phase !== 'play' || p.ai) return;
            if (p.offer) return document.querySelector('#cards button:last-child')?.click();
            const mine = s.troops.filter((t) => t.o === me);
            const b = s.structs[(Math.random() * s.structs.length) | 0];
            const h = s.structs.find((x) => x.o === me);
            if (!h) return;
            Net.send([
              'go',
              b.x,
              b.y,
              Math.random() < 0.3 ? '*' : Sim.pack(mine.filter(() => Math.random() < 0.6).map((t) => t.id)),
            ]);
            const a = Math.random() * 6.3;
            const r = 180 + Math.random() * 90;
            const x = h.x + Math.cos(a) * r;
            const y = h.y + Math.sin(a) * r;
            if (p.inv.barracks) Net.send(['put', 'barracks', x, y]);
            if (p.inv.wall) Net.send(['wall', [[x, y, x + 40, y]]]);
          }, ms);
        },
        ms,
      ),
    until: async (ps, t, cap) => {
      await Promise.all(ps.map((p) => p.waitForFunction((t) => __game.s.t >= t, t, { timeout: cap * 1000 })));
    },
    async insync(ps, sec, cap = 25000) {
      // record fingerprints on every page and compare the same turns
      await h.each(ps, () => {
        self.__log = {};
        const f = Net.parts.Sim.mark;
        const mark = (s) => {
          const m = f(s);
          __log[Net.debug.at] = m;
          return m;
        };
        Net.parts.Sim = { ...Net.parts.Sim, mark };
      });
      await ps[0].waitForTimeout(Math.min(sec * 1000, cap));
      const logs = await h.each(ps, () => __log);
      const keys = Object.keys(logs[0]).filter((k) => logs.every((l) => l[k] !== undefined));
      const lag = await h.each(ps, () => Net.debug.at);
      ok(
        `identical on every screen for ${keys.length} checks (turns ${lag.join('/')})`,
        keys.length > 0 && keys.every((k) => logs.every((l) => l[k] === logs[0][k])),
      );
    },
  };
  try {
    await cases[name](h);
  } catch (e) {
    ok(e.message.slice(0, 400), false);
    for (const c of b.contexts()) {
      for (const p of c.pages()) {
        console.log(
          '    ',
          name,
          await p
            .evaluate(() => {
              const D = Net.debug;
              return JSON.stringify([
                Net.phase,
                D && {
                  seat: D.seat,
                  live: D.live,
                  recv: D.recv,
                  at: D.at,
                  gone: [...D.gone],
                  back: D.back,
                  eras: D.eras,
                  q: D.q.length,
                  away: Net.away,
                },
              ]);
            })
            .catch(String),
        );
      }
    }
  }
  ok('no script errors ' + errs.join(' | '), !errs.length);
  await b.close();
  srv?.close();
}
if (only) run(only);
else {
  if (!relay) await builtGame(); // once, for all the cases
  const list = Object.keys(cases).filter((c) => !relay || !FAULTS.includes(c));
  let n = 0;
  const go = () => {
    const c = list.shift();
    if (!c) return;
    cp.spawn(process.execPath, [import.meta.filename, out, c], { stdio: 'inherit' }).on('close', (x) => {
      if (x) process.exitCode = 1;
      go();
    });
  };
  for (; n < 3; n++) go();
}
