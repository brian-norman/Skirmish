// @ts-nocheck
// The campaign in a real browser: the story from the first mission to the last, saving, winning, losing.
// Whether the missions can be won by playing is test/wars/missions.test.ts.
import { DESK, PHONE, expect, test } from '../support/game-page.ts';

// Everybody of yours beside player 1's base, which is about to fall
const last = () => {
  const s = __game.s;
  const q = s.structs.find((b) => b.o === 1 && b.k === 'base');
  s.troops = s.troops.filter((t) => t.o === 0);
  s.troops.forEach((t, i) => {
    t.x = t.px = t.tx = q.x + 40 + (i % 4) * 9;
    t.y = t.py = t.ty = q.y + (i >> 2) * 9;
    t.moving = false;
  });
  q.capBy = 0;
  q.cap = 0.98;
};
const yours = (...list) =>
  `(() => { for (const [x, y] of ${JSON.stringify(list)}) __game.s.structs.find(b => b.x === x && b.y === y).o = 0; })()`;
// How each mission is moments from being won
const WIN = {
  crates: () => {
    const s = __game.s;
    const d = s.drops[0];
    s.players[0].opened = 6;
    d.at = s.t;
    s.troops = s.troops.filter((t) => t.o === 0);
    s.troops.forEach((t, i) => {
      t.x = t.px = t.tx = d.x + (i % 4) * 11;
      t.y = t.py = t.ty = d.y + (i >> 2) * 11;
      t.moving = false;
    });
    d.capBy = 0;
    d.cap = 0.9;
  },
  posts: () => {
    const s = __game.s;
    s.day = 4;
    s.t = 5 * 45 - 0.4;
  },
  tea: () => {
    const M = __game.s.mission;
    M.leg = 4;
  },
  stones: () => {
    __game.s.mission.stone = 8;
  },
  parcels: () => {
    __game.s.players[0].opened = 4;
  },
  king: () => {
    __game.s.mission.worn[0] = 2;
  },
  mail: () => {
    __game.s.players[0].opened = 5;
  },
  crowning: yours([540, 830], [500, 560], [860, 900], [800, 590], [640, 250], [1210, 700]),
  hammer: yours([1180, 575], [1180, 245], [1180, 905]),
  tower: () => {
    __game.s.mission.held = 3;
  },
  medal: () => {
    const s = __game.s;
    s.troops = s.troops.filter((t) => t.o !== 1);
    s.mission.leg = 5;
    for (const t of s.troops) {
      if (t.o === 3) {
        t.x = t.px = t.tx = 300;
        t.y = t.py = t.ty = 850;
      }
    }
  },
  hill: () => {
    const s = __game.s;
    const z = s.mission.zone;
    s.troops = s.troops.filter((t) => t.o === 0);
    s.troops.forEach((t, i) => {
      t.x = t.px = t.tx = z.x + (i % 4) * 13;
      t.y = t.py = t.ty = z.y + (i >> 2) * 13;
      t.moving = false;
    });
    s.mission.held = 3.97;
  },
  honey: () => {
    const s = __game.s;
    s.structs
      .filter((b) => b.o === 1 && b.k === 'barracks')
      .slice(0, 4)
      .forEach((b) => {
        b.o = 0;
      });
  },
  bridge: () => {
    for (const b of __game.s.structs) if (b.x === 700 || b.x === 1015) b.o = 0;
  },
  siege: () => {
    const s = __game.s;
    s.day = 3;
    s.t = 4 * 45 - 0.4;
  },
  pantry: () => {
    __game.s.drops = [];
  },
  orchard: () => {
    for (const b of __game.s.structs) if (b.o === 1) b.o = 0;
  },
  parade: () => {
    const M = __game.s.mission;
    M.sent = 6;
    M.march = [];
  },
  masterpiece: last,
  friday: `(() => { const s = __game.s; for (const p of s.players.slice(2)) p.alive = false; s.structs = s.structs.filter(b => b.o < 2); s.drops = []; (${last})(); })()`,
};
async function story({ open, picture }, opts) {
  const { p, errs, get } = await open(opts);
  const shot = (n) => picture(p, n);
  const hit = (q) =>
    get((q) => {
      const e = document.querySelector(q);
      const r = e.getBoundingClientRect();
      const x = r.x + r.width / 2;
      const y = r.y + r.height / 2;
      return y < innerHeight && e.contains(document.elementFromPoint(x, y));
    }, q);
  const ended = () =>
    p.waitForSelector('#end:not([hidden])', { timeout: 8000 }).then(() => p.waitForTimeout(150));
  const near = (f, x) =>
    p.waitForFunction(f, x, { timeout: 8000 }).then(
      () => true,
      () => false,
    );
  const clean = (f) => !!f && !/NaN|undefined/.test(f);
  await p.goto('/');
  await p.waitForTimeout(300);
  // A war under way, and a campaign war left behind by an older version, whose mission is gone
  await get(() => {
    const s = Campaign.build('crates');
    s.mission.id = 'hoard';
    localStorage.setItem('skirmish.mission', JSON.stringify({ s, level: 'easy' }));
    localStorage.setItem('skirmish.v1', JSON.stringify({ keep: 1, s: { day: 6 } }));
    localStorage.setItem('skirmish.campaign', JSON.stringify({ hoard: { level: 'easy', day: 3 } }));
  });
  for (const f of ["s.mission.id = 'hoard'", "s.players[1].mind = 'nobody'", "s.structs[0].k = 'nothing'"]) {
    await get((f) => {
      const s = Campaign.build('crates');
      Function('s', f)(s);
      localStorage.setItem('skirmish.mission', JSON.stringify({ s, level: 'easy' }));
    }, f);
    await p.reload();
    await p.waitForTimeout(300);
    expect
      .soft(/Continue/.test(await p.textContent('#campaignBtn')), `a mission left with ${f} is passed over`)
      .toBeFalsy();
  }
  await p.click('#campaignBtn');
  await p.waitForTimeout(200);
  await shot('1list');
  expect
    .soft((await hit('#cpGo')) && /^Start$/.test(await p.textContent('#cpGo')), 'Start is in sight')
    .toBeTruthy();
  expect
    .soft(
      await get(() => [...document.querySelectorAll('#cpList button')].map((x) => +x.disabled).join('')),
      'twenty missions, only the first open',
    )
    .toBe('0' + '1'.repeat(19));
  expect
    .soft(await p.textContent('#cpNo'), 'it says which chapter this is')
    .toMatch(/^Small favours, 1 of 20$/);
  expect.soft(/Difficulty/.test(await p.textContent('#campaign')), 'no difficulty to choose').toBeFalsy();
  expect
    .soft(
      (await p.locator('#cpList svg').count()) === 1 &&
        (await p.locator('#cpCast button').count()) === 2 &&
        !/Major|Mason/.test(await p.textContent('#campaign')),
      'nobody ahead is given away',
    )
    .toBeTruthy();
  await p.click('#cpCast button >> nth=0');
  expect
    .soft(
      (await p.isVisible('#cpLore')) && /house/.test(await p.textContent('#cpLore')),
      'a face has a word about them',
    )
    .toBeTruthy();
  const ids = await get(() => Campaign.MISSIONS.map((m) => m.id));
  const worn = await get(() =>
    Object.fromEntries(
      Campaign.MISSIONS.map((m) => {
        const s = Campaign.build(m.id);
        const n = {};
        for (const b of [...s.structs, ...s.drops]) {
          const k = Campaign.look(s, b);
          if (k) n[k] = (n[k] || 0) + 1;
        }
        return [m.id, n];
      }),
    ),
  );
  expect
    .soft(
      Object.entries({
        posts: 'post3',
        tea: 'trolley1',
        stones: 'quarry3',
        honey: 'hive5',
        pantry: 'jar6',
        orchard: 'tent3',
        crowning: 'manor9',
        hammer: 'gate3',
        masterpiece: 'palace1',
      }).every(([id, k]) => Object.entries(worn[id]).some((e) => e.join('') === k)),
      'whatever has a name of its own has a look of its own ' + JSON.stringify(worn),
    )
    .toBeTruthy();
  for (const [i, id] of ids.entries()) {
    const words = await get(
      () =>
        (
          document.querySelector('#cpQuote').textContent +
          ' ' +
          document.querySelector('#cpBrief').textContent
        ).split(/\s+/).length,
    );
    expect
      .soft(
        words <= 50 && clean(await p.innerHTML('#cpFace')),
        `${id}: the briefing is short (${words} words)`,
      )
      .toBeTruthy();
    expect
      .soft(
        await get(async (id) => {
          const { s, cam } = __game;
          const m = document.querySelector('#campaign').getBoundingClientRect();
          const side = m.width < innerWidth;
          const x = (v) => (v - cam.x) * cam.z + innerWidth / 2;
          const y = (v) => (v - cam.y) * cam.z + innerHeight / 2;
          const t = s.t;
          await new Promise((r) => setTimeout(r, 120));
          return (
            s.mission?.id === id &&
            __game.s === s &&
            s.t === t &&
            x(0) >= (side ? m.right : 0) &&
            x(s.w) <= innerWidth &&
            y(0) >= 0 &&
            y(s.h) <= (side ? innerHeight : m.top)
          );
        }, id),
        `${id}: its own map is behind it, all of it, standing still`,
      )
      .toBeTruthy();
    expect
      .soft(
        await get(() => {
          const y = (q) => document.querySelector(q).getBoundingClientRect();
          document.querySelector('#campaign').scrollTop = 0;
          return y('#cpBrief p').bottom <= y('#campaign .row').top;
        }),
        `${id}: the task and how it works can be read without scrolling`,
      )
      .toBeTruthy();
    expect
      .soft(
        await get(() => {
          const r = document.querySelector('#cpList [aria-pressed=true]').getBoundingClientRect();
          return r.left >= 0 && r.right <= innerWidth;
        }),
        `${id}: its stop on the line is in sight`,
      )
      .toBeTruthy();
    await p.click('#cpGo');
    await p.waitForTimeout(400);
    expect
      .soft(
        (await get((id) => __game.s.mission.id === id, id)) && clean(await p.textContent('#goal')),
        `${id}: starts, with a goal`,
      )
      .toBeTruthy();
    if (id === 'crates') {
      expect.soft(await get(() => __game.opening), 'the whole map first').toBeTruthy();
      await get(() => {
        __game.s.t = 6;
      });
      expect.soft(await near(() => __game.s.drops.length > 0), 'a crate falls').toBeTruthy();
      await get(() => {
        __game.s.players[1].opened = 1;
      });
      expect
        .soft(
          await p.waitForSelector('#news .say .face svg', { timeout: 4000 }).then(
            () => true,
            () => false,
          ),
          'they say something, to your face',
        )
        .toBeTruthy();
    }
    if (id === 'posts') {
      // lose this one, and try again
      await get(() => {
        __game.s.structs.find((b) => b.x === 490 && b.y === 330).o = 1;
        __game.s.mission.sack = 1.999;
      });
      await ended();
      expect
        .soft(
          /sack is full/.test(await p.textContent('#endText')) &&
            /Not this time/.test(await p.textContent('#endTitle')),
          'a full sack loses',
        )
        .toBeTruthy();
      expect.soft((await p.textContent('#endPrize')).length, 'a loss comes with advice').toBeGreaterThan(20);
      const was = await get(() => __game.s.mission.push);
      await p.click('#again');
      await p.waitForTimeout(300);
      expect
        .soft(await get(() => __game.s.t < 2 && __game.s.mission.sack === 0), 'Try again starts it over')
        .toBeTruthy();
      expect
        .soft(
          await get((was) => __game.s.mission.push < was && __game.s.mission.push > was * 0.8, was),
          'and goes a little easier',
        )
        .toBeTruthy();
    }
    if (id === 'hill') {
      // leave, reload, carry on
      expect.soft(await hit('#powers button:last-child'), 'nothing covers the troop counts').toBeTruthy();
      await get(() => {
        __game.s.t = 30;
        __game.s.mission.held = 1.5;
      });
      await p.click('#moreBtn');
      await p.click('#menuBtn');
      await p.reload();
      await p.waitForTimeout(300);
      expect
        .soft(
          await get(() => JSON.parse(localStorage.getItem('skirmish.v1'))?.keep === 1),
          'a saved war is untouched',
        )
        .toBeTruthy();
      await p.click('#campaignBtn');
      expect
        .soft(await get(() => __game.s.t >= 30 && __game.s.mission.held >= 1.5), 'the map is as you left it')
        .toBeTruthy();
      expect
        .soft(
          /Continue day 1/.test(await p.textContent('#cpGo')) && (await p.isVisible('#cpOver')),
          'it offers to continue',
        )
        .toBeTruthy();
      await p.click('#cpGo');
      await p.waitForTimeout(300);
      expect
        .soft(await get(() => __game.s.mission.held >= 1.5 && __game.s.t >= 30), 'and picks up where it was')
        .toBeTruthy();
    }
    if (id === 'tea') {
      expect
        .soft(
          await get(() => Sim.ally(__game.s, 0, 2) && __game.s.players[2].mind === 'duchess'),
          'the Duchess is on your side',
        )
        .toBeTruthy();
    }
    if (id === 'king') {
      expect
        .soft(
          await get(() => new Set(__game.s.players.map((p) => p.team)).size === 5),
          'everyone is out for themselves',
        )
        .toBeTruthy();
      expect
        .soft(
          await get(() => {
            const all = __game.s.players.slice(1).map((p) => p.temper);
            return all.every((t) => AI.TEMPERS[t]) && new Set(all).size === 4;
          }),
          'each plays by a temper of their own',
        )
        .toBeTruthy();
      await get(() => {
        const s = __game.s;
        s.t = 42;
        for (let i = 0; i < 9; i++) Sim.addStruct(s, 'barracks', 0, 60 + i * 5, 40);
      });
      expect.soft(await near(() => __game.s.crown === 0), 'the strongest wears the crown').toBeTruthy();
    }
    if (id === 'parcels') {
      expect
        .soft(await near(() => __game.s.drops.some((d) => d.k === 'wagon')), 'a wagon falls')
        .toBeTruthy();
    }
    if (id === 'mail') {
      await get(() => {
        __game.s.t = (12 / 24) * 45 - 0.1;
      });
      expect
        .soft(
          await near(() => {
            const s = __game.s;
            const d = s.drops[0];
            return d && d.capBy === 1 && d.to && Campaign.look(s, d) === 'coach';
          }),
          'a coach sets out, under guard',
        )
        .toBeTruthy();
    }
    if (id === 'crowning') {
      expect.soft(await get(() => __game.s.crown === 1), 'she already wears the crown').toBeTruthy();
    }
    if (id === 'hammer') {
      await get(() => {
        __game.s.t = 45 - 7;
      });
      expect
        .soft(await near(() => __game.s.drops.some((d) => d.k === 'siege')), 'the hammer is on its way')
        .toBeTruthy();
    }
    if (id === 'friday') {
      expect
        .soft(
          await get(() => __game.s.players.length === 7 && !Sim.tale(__game.s) && !__game.s.scripted),
          'all seven are here, with every rule',
        )
        .toBeTruthy();
    }
    if (id === 'stones') {
      await get(() => {
        const s = __game.s;
        s.t = 45 * 1.56;
        s.day = 1;
      });
      const n = () => document.querySelectorAll('#news .say .face').length > 1;
      expect.soft(await near(n), 'two of them get talking').toBeTruthy();
      expect.soft(await get(() => __game.s.mission.chat === 1), 'and only once').toBeTruthy();
    }
    if (id === 'siege') {
      expect
        .soft(await get(() => !Sim.ally(__game.s, 0, 2)), 'the Magpie has not picked a side')
        .toBeTruthy();
      await get(() => {
        const s = __game.s;
        s.day = 0;
        s.t = 38;
        s.mission.sent = 1;
      });
      expect
        .soft(
          await near(() => __game.s.mission.pals?.[2]?.band?.length > 9 && !Sim.ally(__game.s, 0, 2)),
          'and comes to your back door',
        )
        .toBeTruthy();
      await near(() => !document.querySelector('#dawn').hidden);
      await p.click('#cards button');
      await get(() => {
        __game.s.t = 63;
      });
      expect
        .soft(
          await near(() => Sim.ally(__game.s, 0, 2) && !Sim.ally(__game.s, 1, 2)),
          'then turns on the Major, beside you',
        )
        .toBeTruthy();
      await p.waitForTimeout(1500);
      await shot('siege-join');
      expect.soft(await p.locator('#powers .mate').count(), 'and is edged in your colour').toBe(1);
    }
    if (id === 'pantry') {
      expect.soft(await get(() => __game.s.players[0].quick === true), 'crates open faster now').toBeTruthy();
      expect.soft(await get(() => __game.s.drops.filter((d) => d.own === 1).length), 'six stashes').toBe(6);
      await get(() => {
        const s = __game.s;
        s.drops = s.drops.slice(0, 3);
      });
      expect
        .soft(
          await near(() => {
            const d = __game.s.drops.find((d) => d.id === __game.s.mission.run);
            return d && d.band?.length > 3 && d.set && Campaign.look(__game.s, d) === 'cart';
          }),
          'one leaves on a cart',
        )
        .toBeTruthy();
    }
    if (id === 'orchard') {
      await get(() => {
        __game.s.players[2].alive = false;
      });
      await ended();
      expect.soft(await p.textContent('#endText'), 'losing a twin loses').toMatch(/Mason has lost/);
      await p.click('#again');
      await p.waitForTimeout(300);
    }
    if (id === 'parade') {
      expect
        .soft(
          await get(() => __game.s.players[0].mends && __game.s.players[0].pace > 1),
          "the twins' gifts are yours",
        )
        .toBeTruthy();
    }
    if (id === 'masterpiece') {
      const gap = () =>
        !__game.s.walls.some((w) => {
          const x = (w.x1 + w.x2) / 2;
          const y = (w.y1 + w.y2) / 2;
          return w.o === 1 && Math.hypot(x - 1261, y - 628) < 30 && Math.hypot(x - 1480, y - 540) < 245;
        });
      /* in the ring itself: she may have built a wall of her own outside it */ expect
        .soft(await get(gap), 'the ring is whole')
        .toBeFalsy();
      await get(() => {
        __game.s.day = 3;
        __game.s.t = 4 * 45 - 0.2;
      });
      expect.soft(await near(gap), 'until the weak joint gives way').toBeTruthy();
      await near(() => !document.querySelector('#dawn').hidden);
      await p.click('#cards button');
    }
    if (id === 'bridge') {
      // taking both ends is not the end of it
      expect
        .soft(
          await get(() => Sim.ally(__game.s, 0, 3) && __game.s.players[3].mind === 'duchess'),
          'she is on your side',
        )
        .toBeTruthy();
      await get(WIN.bridge);
      expect
        .soft(
          await near(() => {
            const s = __game.s;
            return (
              s.mission.turned &&
              !Sim.ally(s, 0, 3) &&
              !Sim.ally(s, 0, 2) &&
              Sim.ally(s, 2, 3) &&
              Sim.troopCount(s, 3) > 40
            );
          }),
          'her army comes out of the trees, and is not yours',
        )
        .toBeTruthy();
      await p.waitForTimeout(1500);
      await shot('bridge-army');
      expect
        .soft(
          await near(() => __game.s.mission.said.includes('back') && Sim.troopCount(__game.s, 0) < 20),
          'the twelve she lent you go back to her',
        )
        .toBeTruthy();
      await p.waitForTimeout(500);
      await shot('bridge-guard');
    }
    await p.waitForTimeout(300);
    await shot(`${i + 1}${id}`);
    await get(WIN[id]);
    await ended();
    await shot(`${i + 1}${id}-won`);
    expect
      .soft(
        /“.+”/.test(await p.textContent('#endText')) &&
          clean(await p.innerHTML('#endFace')) &&
          (i < 19 ? /Next mission/ : /Campaign/).test(await p.textContent('#again')) &&
          (await hit('#again')),
        `${id} is won, and they have the last word`,
      )
      .toBeTruthy();
    if (id === 'bridge') {
      expect
        .soft(
          /Duchess/.test(await p.textContent('#endText')) &&
            (await get(
              () =>
                Campaign.people(JSON.parse(localStorage.getItem('skirmish.campaign'))).find(
                  (c) => c.id === 'duchess',
                ).side,
            )) === 'foe',
          'the Duchess shows her colours',
        )
        .toBeTruthy();
    }
    if (['siege', 'tower', 'orchard', 'mail', 'medal', 'masterpiece', 'friday'].includes(id)) {
      expect.soft((await p.textContent('#endPrize')).length, `${id} has a prize`).toBeGreaterThan(20);
    }
    await p.click('#again');
    await p.waitForTimeout(200);
    if (i < 19) {
      expect
        .soft(
          await get(
            (id) => document.querySelector('#cpList [aria-pressed=true]').dataset.id === id,
            ids[i + 1],
          ),
          'on to the next',
        )
        .toBeTruthy();
    }
  }
  expect
    .soft(
      (await p.locator('#cpList .done').count()) === 20 && (await p.locator('#cpCast button').count()) === 6,
      'all of them are done, and all six are met',
    )
    .toBeTruthy();
  await shot('done');
  expect
    .soft(
      await get(() => {
        const c = Object.keys(Campaign.CAST).sort();
        return c.every((a, i) => c.slice(i + 1).every((b) => Campaign.BANTER[a + '+' + b]?.length > 1));
      }),
      'every pair has something to say',
    )
    .toBeTruthy();
  expect
    .soft(
      await get(() =>
        Object.values(Campaign.BANTER)
          .flat(2)
          .every((l) => l[1].split(' ').length <= 9),
      ),
      'nobody goes on for long',
    )
    .toBeTruthy();
  expect
    .soft(
      await get(() => {
        const met = Campaign.MISSIONS.map(
          (m, i) =>
            Campaign.people(Object.fromEntries(Campaign.MISSIONS.slice(0, i).map((m) => [m.id, 1]))).length,
        );
        return met.every((n, i) => !i || n - met[i - 1] <= 1) && met[8] === 6 && met[7] === 5;
      }),
      'they are met one at a time',
    )
    .toBeTruthy();
  expect
    .soft(
      await get(() =>
        [0, 1, 2, 3, 4, 5, 6, 7].every((c) =>
          Campaign.MISSIONS.every((m) => {
            const all = Campaign.build(m.id, { color: c }).players.map((p) => p.color);
            return new Set(all).size === all.length;
          }),
        ),
      ),
      'everyone has their own colour, whichever you take',
    )
    .toBeTruthy();
  await p.click('#cpList button >> nth=0');
  await p.click('#cpGo');
  await p.waitForTimeout(300);
  expect.soft(await get(() => !__game.s.players[0].quick), 'gifts do not go back in time').toBeTruthy();
  const form = () => get(() => JSON.parse(localStorage.getItem('skirmish.prefs')).form);
  const f0 = await form();
  await get(() => {
    __game.s.players[1].opened = 7;
  });
  await ended();
  expect
    .soft(
      f0 > 0 && (await form()) === f0,
      'winning makes the story harder, and an old mission does not count',
    )
    .toBeTruthy();
  expect.soft(errs, 'no script errors').toEqual([]);
}

test('the whole story, on a desk', ({ open, picture }) => story({ open, picture }, DESK));
test('the whole story, on a phone', ({ open, picture }) => story({ open, picture }, PHONE));
