// @ts-nocheck
// Several real pages in one room, each case a part of what can happen to them. net.test.ts plays them all against the real Room behind
// bad phone networks, and relay.test.ts those that matter most against the real Worker. h: the table in table.ts.
import { expect } from '../../support/game-page.ts';

export const cases = {
  async codes(h) {
    // wrong code, full flow by hand, screens
    const a = await h.page('Ana', { width: 1280, height: 800 });
    const b = await h.page('Ben', { width: 390, height: 664 });
    const c = await h.page('Cy');
    await b.click('#friendsBtn');
    await b.fill('#frCode', 'zzzz');
    await b.waitForFunction(() => Net.status === 'ready');
    await h.picture(b, 'door');
    await b.click('#frGo');
    await b.waitForFunction(() => /No room/.test(document.querySelector('#frSay').textContent), null, {
      timeout: 9000,
    });
    expect.soft(true, 'unknown code is explained').toBeTruthy();
    const code = await h.host(a);
    expect.soft(code, 'code is four letters: ' + code).toMatch(/^[A-Z]{4}$/);
    await h.join(b, code.toLowerCase());
    await h.join(c, code);
    await a.waitForFunction(() => Net.view.seats.length === 3);
    const cols = await a.evaluate(() => Net.view.seats.map((x) => x[1]));
    expect.soft(new Set(cols).size, 'everyone gets a different colour').toBe(3);
    expect.soft(await b.isHidden('#frStart'), 'guest cannot start').toBeTruthy();
    await a.waitForTimeout(400);
    await h.picture(a, 'host');
    await h.picture(b, 'guest');
    await a.check('#frBot-1');
    await a.click('#frStart');
    await h.started([a, b, c]);
    expect.soft(new Set(await h.each([a, b, c], () => __game.me)).size, 'seats differ').toBe(3);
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
    expect.soft(true, 'late arrival is told').toBeTruthy();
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
    expect.soft(true, 'a guest order reaches the host screen').toBeTruthy();
    await b.waitForTimeout(700);
    await h.picture(b, 'play');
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
    expect.soft(await b.isEnabled('#frGo'), 'a guest can wait for a host who is away').toBeTruthy();
    await h.picture(b, 'wait-door');
    await a.evaluate(() => __cut(false));
    await b.waitForSelector('#frRoom:not([hidden])', { timeout: 9000 });
    await sees(a, 2);
    expect.soft(true, 'and is let in when they are back').toBeTruthy();
    await a.evaluate(() => __cut(true));
    await says(b, 'to come back');
    await a.evaluate(() => __cut(false));
    await says(b, 'to start');
    expect.soft(true, 'inside, a line says that the host is away').toBeTruthy();
    await c.click('#friendsBtn');
    await c.fill('#frCode', 'zzzz');
    await c.click('#frGo:not([disabled])');
    await c.waitForTimeout(400);
    await c.click('#frBack');
    await c.click('#frHost:not([disabled])');
    await c.waitForSelector('#frRoom:not([hidden])');
    await c.waitForTimeout(6000);
    expect
      .soft(
        await c.evaluate(() => Net.phase === 'lobby' && Net.host),
        'changing your mind on the way in does no harm',
      )
      .toBeTruthy();
    await c.click('#frBack');
    await h.join(c, code);
    await sees(a, 3);
    await c.evaluate(() => __cut(true));
    await sees(a, 2);
    await a.click('#frStart');
    await h.started([a, b]);
    await c.evaluate(() => __cut(false));
    await says(c, 'already started');
    expect
      .soft(await c.isVisible('#frDoor'), 'whoever was out of touch when the war began is told so')
      .toBeTruthy();
    const d = await h.page('Dee');
    await d.route('**/relay', (r) => r.abort());
    await d.reload();
    await d.click('#friendsBtn');
    await says(d, 'did not answer');
    await d.unroute('**/relay');
    await d.route('**/relay', (r) => r.fulfill({ json: { relay: 1 } }));
    await d.waitForFunction(() => Net.status === 'ready', null, { timeout: 12000 });
    expect.soft(await d.isEnabled('#frHost'), 'without a network it tries again by itself').toBeTruthy();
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
    expect
      .soft(
        (await a.textContent('#rejoin')).includes(`Back to room ${code}`) &&
          (await a.evaluate(() => document.querySelector('#rejoin').className === 'go')),
        'the menu leads with the way back: ' + (await a.textContent('#rejoin')),
      )
      .toBeTruthy();
    await a.waitForTimeout(400);
    await h.picture(a, 'host-menu');
    await c.click('#friendsBtn');
    await c.fill('#frCode', code);
    await c.click('#frGo:not([disabled])');
    await b.waitForFunction(() => /to come back/.test(document.querySelector('#frSay').textContent));
    await h.enter(a);
    await a.waitForSelector('#frRoom:not([hidden])');
    await sees(a, 3);
    await sees(b, 3);
    await c.waitForSelector('#frRoom:not([hidden])', { timeout: 9000 });
    expect
      .soft(
        (await a.textContent('#frShown')) === code &&
          (await a.evaluate(() => Net.host && Net.me)) === id &&
          JSON.stringify(JSON.parse(await what(b)).with(3, JSON.parse(await what(b))[3].slice(0, 2))) === was,
        'the room, its settings and its people are as they were',
      )
      .toBeTruthy();
    expect.soft(true, 'and someone who came meanwhile is let in').toBeTruthy();
    await a.waitForTimeout(300);
    await h.picture(a, 'host-back');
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
      expect
        .soft(
          (await a.textContent('#rejoin')).includes(code),
          'the way back leads into the war if it has begun',
        )
        .toBeTruthy();
      await h.enter(a);
      await h.back([a, b, c], 0);
      await h.insync([a, b, c], 6);
      await a.click('#moreBtn');
      await a.click('#menuBtn');
      expect
        .soft(await a.textContent('#rejoin'), 'from then on the menu offers the war')
        .toMatch(/Rejoin room/);
    }
    const d = await h.page('Dee');
    const code2 = await h.host(d);
    await d.click('#frBack');
    await d.click('#frBack');
    expect.soft(await d.isHidden('#rejoin'), 'a host who left on purpose is not asked back').toBeTruthy();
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
    expect
      .soft(
        (await d.evaluate(() => Net.phase === 'idle')) &&
          (await e.evaluate(() => Net.phase === 'lobby')) &&
          lost !== code2,
        'nobody takes a room that has another host by now',
      )
      .toBeTruthy();
  },
  async morning(h) {
    const a = await h.page('Ana');
    const b = await h.page('Ben');
    await h.quick([a, b], 1);
    await a.waitForSelector('#dawn:not([hidden])', { timeout: 75000 });
    await b.waitForSelector('#dawn:not([hidden])');
    await a.click('#cards button >> nth=0');
    await a.waitForFunction(() => /others/.test(document.querySelector('#netNote').textContent));
    await h.picture(a, 'wait');
    const t = await a.evaluate(() => __game.s.t);
    await a.waitForTimeout(1200);
    expect.soft(await a.evaluate(() => __game.s.t), 'the world waits for the slower player').toBe(t);
    await a.waitForFunction((t) => __game.s.t > t, t, { timeout: 17000 });
    await b.waitForSelector('#dawn', { state: 'hidden', timeout: 3000 });
    expect.soft(true, 'and moves on when time runs out').toBeTruthy();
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
    expect
      .soft(
        (await r[0].evaluate(() => __said)).some((x) => /computer plays for Ana/.test(x)),
        'a line says so',
      )
      .toBeTruthy();
    await h.insync(r, 8);
    await r[0].click('#moreBtn');
    await r[0].click('#menuBtn');
    await r[1].waitForFunction(() => __game.s.players[1].ai, null, { timeout: 3000 });
    expect.soft(true, 'whoever leaves on purpose is replaced at once').toBeTruthy();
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
      expect
        .soft(
          (await h.each(p, (i) => __game.s.players[i].ai, i)).includes(true),
          `and is back within ${((await p[i].evaluate(() => __stop.most)) / 1000).toFixed(1)} s, still in command`,
        )
        .toBeFalsy();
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
    expect
      .soft(
        most < 4000 &&
          (await h.each(p, () => __game.s.t)).every((x) => x > t) &&
          !(await h.each(p, () => __game.s.players.slice(0, 3).some((q) => q.ai))).includes(true),
        `a new server goes on with the war after ${(most / 1000).toFixed(1)} s`,
      )
      .toBeTruthy();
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
    expect.soft(true, 'a copy that is out of step is replaced').toBeTruthy();
    await h.insync(p, 6);
    await p[0].evaluate(() => {
      self.__was = __game.s;
      Net.debug.eras = [['another', 0]];
      Net.debug.live = false;
    });
    await p[0].waitForFunction(() => __game.s !== __was && Net.debug.live, null, { timeout: 25000 });
    expect.soft(true, 'and one from another course of the war').toBeTruthy();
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
    expect
      .soft(
        (await p[1].isHidden('#end')) && !(await p[0].evaluate(() => __game.s.players[1].ai)),
        'a five-second dropout is survived',
      )
      .toBeTruthy();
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
    await h.picture(p[1], 'away');
    expect.soft(true, 'a long dropout says so').toBeTruthy();
    await p[0].waitForFunction(() => __game.s.players[1].ai, null, { timeout: 25000 });
    expect.soft(true, 'and the computer steps in').toBeTruthy();
    await p[0].waitForTimeout(2500);
    await p[1].evaluate(() => __cut(false));
    await h.back(p, 1);
    await h.insync(p, 8);
    await p[0].evaluate(() => __cut(true));
    await p[1].waitForFunction(() => __game.s.players[0].ai, null, { timeout: 25000 });
    expect.soft(true, 'the host may drop out too').toBeTruthy();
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
    expect.soft(true, 'sleeping through the start is no harm').toBeTruthy();
    await h.insync(p, 6);
    await nap(p[0]);
    await p[1].waitForFunction(() => __game.s.players[0].ai, null, { timeout: 25000 });
    await h.back(p, 0);
    expect.soft(true, 'a host who dozes off comes back').toBeTruthy();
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
    expect
      .soft(await p[0].evaluate(() => __game.s.players[1].ai), 'a look at a message costs nothing')
      .toBeFalsy();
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
    expect.soft(await p[2].isVisible('#rejoin'), 'the menu offers the way back').toBeTruthy();
    await h.picture(p[2], 'rejoin');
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
    expect.soft(true, 'both come back to an empty room').toBeTruthy();
    expect.soft(await p[0].evaluate(() => __game.s.t), 'about where they left').toBeGreaterThan(t - 7);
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
    expect
      .soft(
        new Set(await p[0].evaluate(() => Net.view.seats.map((x) => x[1]))).size,
        'eight different colours',
      )
      .toBe(8);
    await p[1].waitForFunction(() => Net.view.seats.length === 8);
    await h.picture(p[1], 'eight-room');
    const z = await h.page('Zed', { width: 340, height: 300 });
    await z.click('#friendsBtn');
    await z.waitForFunction(() => Net.status === 'ready');
    await z.fill('#frCode', c);
    await z.click('#frGo');
    await z.waitForFunction(() => /full/.test(document.querySelector('#frSay').textContent), null, {
      timeout: 9000,
    });
    expect.soft(true, 'a ninth is told it is full').toBeTruthy();
    await z.close();
    await p[0].evaluate(() => document.querySelector('#frStart').click());
    await h.started(p);
    expect.soft(new Set(await h.each(p, () => __game.me)).size, 'eight seats').toBe(8);
    await h.bots(p, 500);
    const w0 = await h.each(p, () => __wire.sent);
    const t0 = Date.now();
    await h.insync(p, 20, 30000);
    await h.picture(p[1], 'eight-play');
    const w = await h.each(p, () => __wire);
    expect
      .soft(
        w.every((x) => !x.over),
        `largest message ${Math.max(...w.map((x) => x.max))} bytes, ${((w.reduce((a, x, i) => a + x.sent - w0[i], 0) / (Date.now() - t0)) * 1000).toFixed(0)} messages a second in all`,
      )
      .toBeTruthy();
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
    expect
      .soft(
        (await sides(a)).reduce((n, k) => n + k, 0),
        'people and computers are spread evenly: ' + (await sides(a)),
      )
      .toBe(2);
    const to = (await sides(a))[0];
    const bs = (await sides(a))[1];
    if (bs !== to) await b.click(`#frSide${to} button`);
    await c.click(`#frSide${1 - to} button`, { timeout: 800 }).catch(() => {});
    const want = [to, to, 1 - to, 1 - to].join();
    await a.waitForFunction((w) => Net.teams(Net.view).join() === w, want, { timeout: 5000 });
    expect.soft(true, 'a guest can switch, and the computer fills the smaller team').toBeTruthy();
    await b.waitForFunction((w) => Net.teams(Net.view).join() === w, want);
    await a.waitForTimeout(400);
    await h.picture(a, 'teams-host');
    await h.picture(b, 'teams-guest');
    await a.check('#frBot-0');
    await c.click(`#frSide${to} button`);
    await a.waitForFunction(() => document.querySelector('#frStart').disabled);
    expect.soft(await a.textContent('#frSay'), 'no war without somebody to fight').toMatch(/same team/);
    await c.click(`#frSide${1 - to} button`);
    await a.waitForFunction(() => !document.querySelector('#frStart').disabled);
    await a.check('#frBot-1');
    await a.waitForTimeout(300);
    await a.click('#frStart');
    await h.started([a, b, c]);
    expect
      .soft(
        (await h.each([a, b, c], () => __game.s.players.map((p) => p.team).join())).every((x) => x === want),
        'everyone has the same teams',
      )
      .toBeTruthy();
    await a.waitForTimeout(300);
    await h.picture(b, 'teams-play');
    await h.bots([a, b, c]);
    await h.insync([a, b, c], 14);
    await h.picture(a, 'teams-war');
    // Ben falls, then his team wins. The same is done to every copy, so this checks the screens and not the network.
    const all = (f, x) => h.each([a, b, c], f, x);
    await all(() => {
      const p = __game.s.players[1];
      p.alive = false;
      p.by = 2;
    });
    await b.waitForSelector('#end:not([hidden])');
    expect
      .soft(await b.textContent('#endText'), 'and by whom: ' + (await b.textContent('#endText')))
      .toMatch(/^Cy took your last base\. /);
    expect
      .soft(
        /team fights on/.test(await b.textContent('#endText')) &&
          (await b.isVisible('#watch')) &&
          (await a.isHidden('#end')),
        'someone who falls is told the team fights on',
      )
      .toBeTruthy();
    await all(() => {
      __game.s.over = 0;
    });
    await b.waitForFunction(() => /team wins/.test(document.querySelector('#endTitle').textContent));
    await a.waitForFunction(() => /team wins/.test(document.querySelector('#endTitle').textContent));
    await c.waitForFunction(() => /beaten/.test(document.querySelector('#endTitle').textContent));
    expect
      .soft(
        await c.textContent('#endText'),
        'and wins or loses with it: ' + (await c.textContent('#endText')),
      )
      .toMatch(/Ana and Ben/);
    await b.waitForTimeout(300);
    await h.picture(b, 'teams-end');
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
    expect.soft(await p[0].evaluate(() => __game.s.over), 'one tap changes nothing').toBe(null);
    await b.click('#concede');
    await Promise.all(
      p.slice(0, 2).map((q) =>
        q.waitForFunction(() => __game.s.over === 0 && !document.querySelector('#end').hidden, null, {
          timeout: 9000,
        }),
      ),
    );
    expect
      .soft(
        await p[0].textContent('#endText'),
        'the other side wins: ' + (await p[0].textContent('#endText')),
      )
      .toMatch(/Ben conceded/);
    expect
      .soft(
        /You conceded/.test(await b.textContent('#endTitle')) && /Ana/.test(await b.textContent('#endText')),
        'and whoever gave up is told: ' + (await b.textContent('#endText')),
      )
      .toBeTruthy();
    if (h.rooms) {
      const room = [...h.rooms.rooms.values()][0].room;
      const calls = () => p.map((q) => q.net.wires.size).join();
      const n = calls();
      for (let i = 0; i < 60 && room.timer; i++) await b.waitForTimeout(500);
      expect.soft(room.timer, 'with the end on every screen the clock stops').toBeFalsy();
      const m = room.war.turn;
      await b.waitForTimeout(6000);
      expect
        .soft(
          !room.timer &&
            room.war.turn === m &&
            calls() === n &&
            (await b.isVisible('#end')) &&
            (await b.isHidden('#away')) &&
            (await b.isHidden('#netNote')),
          'and nobody calls again or starts it',
        )
        .toBeTruthy();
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
    expect
      .soft(await b.evaluate(() => Net.host && Net.code), 'whoever asks first is the host, in the same room')
      .toBe(code);
    await b.waitForTimeout(400);
    await h.picture(b, 'rematch-room');
    await a.waitForFunction(() =>
      /^Ben wants a rematch$/.test(document.querySelector('#endNote').textContent),
    );
    expect.soft(true, 'the others are told').toBeTruthy();
    await h.picture(a, 'rematch-end');
    expect.soft(await b.evaluate(() => Net.view.seats.length), 'and have no seat until they ask too').toBe(1);
    await a.click('#again');
    await seats(b, 2);
    await seats(a, 2);
    await c.waitForFunction(() =>
      /^Ana and Ben want|^Ben and Ana want/.test(document.querySelector('#endNote').textContent),
    );
    await c.click('#toMenu');
    await h.join(c, code);
    await seats(b, 3);
    expect.soft(true, 'someone who had left comes in with the code').toBeTruthy();
    expect
      .soft(
        await b.evaluate(() => Net.view.bots === 0 && Net.view.mode === 'free'),
        'the settings are as they were',
      )
      .toBeTruthy();
    await b.click('#frStart');
    await h.started(p);
    expect
      .soft(
        (await h.each(p, () => Net.warId)).every((w, i, l) => w === l[0] && w !== first) &&
          (await a.isHidden('#end')),
        'another war begins for all',
      )
      .toBeTruthy();
    expect
      .soft(
        await a.evaluate(() => localStorage.getItem('skirmish.v1')),
        'a solo war that was left is still there',
      )
      .toBe('{"s":{"day":1}}');
    await h.bots(p);
    await h.insync(p, 6);
    await h.each(p, () => clearInterval(__fingers));
    await end();
    await Promise.all([a.click('#again'), b.click('#again')]);
    await seats(a, 2);
    await seats(b, 2);
    expect
      .soft(
        (await h.each([a, b], () => Net.host)).filter(Boolean).length,
        'two who ask at once end up in one room',
      )
      .toBe(1);
    const lead = (await a.evaluate(() => Net.host)) ? a : b;
    await h.leave(lead);
    await h.enter(lead);
    await seats(lead, 2);
    expect
      .soft(await lead.evaluate(() => Net.host && Net.view.bots === 0), 'its host can reload the page')
      .toBeTruthy();
    await lead.click('#frStart');
    await h.started([a, b]);
    await c.waitForTimeout(6000);
    expect
      .soft(
        /Rematch/.test(await c.textContent('#again')) &&
          (await c.isHidden('#away')) &&
          (await a.evaluate(() => __game.s.players.length)) === 2,
        'who stays out is left in peace',
      )
      .toBeTruthy();
  },
  async coop(h) {
    const p = await Promise.all(['Ana', 'Ben'].map((n) => h.page(n)));
    const code = await h.host(p[0]);
    await h.join(p[1], code);
    await p[0].waitForFunction(() => Net.view.seats.length === 2);
    await p[0].check('#frBot-0');
    await p[0].check('#frMode-coop');
    await p[0].waitForFunction(() => Net.view.bots === 1);
    expect.soft(await p[0].isDisabled('#frBot-0'), 'there is always a computer to fight').toBeTruthy();
    await p[0].check('#frBot-3');
    await p[0].waitForTimeout(300);
    await h.picture(p[0], 'coop-host');
    await p[0].click('#frStart');
    await h.started(p);
    expect
      .soft(
        (await h.each(p, () => __game.s.players.map((q) => q.team).join())).every((x) => x === '0,0,1,1,1'),
        'people are one team and computers the other',
      )
      .toBeTruthy();
    await h.bots(p);
    await h.leave(p[1]);
    await h.enter(p[1]);
    await h.back(p, 1);
    expect
      .soft(await p[1].evaluate(() => Sim.ally(__game.s, 0, 1)), 'coming back to a team war')
      .toBeTruthy();
    await h.insync(p, 12);
    await p[0].close();
    await p[1].waitForFunction(() => __game.s.players[0].ai, null, { timeout: 25000 });
    expect
      .soft(
        await p[1].evaluate(() => Sim.ally(__game.s, 0, 1)),
        'a computer that takes over stays on the team',
      )
      .toBeTruthy();
  },
  async war(h) {
    const p = await Promise.all(['Ana', 'Ben', 'Cy', 'Dee'].map((n) => h.page(n)));
    await h.quick(p, 1);
    await h.bots(p, 250);
    const w0 = await h.each(p, () => __wire.sent);
    await h.insync(p, 30, 40000);
    const w = await h.each(p, () => __wire);
    expect
      .soft(
        true,
        'messages sent per player per second: ' +
          w.map((x, i) => ((x.sent - w0[i]) / 30).toFixed(1)).join(', '),
      )
      .toBeTruthy();
    expect
      .soft(
        w.every((x) => !x.over),
        'messages fit: largest ' + Math.max(...w.map((x) => x.max)) + ' bytes',
      )
      .toBeTruthy();
  },
};

// These make the server or a phone network fail, which only room.ts can do.
export const FAULTS = ['faults', 'restart', 'drift'];
