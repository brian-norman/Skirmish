// Plays the practice map start to finish with real input, then everything a learner can get wrong. The first war has a test of its own, first.js.
// node test/lesson.js [screenshot dir] [part]     part: only one of fights, desk, phone, wrong
const { DESK, PHONE, ok, browse, open, hand, onScreen, threeLines, inSight } = require('./page.js'),
  out = process.argv[2] || '.',
  only = process.argv[3],
  part = (n) => !only || only === n;
async function run(b, tag, opts, touch) {
  const { ctx, p, errs, T } = await open(b, tag, opts);
  await p.goto('/');
  await p.waitForTimeout(500);
  await p.evaluate(() => {
    localStorage.setItem('skirmish.v1', JSON.stringify({ keep: 1, s: { day: 6 } }));
    localStorage.setItem('skirmish.prefs', JSON.stringify({ learnt: 1, tips: 4, wars: 0 }));
  });
  await p.reload();
  await p.waitForTimeout(500);
  T('the menu offers practice', (await p.textContent('#learn b')) === 'Practice tactics');
  T('every menu button is on screen', await inSight(p));
  await p.screenshot({ path: `${out}/L-${tag}-menu.png` });
  await p.click('#learn');
  const { down, move, up } = await hand(p, touch),
    at = (x, y) => onScreen(p, x, y);
  const reach = async (id, ms = 6000) => {
    T(
      'reaches ' + id,
      await p
        .waitForFunction((id) => document.querySelector('#route').dataset.step === id, id, {
          timeout: ms,
          polling: 50,
        })
        .then(
          () => true,
          () => false,
        ),
    );
    await p.waitForTimeout(900);
    await p.screenshot({ path: `${out}/L-${tag}-${id}.png` });
    T(id + ' says it in three lines', await threeLines(p));
  };
  const mark = () =>
    p.evaluate(() => {
      const m = __game.view.marks[0];
      return m.at || m.line;
    });
  const tap = async (x, y) => {
      await down(x, y);
      await up();
    },
    box = async (q) => {
      const r = await p.locator(q).boundingBox();
      return [r.x + r.width / 2, r.y + r.height / 2];
    };
  const clear = async (n, x, y) =>
    T(
      n + ' is not hidden behind a control',
      await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'map', [x, y]),
    );
  const pull = async (k, name) => {
    const c = await at(...(await mark()));
    await clear(name, ...c);
    const t = await box('#t-' + k);
    await down(...t);
    await move(t[0], t[1] - 40);
    await move(c[0], c[1] + L);
    await p.waitForTimeout(60);
    await up();
  };
  const rush = async (name) => {
    await p.click('#allBtn');
    await p.waitForTimeout(150);
    const c = await at(...(await mark()));
    await clear(name, ...c);
    await tap(...c);
  };
  const shot = (n) => p.screenshot({ path: `${out}/L-${tag}-${n}.png` }),
    L = touch ? 56 : 0;
  const spin = async (rounds) => {
    const id = await p.evaluate(() => document.querySelector('#route').dataset.step),
      v = p.viewportSize(); // the dice roll by themselves, and tapping changes nothing
    for (let i = 0; i < rounds; i++) {
      const till = (n, t) =>
        p
          .waitForFunction(([n, t]) => __game.view.duel?.n === n && __game.view.duel.t >= t, [n, t], {
            timeout: 15000,
            polling: 50,
          })
          .then(
            () => true,
            () => false,
          );
      await till(i, 0.5);
      await shot('meet-' + id + (i + 1));
      const was = await p.evaluate(() => __game.view.duel.t);
      await tap(v.width / 2, v.height * 0.4);
      T(
        id + ' ignores a tap',
        await p.evaluate(
          ([n, was]) => {
            const d = __game.view.duel;
            return (
              d.n === n && d.t - was < 1.5 && !/tap/i.test(document.querySelector('#lessonText').textContent)
            );
          },
          [i, was],
        ),
      );
      T(`${id} rolls by itself, round ${i + 1}`, await till(i, 9.4));
      await shot('roll-' + id + (i + 1));
      T(id + ' says what came of it in three lines', await threeLines(p));
    }
  };
  await reach('charge');
  T(
    'the basics are in place',
    await p.evaluate(() => {
      const s = __game.s,
        n = (k) => s.structs.filter((b) => b.o === 0 && b.k === k).length;
      return n('barracks') === 2 && n('castle') === 1 && s.day === 1;
    }),
  );
  await rush('camp');
  await p.waitForTimeout(1500);
  await shot('10charge');
  await reach('crown', 30000);
  if (await p.evaluate(() => __game.view.marks.length)) await rush('crowned barracks');
  await p.waitForTimeout(2500);
  await shot('11crown');
  await reach('crate', 40000);
  await rush('crate');
  await p.waitForTimeout(11000);
  await shot('12hold');
  await reach('strike', 30000);
  await pull('strike', 'wall');
  await p.waitForTimeout(1000);
  await shot('13aim');
  await reach('wood');
  T(
    'the airstrike breached the wall',
    await p.evaluate(() => __game.s.walls.filter((w) => w.o === 1).length < 20),
  );
  await rush('forest');
  await p.evaluate(() => {
    const s = __game.s;
    s.t = (s.day + 1) * 45 - 0.3;
  });
  await p.waitForTimeout(900);
  T(
    'later mornings do not interrupt',
    await p.evaluate(() => __game.s.day > 1 && document.querySelector('#dawn').hidden),
  );
  await p
    .waitForFunction(() => __game.s.lured, null, { timeout: 40000 })
    .catch(() => T('troops reach the forest', false));
  await p.waitForTimeout(3500);
  await shot('14ambush');
  await reach('slope', 40000);
  await spin(2);
  await reach('hill', 12000);
  await rush('hill');
  await reach('uphill', 40000);
  T(
    'they fight uphill',
    await p
      .waitForFunction(
        () => /fighting uphill/.test(document.querySelector('#lessonText').textContent),
        null,
        { timeout: 15000 },
      )
      .then(
        () => true,
        () => false,
      ),
  );
  await p.waitForTimeout(700);
  await shot('uphill-fight');
  await reach('bridge', 40000);
  await rush('far bank');
  await p.waitForTimeout(6000);
  await shot('16bridge');
  await reach('lake', 40000);
  await rush('far shore');
  await p.waitForTimeout(3000);
  await shot('16lake');
  await reach('siege', 40000);
  await rush('siege crate');
  await p.waitForTimeout(9000);
  await shot('16siege');
  await p
    .waitForFunction(() => Sim.sieging(__game.s, 0), null, { timeout: 40000 })
    .catch(() => T('the siege crate opens', false));
  await reach('take', 40000);
  T('the last step cannot be skipped', await p.evaluate(() => document.querySelector('#lessonSkip').hidden));
  await rush('rival base');
  await p.waitForTimeout(8000);
  await shot('17fight');
  await p.waitForSelector('#end:not([hidden])', { timeout: 60000 });
  await p.waitForTimeout(500);
  T('ends ready', /ready/.test(await p.textContent('#endTitle')));
  await shot('end');
  T(
    'a saved war is untouched',
    await p.evaluate(() => JSON.parse(localStorage.getItem('skirmish.v1'))?.keep === 1),
  );
  T('music is running', await p.evaluate(() => Music.state === 'running' && Music.steps > 100));
  await p.evaluate(() => document.querySelector('#again').click());
  await p.waitForTimeout(200);
  T(
    'the first real war is an easy one',
    await p.evaluate(
      () =>
        document.querySelector('#lesson').hidden &&
        __game.s.players.length === 2 &&
        JSON.parse(localStorage.getItem('skirmish.prefs')).level === 'easy',
    ),
  );
  await p.click('#moreBtn');
  await p.click('.pill.snd');
  await p.waitForTimeout(200);
  T('sound button silences it', await p.evaluate(() => Music.state === 'suspended'));
  T('no script errors ' + errs, !errs.length);
  await ctx.close();
}
// Learners who do something else: each in a browser of their own.
async function wrong(b) {
  const go = async (tag, f, prefs) => {
    const { ctx, p, errs, T } = await open(b, tag, DESK);
    await p.addInitScript(
      (x) =>
        localStorage.getItem('skirmish.prefs') || localStorage.setItem('skirmish.prefs', JSON.stringify(x)),
      prefs || { learnt: 1, tips: 4, wars: 1 },
    );
    await p.goto('/');
    await p.waitForTimeout(500);
    const says = async (re) => {
      let x;
      for (let i = 0; !re.test((x = await p.textContent('#lessonText'))) && i < 30; i++)
        await p.waitForTimeout(50);
      T(`is told: ${x}`, re.test(x));
    };
    const mark = async () => onScreen(p, ...(await p.evaluate(() => __game.view.marks[0].at)));
    try {
      await f(p, T, says, mark);
    } catch (e) {
      T(e.message.slice(0, 300), false);
    }
    T('no script errors ' + errs, !errs.length);
    await ctx.close();
  };
  const skip = (p) => p.click('#lessonSkip'),
    learn = async (p) => {
      await p.click('#learn');
      await p.waitForTimeout(900);
    };
  const pace = async (p, v) => {
    await p.click('#moreBtn');
    await p.click(`#speed [data-v="${v}"]`);
    await p.click('#moreBtn');
  }; // unfold, choose, fold away again
  await Promise.all([
    go('slips', async (p, T, says) => {
      await learn(p);
      const c = [640, 330];
      await p.mouse.click(...c);
      await says(/^Nearly/);
      await p.click('#allBtn');
      await p.waitForTimeout(300);
      await p.mouse.click(...c, { button: 'right' });
      await says(/^You let your troops go/);
      await pace(p, 0);
      await says(/^Paused/);
    }),
    go('reader', async (p, T, says, mark) => {
      const step = () => p.evaluate(() => document.querySelector('#route').dataset.step),
        win = () =>
          p.evaluate(() => {
            const s = __game.s;
            s.troops = s.troops.filter(
              (t) =>
                t.o === 0 ||
                Math.hypot(
                  t.x - s.structs.find((b) => b.k === 'base' && b.o === 1).x,
                  t.y - s.structs.find((b) => b.k === 'base' && b.o === 1).y,
                ) < 150,
            );
          });
      const send = async () => {
        await p.click('#allBtn');
        await p.waitForTimeout(200);
        await p.mouse.click(...(await mark()));
        await says(/^See the tails/);
        await win();
      };
      await learn(p);
      await send();
      await p.waitForTimeout(4000);
      T(
        'an explanation outlasts the fight it is about',
        (await step()) === 'charge' &&
          /^See the tails/.test(await p.textContent('#lessonText')) &&
          (await p.textContent('#lessonSkip')) === 'Next',
      );
      await p.screenshot({ path: `${out}/L-reader.png` });
      await p.waitForTimeout(5500);
      T(
        'and then makes way for the next step',
        (await step()) === 'crown' && (await p.textContent('#lessonSkip')) === 'Skip step',
      );
      await p.click('#moreBtn');
      await p.click('#menuBtn');
      await p.click('#relearn');
      await p.waitForTimeout(900);
      await send();
      await p.waitForTimeout(500);
      await skip(p);
      T('or sooner, for a fast reader', (await step()) === 'crown');
    }),
    go('rusher', async (p, T, says, mark) => {
      await learn(p);
      const t0 = await p.evaluate(() => __game.s.t);
      await p.waitForTimeout(3000);
      T('the war stands still until the learner acts', await p.evaluate((t) => __game.s.t - t < 0.1, t0));
      await p.click('#allBtn');
      await p.waitForTimeout(200);
      await p.mouse.click(...(await mark()));
      await p.waitForTimeout(500);
      T('and goes on once they do', await p.evaluate((t) => __game.s.t - t > 0.2, t0));
      await p.evaluate(() => {
        const s = __game.s,
          r = s.structs.find((b) => b.k === 'base' && b.o === 1);
        Sim.apply(s, 0, ['go', r.x, r.y, '*']);
      });
      await pace(p, 2.5);
      await p.waitForTimeout(32000);
      T(
        'storming the rival base does not end the lesson',
        await p.evaluate(() => document.querySelector('#end').hidden && __game.s.over === null),
      );
    }),
    go('skipper', async (p, T) => {
      await learn(p);
      for (let i = 0; i < 11; i++) {
        await p.waitForTimeout(120);
        await skip(p);
      }
      await p.waitForTimeout(400);
      T(
        'skipping it all reaches the last step',
        /Now win/.test(await p.textContent('#lessonText')) && (await p.isHidden('#lessonSkip')),
      );
      await p.click('#moreBtn');
      await p.click('#menuBtn');
    }),
    go('returner', async (p, T, says) => {
      const step = () => p.evaluate(() => document.querySelector('#route').dataset.step),
        leave = async (reload) => {
          await p.click('#moreBtn');
          await p.click('#menuBtn');
          if (reload) {
            await p.reload();
            await p.waitForTimeout(400);
          }
        };
      await p.click('#learn');
      T('the menu and sound start folded away', await p.isHidden('#menuBtn'));
      await p.click('#moreBtn');
      T('and unfold', await p.isVisible('#menuBtn'));
      await p.mouse.click(300, 700);
      T('and a touch elsewhere folds them', await p.isHidden('#menuBtn'));
      await leave();
      T('nothing to resume before the first step is done', await p.isHidden('#relearn'));
      await p.click('#learn');
      await p.waitForTimeout(300);
      for (const id of await p.evaluate(() => Lesson.STEPS.map((q) => q.id))) {
        const count = () =>
          p.evaluate(() => [__game.s.troops.length, __game.s.structs.length, __game.s.walls.length].join());
        await pace(p, 0);
        await p.waitForTimeout(100);
        const was = await count();
        if (id !== 'charge') {
          await leave(true);
          if (id === 'crown') await p.screenshot({ path: `${out}/L-return-menu.png` });
          await p.evaluate(() => {
            document.querySelector('#learn').click();
            document.querySelector('[data-v="0"]').click();
          });
          await p.waitForTimeout(100);
          T(`comes back to ${id} as it was`, (await step()) === id && (await count()) === was);
        }
        await pace(p, 1);
        if (id === 'slope') {
          await p.waitForTimeout(2000);
          await leave(true);
          await p.click('#learn');
          await p.waitForTimeout(400);
          T('the round starts over', await p.evaluate(() => __game.s.duel.t >= 0 && __game.s.duel.t < 2));
          await p.waitForTimeout(9300);
          await says(/^Your best die/);
        }
        if (id !== 'take') {
          await p.waitForTimeout(100);
          await skip(p);
          await p.waitForTimeout(150);
        }
      }
      await leave();
      await p.click('#relearn');
      await p.waitForTimeout(300);
      T('or starts over from the first step', (await step()) === 'charge');
    }),
    go(
      'explorer',
      async (p, T) => {
        await p.evaluate(() =>
          __game.begin(Sim.create({ players: 2, seed: 42, shape: 'plains', climate: 'meadow' }), 'easy'),
        );
        const told = async (k, re) =>
          T(
            `meeting a ${k} explains it`,
            await p
              .waitForFunction(
                (r) =>
                  !document.querySelector('#hint').hidden &&
                  new RegExp(r).test(document.querySelector('#hintText').textContent),
                re,
                { timeout: 26000 },
              )
              .then(
                () => true,
                () => false,
              ),
          );
        await p.evaluate(() => {
          const s = __game.s,
            t = s.troops.filter((t) => t.o === 0),
            put = (t, x, y) => {
              t.x = t.px = t.tx = x;
              t.y = t.py = t.ty = y;
            };
          s.nextDrop = 1e9;
          put(t[0], ...s.woods[0]);
          put(t[1], ...s.hills[0]);
          put(t[2], ...s.bridges[0]);
        });
        const got = [];
        for (let i = 0; i < 3; i++) {
          await p.waitForFunction(
            (g) => {
              const x = document.querySelector('#hintText').textContent;
              return /^(Forest|Hill|River)/.test(x) && !g.includes(x);
            },
            got,
            { timeout: 16000 },
          );
          got.push(await p.textContent('#hintText'));
          if (!i) await p.screenshot({ path: `${out}/L-note.png` });
        }
        T('forest, hill and river are each explained when met', got.length === 3);
        await p.evaluate(() => {
          __game.s.nextDrop = __game.s.t;
        });
        await told('crate', '^A supply crate');
        await p.click('#hintX');
        T(
          'and hiding tips hides them for good',
          await p.evaluate(
            () =>
              document.querySelector('#hint').hidden &&
              JSON.parse(localStorage.getItem('skirmish.prefs')).seen.length === 16,
          ),
        );
      },
      { tips: 4, learnt: 1, wars: 1 },
    ),
    go(
      'veteran',
      async (p, T) => {
        T(
          'keeps their menu',
          await p.evaluate(
            () =>
              document.querySelector('#campaignBtn').className === 'go' &&
              document.querySelector('#learn').parentNode.id === 'links',
          ),
        );
      },
      { tips: 99, rivals: 5, level: 'hard', learnt: 2 },
    ),
  ]);
}
// The fights in the lesson are left to the dice, so play them often: each must end, however they fall.
function fights() {
  globalThis.self = globalThis;
  globalThis.Sim = require('../public/sim.js');
  (0, eval)(require('fs').readFileSync(require('path').join(__dirname, '../public/tutorial.js'), 'utf8'));
  const { Lesson, Sim } = globalThis;
  for (const portrait of [true, false])
    for (const id of ['charge', 'wood', 'uphill']) {
      let stuck = 0,
        sum = 0;
      const N = 60,
        i = Lesson.STEPS.findIndex((q) => q.id === id),
        st = Lesson.STEPS[i];
      for (let k = 0; k < N; k++) {
        const s = Sim.fit(Lesson.build(portrait, [0, 1])),
          e = { s, sel: 0 },
          run = () => {
            s.ev.length = 0;
            s.players[0].offer = null;
            Lesson.care(s, i);
            Sim.step(s, 1 / 30);
          };
        s.rng = k * 7919 + 1;
        for (const q of Lesson.STEPS.slice(0, i)) {
          q.enter?.(s);
          q.skip?.(s);
        }
        for (let j = 0; j < 30; j++) run();
        st.enter(s);
        if (id !== 'uphill') Sim.apply(s, 0, ['go', ...st.mark(e)[0].at, '*']);
        let n = 0;
        for (; n < 90 * 30 && !st.done(e); n++) {
          st.tick?.(s, e);
          run();
        }
        stuck += n >= 90 * 30;
        sum += n / 30;
      }
      ok(
        portrait ? 'phone' : 'desk',
        `${id} always ends: ${N - stuck} of ${N}, ${(sum / N).toFixed(0)} s on average`,
        !stuck,
      );
    }
}
if (part('fights')) fights();
if (only !== 'fights')
  browse(
    (b) => [
      part('desk') && run(b, 'desk', DESK),
      part('phone') && run(b, 'phone', PHONE, true),
      part('wrong') && wrong(b),
    ],
    { args: ['--autoplay-policy=user-gesture-required'] },
  );
