// @ts-nocheck
// Plays the practice map start to finish with real input, then everything a learner can get wrong. The first war has a test of its own, first.
// Whether its fights always end is test/unit/practice-map.test.ts.
import { DESK, PHONE, expect, hand, inSight, onScreen, test, threeLines } from '../support/game-page.ts';

// Music has to wait for a touch here, as it does in a browser of somebody's own.
test.use({ launchOptions: { args: ['--autoplay-policy=user-gesture-required'] } });

async function practise({ open, picture }, opts, touch) {
  const { p, errs } = await open(opts);
  await p.goto('/');
  await p.waitForTimeout(500);
  await p.evaluate(() => {
    localStorage.setItem('skirmish.v1', JSON.stringify({ keep: 1, s: { day: 6 } }));
    localStorage.setItem('skirmish.prefs', JSON.stringify({ learnt: 1, tips: 4, wars: 0 }));
  });
  await p.reload();
  await p.waitForTimeout(500);
  expect.soft(await p.textContent('#learn b'), 'the menu offers practice').toBe('Practice tactics');
  expect.soft(await inSight(p), 'every menu button is on screen').toBeTruthy();
  await picture(p, 'menu');
  await p.click('#learn');
  const { down, move, up } = await hand(p, touch);
  const at = (x, y) => onScreen(p, x, y);
  const reach = async (id, ms = 6000) => {
    expect
      .soft(
        await p
          .waitForFunction((id) => document.querySelector('#route').dataset.step === id, id, {
            timeout: ms,
            polling: 50,
          })
          .then(
            () => true,
            () => false,
          ),
        'reaches ' + id,
      )
      .toBeTruthy();
    await p.waitForTimeout(900);
    await picture(p, id);
    expect.soft(await threeLines(p), id + ' says it in three lines').toBeTruthy();
  };
  const mark = () =>
    p.evaluate(() => {
      const m = __game.view.marks[0];
      return m.at || m.line;
    });
  const tap = async (x, y) => {
    await down(x, y);
    await up();
  };
  const box = async (q) => {
    const r = await p.locator(q).boundingBox();
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  const clear = async (n, x, y) =>
    expect
      .soft(
        await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'map', [x, y]),
        n + ' is not hidden behind a control',
      )
      .toBeTruthy();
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
  const shot = (n) => picture(p, n);
  const L = touch ? 56 : 0;
  const spin = async (rounds) => {
    const id = await p.evaluate(() => document.querySelector('#route').dataset.step);
    const v = p.viewportSize(); // the dice roll by themselves, and tapping changes nothing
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
      expect
        .soft(
          await p.evaluate(
            ([n, was]) => {
              const d = __game.view.duel;
              return (
                d.n === n &&
                d.t - was < 1.5 &&
                !/tap/i.test(document.querySelector('#lessonText').textContent)
              );
            },
            [i, was],
          ),
          id + ' ignores a tap',
        )
        .toBeTruthy();
      expect.soft(await till(i, 9.4), `${id} rolls by itself, round ${i + 1}`).toBeTruthy();
      await shot('roll-' + id + (i + 1));
      expect.soft(await threeLines(p), id + ' says what came of it in three lines').toBeTruthy();
    }
  };
  await reach('charge');
  expect
    .soft(
      await p.evaluate(() => {
        const s = __game.s;
        const n = (k) => s.structs.filter((b) => b.o === 0 && b.k === k).length;
        return n('barracks') === 2 && n('castle') === 1 && s.day === 1;
      }),
      'the basics are in place',
    )
    .toBeTruthy();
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
  expect
    .soft(
      await p.evaluate(() => __game.s.walls.filter((w) => w.o === 1).length < 20),
      'the airstrike breached the wall',
    )
    .toBeTruthy();
  await rush('forest');
  await p.evaluate(() => {
    const s = __game.s;
    s.t = (s.day + 1) * 45 - 0.3;
  });
  await p.waitForTimeout(900);
  expect
    .soft(
      await p.evaluate(() => __game.s.day > 1 && document.querySelector('#dawn').hidden),
      'later mornings do not interrupt',
    )
    .toBeTruthy();
  await p
    .waitForFunction(() => __game.s.lured, null, { timeout: 40000 })
    .catch(() => expect.soft(false, 'troops reach the forest').toBeTruthy());
  await p.waitForTimeout(3500);
  await shot('14ambush');
  await reach('slope', 40000);
  await spin(2);
  await reach('hill', 12000);
  await rush('hill');
  await reach('uphill', 40000);
  expect
    .soft(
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
      'they fight uphill',
    )
    .toBeTruthy();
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
    .catch(() => expect.soft(false, 'the siege crate opens').toBeTruthy());
  await reach('take', 40000);
  expect
    .soft(
      await p.evaluate(() => document.querySelector('#lessonSkip').hidden),
      'the last step cannot be skipped',
    )
    .toBeTruthy();
  await rush('rival base');
  await p.waitForTimeout(8000);
  await shot('17fight');
  await p.waitForSelector('#end:not([hidden])', { timeout: 60000 });
  await p.waitForTimeout(500);
  expect.soft(await p.textContent('#endTitle'), 'ends ready').toMatch(/ready/);
  await shot('end');
  expect
    .soft(
      await p.evaluate(() => JSON.parse(localStorage.getItem('skirmish.v1'))?.keep === 1),
      'a saved war is untouched',
    )
    .toBeTruthy();
  expect
    .soft(await p.evaluate(() => Music.state === 'running' && Music.steps > 100), 'music is running')
    .toBeTruthy();
  await p.evaluate(() => document.querySelector('#again').click());
  await p.waitForTimeout(200);
  expect
    .soft(
      await p.evaluate(
        () =>
          document.querySelector('#lesson').hidden &&
          __game.s.players.length === 2 &&
          JSON.parse(localStorage.getItem('skirmish.prefs')).level === 'easy',
      ),
      'the first real war is an easy one',
    )
    .toBeTruthy();
  await p.click('#moreBtn');
  await p.click('.pill.snd');
  await p.waitForTimeout(200);
  expect.soft(await p.evaluate(() => Music.state === 'suspended'), 'sound button silences it').toBeTruthy();
  expect.soft(errs, 'no script errors').toEqual([]);
}

test('from start to finish, with a mouse', ({ open, picture }) => practise({ open, picture }, DESK));
test('from start to finish, on a phone', ({ open, picture }) => practise({ open, picture }, PHONE, true));

// Learners who do something else: each in a test, and so a browser, of their own.
function learner(what, play, prefs = { learnt: 1, tips: 4, wars: 1 }) {
  test(`a learner who ${what}`, async ({ open, picture }) => {
    const { p, errs } = await open(DESK);
    await p.addInitScript(
      (x) =>
        localStorage.getItem('skirmish.prefs') || localStorage.setItem('skirmish.prefs', JSON.stringify(x)),
      prefs,
    );
    await p.goto('/');
    await p.waitForTimeout(500);
    const says = async (re) => {
      let x;
      for (let i = 0; !re.test((x = await p.textContent('#lessonText'))) && i < 30; i++) {
        await p.waitForTimeout(50);
      }
      expect.soft(re.test(x), `is told: ${x}`).toBeTruthy();
    };
    const mark = async () => onScreen(p, ...(await p.evaluate(() => __game.view.marks[0].at)));
    await play(p, { says, mark, picture });
    expect.soft(errs, 'no script errors').toEqual([]);
  });
}
const skip = (p) => p.click('#lessonSkip');
const learn = async (p) => {
  await p.click('#learn');
  await p.waitForTimeout(900);
};
const pace = async (p, v) => {
  await p.click('#moreBtn');
  await p.click(`#speed [data-v="${v}"]`);
  await p.click('#moreBtn');
}; // unfold, choose, fold away again

learner('slips', async (p, { says }) => {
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
});

learner('reads slowly', async (p, { says, mark, picture }) => {
  const step = () => p.evaluate(() => document.querySelector('#route').dataset.step);
  const win = () =>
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
  expect
    .soft(
      (await step()) === 'charge' &&
        /^See the tails/.test(await p.textContent('#lessonText')) &&
        (await p.textContent('#lessonSkip')) === 'Next',
      'an explanation outlasts the fight it is about',
    )
    .toBeTruthy();
  await picture(p, 'reader');
  await p.waitForTimeout(5500);
  expect
    .soft(
      (await step()) === 'crown' && (await p.textContent('#lessonSkip')) === 'Skip step',
      'and then makes way for the next step',
    )
    .toBeTruthy();
  await p.click('#moreBtn');
  await p.click('#menuBtn');
  await p.click('#relearn');
  await p.waitForTimeout(900);
  await send();
  await p.waitForTimeout(500);
  await skip(p);
  expect.soft(await step(), 'or sooner, for a fast reader').toBe('crown');
});

learner('rushes', async (p, { mark }) => {
  await learn(p);
  const t0 = await p.evaluate(() => __game.s.t);
  await p.waitForTimeout(3000);
  expect
    .soft(await p.evaluate((t) => __game.s.t - t < 0.1, t0), 'the war stands still until the learner acts')
    .toBeTruthy();
  await p.click('#allBtn');
  await p.waitForTimeout(200);
  await p.mouse.click(...(await mark()));
  await p.waitForTimeout(500);
  expect.soft(await p.evaluate((t) => __game.s.t - t > 0.2, t0), 'and goes on once they do').toBeTruthy();
  await p.evaluate(() => {
    const s = __game.s;
    const r = s.structs.find((b) => b.k === 'base' && b.o === 1);
    Sim.apply(s, 0, ['go', r.x, r.y, '*']);
  });
  await pace(p, 2.5);
  await p.waitForTimeout(32000);
  expect
    .soft(
      await p.evaluate(() => document.querySelector('#end').hidden && __game.s.over === null),
      'storming the rival base does not end the lesson',
    )
    .toBeTruthy();
});

learner('skips every step', async (p) => {
  await learn(p);
  for (let i = 0; i < 11; i++) {
    await p.waitForTimeout(120);
    await skip(p);
  }
  await p.waitForTimeout(400);
  expect
    .soft(
      /Now win/.test(await p.textContent('#lessonText')) && (await p.isHidden('#lessonSkip')),
      'skipping it all reaches the last step',
    )
    .toBeTruthy();
  await p.click('#moreBtn');
  await p.click('#menuBtn');
});

learner('leaves and returns', async (p, { says, picture }) => {
  const step = () => p.evaluate(() => document.querySelector('#route').dataset.step);
  const leave = async (reload) => {
    await p.click('#moreBtn');
    await p.click('#menuBtn');
    if (reload) {
      await p.reload();
      await p.waitForTimeout(400);
    }
  };
  await p.click('#learn');
  expect.soft(await p.isHidden('#menuBtn'), 'the menu and sound start folded away').toBeTruthy();
  await p.click('#moreBtn');
  expect.soft(await p.isVisible('#menuBtn'), 'and unfold').toBeTruthy();
  await p.mouse.click(300, 700);
  expect.soft(await p.isHidden('#menuBtn'), 'and a touch elsewhere folds them').toBeTruthy();
  await leave();
  expect.soft(await p.isHidden('#relearn'), 'nothing to resume before the first step is done').toBeTruthy();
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
      if (id === 'crown') await picture(p, 'return-menu');
      await p.evaluate(() => {
        document.querySelector('#learn').click();
        document.querySelector('[data-v="0"]').click();
      });
      await p.waitForTimeout(100);
      expect
        .soft((await step()) === id && (await count()) === was, `comes back to ${id} as it was`)
        .toBeTruthy();
    }
    await pace(p, 1);
    if (id === 'slope') {
      await p.waitForTimeout(2000);
      await leave(true);
      await p.click('#learn');
      await p.waitForTimeout(400);
      expect
        .soft(await p.evaluate(() => __game.s.duel.t >= 0 && __game.s.duel.t < 2), 'the round starts over')
        .toBeTruthy();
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
  expect.soft(await step(), 'or starts over from the first step').toBe('charge');
});

learner(
  'is out in a real war, and meets new things',
  async (p, { picture }) => {
    await p.evaluate(() =>
      __game.begin(Sim.create({ players: 2, seed: 42, shape: 'plains', climate: 'meadow' }), 'easy'),
    );
    const told = async (k, re) =>
      expect
        .soft(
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
          `meeting a ${k} explains it`,
        )
        .toBeTruthy();
    await p.evaluate(() => {
      const s = __game.s;
      const t = s.troops.filter((t) => t.o === 0);
      const put = (t, x, y) => {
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
      if (!i) await picture(p, 'note');
    }
    expect.soft(got.length, 'forest, hill and river are each explained when met').toBe(3);
    await p.evaluate(() => {
      __game.s.nextDrop = __game.s.t;
    });
    await told('crate', '^A supply crate');
    await p.click('#hintX');
    expect
      .soft(
        await p.evaluate(
          () =>
            document.querySelector('#hint').hidden &&
            JSON.parse(localStorage.getItem('skirmish.prefs')).seen.length === 16,
        ),
        'and hiding tips hides them for good',
      )
      .toBeTruthy();
  },
  { tips: 4, learnt: 1, wars: 1 },
);

learner(
  'has nothing left to learn',
  async (p) => {
    expect
      .soft(
        await p.evaluate(
          () =>
            document.querySelector('#campaignBtn').className === 'go' &&
            document.querySelector('#learn').parentNode.id === 'links',
        ),
        'keeps their menu',
      )
      .toBeTruthy();
  },
  { tips: 99, rivals: 5, level: 'hard', learnt: 2 },
);
