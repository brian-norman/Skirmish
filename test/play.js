// Drives the real page with real input. node test/play.js [screenshot dir]
import { DESK, PHONE, browse, open, hand, onScreen } from './page.js';

const out = process.argv[2] || '.';
async function run(b, tag, opts, touch) {
  const { p, errs, T, get } = await open(b, tag, opts);
  const box = p.viewportSize();
  const toScreen = (x, y) => onScreen(p, x, y);
  p.on(
    'console',
    (m) => m.type() === 'error' && !/Failed to load|ERR_/.test(m.text()) && errs.push(m.text()),
  );
  await p.addInitScript(() => Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' } }));
  await p.goto('/');
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${out}/${tag}-1menu.png` });
  // the rules, from the menu
  await p.click('#guideBtn');
  T(
    'the menu opens the rules',
    (await p.isVisible('#rules')) &&
      !(await p.isVisible('#menu')) &&
      (await p.evaluate(() => {
        const t = document.querySelector('#guide').textContent;
        return (
          document.querySelectorAll('#guide section').length === Guide.PAGES.length &&
          !/undefined|NaN|null/.test(t)
        );
      })),
  );
  T(
    'and they are short',
    await p.evaluate(
      () =>
        document.querySelector('#guide').textContent.split(/\s+/).length <= Guide.WORDS &&
        Guide.PAGES.every((q) => (q.lines || []).every((l) => l[1].split(/\s+/).length <= 34)),
    ),
  );
  await p.screenshot({ path: `${out}/${tag}-1rules.png` });
  await p.click('#rulesBack');
  T('and Back returns to it', (await p.isVisible('#menu')) && !(await p.isVisible('#rules')));
  T(
    'one thing leads the menu',
    !/null|undefined/.test(await p.textContent('#menu')) &&
      (await p.locator('#menu .go:visible').count()) === 1 &&
      !(await p.isVisible('#rivals')),
  );
  await p.click('#c3');
  T('the chosen colour is named', (await p.textContent('#inkName')) === 'Green');
  await p.click('#c0');
  await p.click('#soloBtn');
  T(
    'a single war asks for its settings',
    (await p.isVisible('#rivals')) && (await p.isVisible('#levels')) && !(await p.isVisible('#choices')),
  );
  await p.screenshot({ path: `${out}/${tag}-1setup.png` });
  await p.click('#setupBack');
  T('and can be left again', await p.isVisible('#choices'));
  await p.click('#soloBtn');
  await p.click('#play');
  await p.waitForTimeout(500);
  // the whole map first, then home
  const zoom = () =>
    p.evaluate(() => {
      const { cam, s } = __game;
      const b = s.structs.find((b) => b.k === 'base' && b.o === 0);
      return {
        z: cam.z,
        whole: s.w * cam.z <= innerWidth + 1 && s.h * cam.z <= innerHeight + 1,
        home: Math.hypot(b.x - cam.x, b.y - cam.y) < 1,
      };
    });
  const wide = await zoom();
  T('it opens on the whole map', wide.whole && !wide.home);
  await p.screenshot({ path: `${out}/${tag}-1open.png` });
  await p.waitForFunction(() => !__game.opening, null, { timeout: 9000 });
  const near = await zoom();
  T('then zooms in on your base', near.home && near.z > wide.z);
  const { down, move, up } = await hand(p, touch);
  const base = await get(() => {
    const b = __game.s.structs[0];
    return [b.x, b.y];
  });
  const c = await toScreen(...base);
  // the rules, during a war: it waits until they are closed
  await p.click('#moreBtn');
  await p.click('#rulesBtn');
  const held = await get(() => __game.s.t);
  await p.waitForTimeout(400);
  T(
    'the war waits while you read the rules',
    (await p.isVisible('#rules')) && (await get(() => __game.s.t)) === held,
  );
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  T('and goes on after', !(await p.isVisible('#rules')) && (await get(() => __game.s.t)) > held);
  // hold to gather
  await down(...c);
  await p.waitForTimeout(750);
  await p.screenshot({ path: `${out}/${tag}-2gather.png` });
  await p.waitForTimeout(250);
  await up();
  const sel = await get(() => __game.view.sel.size);
  T('hold gathers troops: ' + sel, sel >= 12);
  // tap to send
  await down(c[0] + 90, c[1] - 90);
  await up();
  await p.waitForTimeout(150);
  T('tap sends them', await get(() => __game.s.troops.some((t) => t.o === 0 && t.moving)));
  T(
    'and lets go of them',
    await get(
      () =>
        !__game.view.sel.size &&
        document.querySelector('#selChip').hidden &&
        !document.querySelector('#allBtn').hidden,
    ),
  );
  if (!touch) {
    const position = () => get(() => [__game.cam.x, __game.cam.y]);
    const [x, y] = await position();
    await p.keyboard.down('a');
    await p.keyboard.down('s');
    await p.waitForFunction(([x, y]) => __game.cam.x < x && __game.cam.y > y, [x, y], { timeout: 3000 });
    await p.keyboard.up('a');
    await p.keyboard.up('s');
    const [left, bottom] = await position();
    await get(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    const [stoppedX, stoppedY] = await position();
    T('releasing A and S stops the map', left === stoppedX && bottom === stoppedY);
    T(
      'panning leaves selection and speed alone',
      await get(() => !__game.view.sel.size && document.querySelector('#pace').hidden),
    );
    await p.keyboard.down('w');
    await p.keyboard.down('d');
    await p.waitForFunction(([x, y]) => __game.cam.x > x && __game.cam.y < y, [left, bottom], {
      timeout: 3000,
    });
    await p.keyboard.up('w');
    await p.keyboard.up('d');
    await p.keyboard.press('q');
    await p.keyboard.press('0');
    T(
      'Q selects troops and 0 slows the game',
      await get(
        () =>
          __game.view.sel.size > 0 &&
          document.querySelector('#speed [aria-pressed=true]').dataset.v === '0.5',
      ),
    );
    await p.keyboard.press('Escape');
    await p.keyboard.press('1');
  }
  // the same after Select all, but moving the map keeps them
  T(
    'Select all takes everyone',
    await get(() => {
      document.querySelector('#allBtn').click();
      return __game.view.sel.size === Sim.troopCount(__game.s, 0);
    }),
  ); // in one go, before another is trained
  // drag to pan
  const cx = await get(() => __game.cam.x);
  await down(box.width / 2, box.height / 2);
  for (let i = 1; i < 6; i++) await move(box.width / 2 - i * 12 * (cx < 800 ? 1 : -1), box.height / 2);
  await up();
  T('drag pans', Math.abs((await get(() => __game.cam.x)) - cx) > 20);
  T('pan keeps selection', (await get(() => __game.view.sel.size)) > 0);
  await p.waitForTimeout(1300); // the map coasts to a stop
  await down(box.width / 2, box.height / 2);
  await up();
  T('sending everyone lets go too', await get(() => !__game.view.sel.size && !!__game.view.goal));
  // place a barracks on the first legal spot that is on screen
  await get(() => {
    const b = __game.s.structs[0];
    __game.cam.x = b.x;
    __game.cam.y = b.y;
  });
  const spot = await get(() => {
    const s = __game.s;
    const b = s.structs[0];
    const c = __game.cam;
    for (let r = 60; r < 330; r += 12) {
      for (let a = 0; a < 6.28; a += 0.2) {
        const x = b.x + Math.cos(a) * r;
        const y = b.y + Math.sin(a) * r;
        const X = (x - c.x) * c.z + innerWidth / 2;
        const Y = (y - c.y) * c.z + innerHeight / 2;
        if (
          X > 40 &&
          X < innerWidth - 40 &&
          Y > 150 &&
          Y < innerHeight - 220 &&
          !Sim.blockedAt(s, 0, 'barracks', x, y)
        ) {
          return [X, Y];
        }
      }
    }
  });
  const tb = async (k) => {
    const b = await p.locator('#t-' + k).boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  const lift = touch ? 56 : 0;
  const t1 = await tb('barracks');
  await down(...t1);
  await move(t1[0], t1[1] - 30);
  await move(c[0], c[1] + lift);
  await p.waitForTimeout(80);
  T('building on the base is refused', await get(() => !!__game.view.ghost?.why));
  await p.screenshot({ path: `${out}/${tag}-3blocked.png` });
  await move(spot[0], spot[1] + lift);
  await p.waitForTimeout(60);
  await up();
  T(
    'barracks placed by dragging',
    await get(() => __game.s.structs.some((b) => b.k === 'barracks' && b.o === 0)),
  );
  // leaving the page pauses, and says so on return
  const leave = (hidden) =>
    p.evaluate((h) => {
      Object.defineProperty(document, 'hidden', { value: h, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  const shown = () => p.isVisible('#paused');
  await leave(true);
  await leave(false);
  T('coming back shows the paused popup', await shown());
  const t0 = await get(() => __game.s.t);
  await p.waitForTimeout(400);
  T('time stands still meanwhile', t0 === (await get(() => __game.s.t)));
  await p.screenshot({ path: `${out}/${tag}-paused.png` });
  await p.click('#unpause');
  await p.waitForTimeout(400);
  T('Resume carries on', !(await shown()) && (await get(() => __game.s.t)) > t0);
  T('the speeds start folded away', await p.isHidden('#speed'));
  await p.click('#moreBtn');
  await p.click('#speed button >> nth=0');
  T('the menu button shows the war is paused', await p.isVisible('#pace'));
  await leave(true);
  await leave(false);
  T('no popup if you had paused it yourself', !(await shown()));
  await p.click('#speed [data-v="0.5"]');
  const slow0 = await get(() => [__game.s.t, performance.now()]);
  await p.waitForTimeout(1500);
  const pass = await p.evaluate(([t, at]) => ((__game.s.t - t) / (performance.now() - at)) * 1000, slow0);
  T('slow runs the war at half speed: ' + pass.toFixed(2), pass > 0.35 && pass < 0.6);
  await leave(true);
  await leave(false);
  await p.click('#unpause');
  T(
    'slow is kept after a break',
    await get(() => document.querySelector('#speed [aria-pressed=true]').dataset.v === '0.5'),
  );
  await p.click('#moreBtn');
  await p.click('#speed [data-v="0"]');
  await p.keyboard.press('Escape');
  await get(() => document.activeElement.blur());
  await p.keyboard.press(' ');
  T(
    'space goes back to slow',
    await get(() => document.querySelector('#speed [aria-pressed=true]').dataset.v === '0.5'),
  );
  await p.click('#speed [data-v="1"]');
  T('and nothing at the usual speed', await p.isHidden('#pace'));
  await p.click('#moreBtn');
  // draw walls: tap the tray, then drag on the map
  const t2 = await tb('wall');
  touch ? await p.touchscreen.tap(...t2) : await p.mouse.click(...t2);
  const w0 = await get(() => __game.s.walls.filter((w) => w.o === 0).length);
  const z = await get(() => __game.cam.z);
  const line = await get(() => {
    const s = __game.s;
    const b = s.structs[0];
    const c = __game.cam;
    for (let r = 180; r < 330; r += 15) {
      for (let a = 0; a < 6.28; a += 0.15) {
        const x = b.x + Math.cos(a) * r;
        const y = b.y + Math.sin(a) * r;
        const L = (i) => ({ x1: x + i * 40, y1: y, x2: x + i * 40 + 40, y2: y });
        const X = (x - c.x) * c.z + innerWidth / 2;
        const Y = (y - c.y) * c.z + innerHeight / 2;
        if (
          X > 50 &&
          X + 135 * c.z < innerWidth - 50 &&
          /* nearer the edge the map scrolls along */ Y > 150 &&
          Y < innerHeight - 220 &&
          [0, 1, 2].every((i) => !Sim.wallBlockedAt(s, 0, L(i))) &&
          /* and nearer a wall the line joins it */ s.walls.every((w) =>
            [0, 126].every((d) => Sim.segDist(x + d, y, w.x1, w.y1, w.x2, w.y2) > 50),
          )
        ) {
          return [X, Y];
        }
      }
    }
  });
  if (line) {
    await down(...line);
    for (let i = 1; i <= 10; i++) await move(line[0] + i * 12.6 * z, line[1]);
    await p.waitForTimeout(60);
    await p.screenshot({ path: `${out}/${tag}-4walls.png` });
    await up();
    T('walls drawn', (await get(() => __game.s.walls.filter((w) => w.o === 0).length)) === w0 + 3);
    // one line, and the tray lets go, so the next press is for troops again
    const armed = () => get(() => document.querySelector('#t-wall').getAttribute('aria-pressed') === 'true');
    const count = () => get(() => __game.s.walls.filter((w) => w.o === 0).length);
    const arm = async () => {
      touch ? await p.touchscreen.tap(...t2) : await p.mouse.click(...t2);
      await p.waitForTimeout(60);
    };
    const pull = async (a, b) => {
      await down(...a);
      for (let i = 1; i <= 8; i++) await move(a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8);
      await up();
      await p.waitForTimeout(60);
    };
    const tap = async (x, y) => {
      await down(x, y);
      await up();
      await p.waitForTimeout(60);
    };
    await p.waitForTimeout(60);
    T('walls are put away after one line', !(await armed()));
    const w1 = await count();
    const c0 = await get(() => [__game.cam.x, __game.cam.y]);
    await pull(line, [line[0] + 60, line[1] + 60]);
    T('so the next drag moves the map', (await count()) === w1 && (await get(() => __game.cam.x)) !== c0[0]);
    await p.waitForTimeout(1300);
    await p.evaluate(([x, y]) => {
      __game.cam.x = x;
      __game.cam.y = y;
      __game.view.sel = new Set();
    }, c0);
    await arm();
    T('they can be taken up again', await armed());
    if (!touch) {
      await move(...line);
      await p.waitForTimeout(60);
      T('and show under the mouse', await get(() => __game.view.ghost?.plan.length === 1));
    }
    await p.click('#allBtn');
    await p.waitForTimeout(60);
    T('Select all puts them away', !(await armed()) && (await get(() => __game.view.sel.size > 0)));
    await arm();
    await tap(...line);
    T(
      'with troops selected, a tap sends them',
      !(await armed()) &&
        (await get(() => !__game.view.sel.size && !!__game.view.goal)) &&
        (await count()) === w1,
    );
    await get(() => {
      __game.cam.x = __game.s.structs[0].x;
      __game.cam.y = __game.s.structs[0].y;
    });
    await arm();
    const spare = await get(() => {
      const s = __game.s;
      const c = __game.cam;
      const on = (t) => [(t.x - c.x) * c.z + innerWidth / 2, (t.y - c.y) * c.z + innerHeight / 2];
      const t = s.troops
        .filter((t) => t.o === 0)
        .map(on)
        .find(([x, y]) => x > 50 && x < innerWidth - 50 && y > 150 && y < innerHeight - 220);
      return t;
    });
    await tap(...spare);
    T(
      'a tap on troops picks them up',
      !(await armed()) && (await get(() => __game.view.sel.size > 0)) && (await count()) === w1,
    );
    await get(() => {
      __game.view.sel = new Set();
    });
    const bare = await get(() => {
      const s = __game.s;
      const c = __game.cam;
      for (let y = 160; y < innerHeight - 230; y += 20) {
        for (let x = 60; x < innerWidth - 60; x += 20) {
          const X = (x - innerWidth / 2) / c.z + c.x;
          const Y = (y - innerHeight / 2) / c.z + c.y;
          if (s.troops.every((t) => Math.hypot(t.x - X, t.y - Y) > 90)) return [x, y];
        }
      }
    });
    await arm();
    await tap(...bare);
    T(
      'a tap on nothing says how walls are drawn',
      (await armed()) && /Drag to draw/.test(await p.textContent('#news')),
    );
    await p.screenshot({ path: `${out}/${tag}-4tap.png` });
    await arm();
    T('and the button puts them away', !(await armed()));
    await down(...t2);
    for (let i = 1; i <= 8; i++) {
      await move(t2[0] + ((bare[0] - t2[0]) * i) / 8, t2[1] + ((bare[1] - t2[1]) * i) / 8);
    }
    await up();
    await p.waitForTimeout(60);
    T('dragged out of the tray, they are put away too', !(await armed()));
  } else T('found room for walls', false);
  await p.keyboard.press('Escape');
  // the morning choice
  await get(() => {
    __game.s.t = 44.9;
  });
  await p.waitForSelector('#dawn:not([hidden])');
  await p.waitForTimeout(150);
  await p.screenshot({ path: `${out}/${tag}-5dawn.png` });
  const inv = await get(() => JSON.stringify(__game.s.players[0].inv));
  await p.click('#cards button >> nth=0');
  T('choice adds stock', inv !== (await get(() => JSON.stringify(__game.s.players[0].inv))));
  // a real mid-game: let the AI fight for me, then look. It stands still from then on, or my base, which nobody defends now, may fall before the test is done
  T(
    'a fought war that is still on',
    await get(() => {
      const s = __game.s;
      const was = JSON.stringify(s);
      let tries = 0;
      do {
        Object.assign(s, JSON.parse(was));
        s.rng = (s.rng + tries * 7919) >>> 0;
        s.players[0].ai = true;
        for (let i = 0; i < 30 * 45 * 3.4 && s.over === null && s.players[0].alive; i++) {
          Sim.step(s, 1 / 30);
          AI.step(s, 1 / 30);
        }
      } while ((s.over !== null || !s.players[0].alive) && ++tries < 8);
      s.players[0].ai = false;
      s.ev.length = 0;
      const fight = s.structs.find((b) => b.capBy >= 0) || s.structs[0];
      __game.cam.x = fight.x;
      __game.cam.y = fight.y;
      document.querySelector('#speed [data-v="0"]').click();
      return s.over === null && s.players[0].alive;
    }),
  );
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${out}/${tag}-6war.png` });
  // reload keeps the war
  const day = await get(() => {
    document.querySelector('#menuBtn').click();
    if (
      document.querySelector('#resume').className !== 'go' ||
      !/replaces/.test(document.querySelector('#setupSay').textContent)
    ) {
      throw Error('a war left behind comes first in the menu');
    }
    return document.querySelector('#resume').textContent;
  });
  await get(() => {
    for (const k of ['v1', 'prefs']) {
      localStorage.setItem('terminus.' + k, localStorage.getItem('skirmish.' + k));
      localStorage.removeItem('skirmish.' + k);
    }
  });
  /* as if saved under the old name */ await p.reload();
  await p.waitForTimeout(400);
  T(
    'old saves move to the new name',
    await get(
      () =>
        !!localStorage.getItem('skirmish.v1') &&
        !localStorage.getItem('terminus.v1') &&
        !localStorage.getItem('terminus.prefs'),
    ),
  );
  await get(() => {
    document.querySelector('#resume').click();
    document.querySelector('#speed [data-v="0"]').click();
  });
  T('resume after reload: ' + day, await get(() => __game.s.day >= 3));
  // winning
  await get(() => {
    const s = __game.s;
    const one = s.troops.find((t) => t.o === 0) || s.troops[0];
    /* I may have a base and nobody left */ for (const b of s.structs) {
      if (b.k === 'base' && b.o !== 0) {
        b.cap = 0.999;
        b.capBy = 0;
        for (let i = 0; i < 8; i++) {
          s.troops.push({
            ...one,
            o: 0,
            id: s.next++,
            x: b.x + i,
            y: b.y,
            px: b.x,
            py: b.y,
            tx: b.x,
            ty: b.y,
          });
        }
      }
    }
    s.troops = s.troops.filter((t) => t.o === 0);
    document.querySelector('#speed [data-v="1"]').click();
  });
  await p.waitForSelector('#end:not([hidden])', { timeout: 5000 }).catch(async (e) => {
    throw new Error(
      tag +
        ' no win: ' +
        errs.join(';') +
        ' ' +
        (await get(() => {
          const s = __game.s;
          return JSON.stringify({
            t: s.t,
            over: s.over,
            alive: s.players.map((p) => p.alive),
            n: s.players.map((p) => Sim.troopCount(s, p.id)),
            offer: s.players[0].offer,
            dawn: !document.querySelector('#dawn').hidden,
            menu: !document.querySelector('#menu').hidden,
            hidden: document.hidden,
            speed: document.querySelector('#speed [aria-pressed=true]')?.dataset.v,
            bases: s.structs.filter((b) => b.k === 'base').map((b) => [b.o, b.capBy, b.cap]),
          });
        })),
    );
  });
  await p.waitForTimeout(150);
  T('win screen', /Last colour/.test(await p.textContent('#endTitle')));
  T(
    'and the rank',
    await get(() => document.querySelector('#rank').textContent === `1st of ${__game.s.players.length}`),
  );
  await p.screenshot({ path: `${out}/${tag}-7end.png` });
  T('sound is set to play on a silenced iPhone', await get(() => navigator.audioSession.type === 'playback'));
  T('no sideways scroll', await get(() => document.documentElement.scrollWidth <= innerWidth));
  T('no script errors ' + errs.join('; '), !errs.length);
}
browse((b) => [
  run(b, 'desk', DESK),
  run(b, 'phone', PHONE, true),
  run(b, 'night', { viewport: { width: 740, height: 700 }, colorScheme: 'dark' }),
]);
