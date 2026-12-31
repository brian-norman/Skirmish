// @ts-nocheck
// What the cases of an online war have in common: people who open the game, sit down in a room, and play.
import { test as base, expect } from '../../support/game-page.ts';
import { startWorker } from '../../support/worker.ts';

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

function openTable({ browser, home, rooms, picture }) {
  const contexts = [];
  const errs = [];
  const h = {
    rooms,
    picture,
    each: (ps, f, x) => Promise.all(ps.map((p) => p.evaluate(f, x))),
    async page(n, viewport) {
      const context = await browser.newContext({ viewport: { width: 760, height: 640 } });
      contexts.push(context);
      const p = await context.newPage();
      await p.addInitScript(slowly, FPS);
      // one page with music is enough to hear
      if (contexts.length > 1) {
        await p.addInitScript(
          () =>
            location.protocol === 'about:' ||
            localStorage.getItem('skirmish.prefs') ||
            localStorage.setItem('skirmish.prefs', '{"sound":false}'),
        );
      }
      if (rooms) p.net = await rooms.link(p);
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
      expect
        .soft(
          l.every((x) => x < 1000),
          `${what} (longest stop ${l.join(', ')} ms)`,
        )
        .toBeTruthy();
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
      expect
        .soft(true, `seat ${i} is theirs again after ${((Date.now() - t0) / 1000).toFixed(1)} s`)
        .toBeTruthy();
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
      expect
        .soft(
          keys.length > 0 && keys.every((k) => logs.every((l) => l[k] === logs[0][k])),
          `identical on every screen for ${keys.length} checks (turns ${lag.join('/')})`,
        )
        .toBeTruthy();
    },
  };
  return { h, contexts, errs };
}

// How each page stood when a case broke off
async function whereTheyWere(contexts) {
  const lines = [];
  for (const context of contexts) {
    for (const p of context.pages()) {
      const line = p.evaluate(() => {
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
      });
      lines.push(await line.catch(String));
    }
  }
  return lines.join('\n');
}

// tableAt(home, rooms) seats people at a server, given its address and what room.ts made of it, or null for a real one.
export const test = base.extend({
  // A relay for each test, because one address may only open 40 connections a minute.
  // oxlint-disable-next-line no-empty-pattern
  relay: async ({}, use) => {
    const worker = await startWorker();
    await use(worker.site);
    await worker.stop();
  },
  tableAt: async ({ browser, picture }, use, testInfo) => {
    const tables = [];
    await use((home, rooms) => {
      const table = openTable({ browser, home, rooms, picture });
      tables.push(table);
      return table.h;
    });
    for (const { contexts, errs } of tables) {
      if (testInfo.errors.length) await testInfo.attach('pages', { body: await whereTheyWere(contexts) });
      expect.soft(errs, 'no script errors').toEqual([]);
      for (const context of contexts) await context.close();
    }
  },
});
