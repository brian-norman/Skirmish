// The campaign in a real browser: the story from the first mission to the last, saving, winning, losing. node test/campaign.js [screenshot dir]
// Whether the missions can be won by playing is test/missions.js.
import { DESK, PHONE, browse, open } from './page.js';

const out = process.argv[2];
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
async function run(b, tag, opts) {
  const { p, errs, T, get } = await open(b, tag, opts);
  const shot = (n) => out && p.screenshot({ path: `${out}/C-${tag}-${n}.png` });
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
    T(`a mission left with ${f} is passed over`, !/Continue/.test(await p.textContent('#campaignBtn')));
  }
  await p.click('#campaignBtn');
  await p.waitForTimeout(200);
  await shot('1list');
  T('Start is in sight', (await hit('#cpGo')) && /^Start$/.test(await p.textContent('#cpGo')));
  T(
    'twenty missions, only the first open',
    (await get(() => [...document.querySelectorAll('#cpList button')].map((x) => +x.disabled).join(''))) ===
      '0' + '1'.repeat(19),
  );
  T('it says which chapter this is', /^Small favours, 1 of 20$/.test(await p.textContent('#cpNo')));
  T('no difficulty to choose', !/Difficulty/.test(await p.textContent('#campaign')));
  T(
    'nobody ahead is given away',
    (await p.locator('#cpList svg').count()) === 1 &&
      (await p.locator('#cpCast button').count()) === 2 &&
      !/Major|Mason/.test(await p.textContent('#campaign')),
  );
  await p.click('#cpCast button >> nth=0');
  T(
    'a face has a word about them',
    (await p.isVisible('#cpLore')) && /house/.test(await p.textContent('#cpLore')),
  );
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
  T(
    'whatever has a name of its own has a look of its own ' + JSON.stringify(worn),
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
  );
  for (const [i, id] of ids.entries()) {
    const words = await get(
      () =>
        (
          document.querySelector('#cpQuote').textContent +
          ' ' +
          document.querySelector('#cpBrief').textContent
        ).split(/\s+/).length,
    );
    T(`${id}: the briefing is short (${words} words)`, words <= 50 && clean(await p.innerHTML('#cpFace')));
    T(
      `${id}: its own map is behind it, all of it, standing still`,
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
    );
    T(
      `${id}: the task and how it works can be read without scrolling`,
      await get(() => {
        const y = (q) => document.querySelector(q).getBoundingClientRect();
        document.querySelector('#campaign').scrollTop = 0;
        return y('#cpBrief p').bottom <= y('#campaign .row').top;
      }),
    );
    T(
      `${id}: its stop on the line is in sight`,
      await get(() => {
        const r = document.querySelector('#cpList [aria-pressed=true]').getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth;
      }),
    );
    await p.click('#cpGo');
    await p.waitForTimeout(400);
    T(
      `${id}: starts, with a goal`,
      (await get((id) => __game.s.mission.id === id, id)) && clean(await p.textContent('#goal')),
    );
    if (id === 'crates') {
      T('the whole map first', await get(() => __game.opening));
      await get(() => {
        __game.s.t = 6;
      });
      T('a crate falls', await near(() => __game.s.drops.length > 0));
      await get(() => {
        __game.s.players[1].opened = 1;
      });
      T(
        'they say something, to your face',
        await p.waitForSelector('#news .say .face svg', { timeout: 4000 }).then(
          () => true,
          () => false,
        ),
      );
    }
    if (id === 'posts') {
      // lose this one, and try again
      await get(() => {
        __game.s.structs.find((b) => b.x === 490 && b.y === 330).o = 1;
        __game.s.mission.sack = 1.999;
      });
      await ended();
      T(
        'a full sack loses',
        /sack is full/.test(await p.textContent('#endText')) &&
          /Not this time/.test(await p.textContent('#endTitle')),
      );
      T('a loss comes with advice', (await p.textContent('#endPrize')).length > 20);
      const was = await get(() => __game.s.mission.push);
      await p.click('#again');
      await p.waitForTimeout(300);
      T('Try again starts it over', await get(() => __game.s.t < 2 && __game.s.mission.sack === 0));
      T(
        'and goes a little easier',
        await get((was) => __game.s.mission.push < was && __game.s.mission.push > was * 0.8, was),
      );
    }
    if (id === 'hill') {
      // leave, reload, carry on
      T('nothing covers the troop counts', await hit('#powers button:last-child'));
      await get(() => {
        __game.s.t = 30;
        __game.s.mission.held = 1.5;
      });
      await p.click('#moreBtn');
      await p.click('#menuBtn');
      await p.reload();
      await p.waitForTimeout(300);
      T(
        'a saved war is untouched',
        await get(() => JSON.parse(localStorage.getItem('skirmish.v1'))?.keep === 1),
      );
      await p.click('#campaignBtn');
      T('the map is as you left it', await get(() => __game.s.t >= 30 && __game.s.mission.held >= 1.5));
      T(
        'it offers to continue',
        /Continue day 1/.test(await p.textContent('#cpGo')) && (await p.isVisible('#cpOver')),
      );
      await p.click('#cpGo');
      await p.waitForTimeout(300);
      T('and picks up where it was', await get(() => __game.s.mission.held >= 1.5 && __game.s.t >= 30));
    }
    if (id === 'tea') {
      T(
        'the Duchess is on your side',
        await get(() => Sim.ally(__game.s, 0, 2) && __game.s.players[2].mind === 'duchess'),
      );
    }
    if (id === 'king') {
      T(
        'everyone is out for themselves',
        await get(() => new Set(__game.s.players.map((p) => p.team)).size === 5),
      );
      T(
        'each plays by a temper of their own',
        await get(() => {
          const all = __game.s.players.slice(1).map((p) => p.temper);
          return all.every((t) => AI.TEMPERS[t]) && new Set(all).size === 4;
        }),
      );
      await get(() => {
        const s = __game.s;
        s.t = 42;
        for (let i = 0; i < 9; i++) Sim.addStruct(s, 'barracks', 0, 60 + i * 5, 40);
      });
      T('the strongest wears the crown', await near(() => __game.s.crown === 0));
    }
    if (id === 'parcels') T('a wagon falls', await near(() => __game.s.drops.some((d) => d.k === 'wagon')));
    if (id === 'mail') {
      await get(() => {
        __game.s.t = (12 / 24) * 45 - 0.1;
      });
      T(
        'a coach sets out, under guard',
        await near(() => {
          const s = __game.s;
          const d = s.drops[0];
          return d && d.capBy === 1 && d.to && Campaign.look(s, d) === 'coach';
        }),
      );
    }
    if (id === 'crowning') T('she already wears the crown', await get(() => __game.s.crown === 1));
    if (id === 'hammer') {
      await get(() => {
        __game.s.t = 45 - 7;
      });
      T('the hammer is on its way', await near(() => __game.s.drops.some((d) => d.k === 'siege')));
    }
    if (id === 'friday') {
      T(
        'all seven are here, with every rule',
        await get(() => __game.s.players.length === 7 && !Sim.tale(__game.s) && !__game.s.scripted),
      );
    }
    if (id === 'stones') {
      await get(() => {
        const s = __game.s;
        s.t = 45 * 1.56;
        s.day = 1;
      });
      const n = () => document.querySelectorAll('#news .say .face').length > 1;
      T('two of them get talking', await near(n));
      T('and only once', await get(() => __game.s.mission.chat === 1));
    }
    if (id === 'siege') {
      T('the Magpie has not picked a side', await get(() => !Sim.ally(__game.s, 0, 2)));
      await get(() => {
        const s = __game.s;
        s.day = 0;
        s.t = 38;
        s.mission.sent = 1;
      });
      T(
        'and comes to your back door',
        await near(() => __game.s.mission.pals?.[2]?.band?.length > 9 && !Sim.ally(__game.s, 0, 2)),
      );
      await near(() => !document.querySelector('#dawn').hidden);
      await p.click('#cards button');
      await get(() => {
        __game.s.t = 63;
      });
      T(
        'then turns on the Major, beside you',
        await near(() => Sim.ally(__game.s, 0, 2) && !Sim.ally(__game.s, 1, 2)),
      );
      await p.waitForTimeout(1500);
      await shot('siege-join');
      T('and is edged in your colour', (await p.locator('#powers .mate').count()) === 1);
    }
    if (id === 'pantry') {
      T('crates open faster now', await get(() => __game.s.players[0].quick === true));
      T('six stashes', (await get(() => __game.s.drops.filter((d) => d.own === 1).length)) === 6);
      await get(() => {
        const s = __game.s;
        s.drops = s.drops.slice(0, 3);
      });
      T(
        'one leaves on a cart',
        await near(() => {
          const d = __game.s.drops.find((d) => d.id === __game.s.mission.run);
          return d && d.band?.length > 3 && d.set && Campaign.look(__game.s, d) === 'cart';
        }),
      );
    }
    if (id === 'orchard') {
      await get(() => {
        __game.s.players[2].alive = false;
      });
      await ended();
      T('losing a twin loses', /Mason has lost/.test(await p.textContent('#endText')));
      await p.click('#again');
      await p.waitForTimeout(300);
    }
    if (id === 'parade') {
      T(
        "the twins' gifts are yours",
        await get(() => __game.s.players[0].mends && __game.s.players[0].pace > 1),
      );
    }
    if (id === 'masterpiece') {
      const gap = () =>
        !__game.s.walls.some((w) => {
          const x = (w.x1 + w.x2) / 2;
          const y = (w.y1 + w.y2) / 2;
          return w.o === 1 && Math.hypot(x - 1261, y - 628) < 30 && Math.hypot(x - 1480, y - 540) < 245;
        });
      /* in the ring itself: she may have built a wall of her own outside it */ T(
        'the ring is whole',
        !(await get(gap)),
      );
      await get(() => {
        __game.s.day = 3;
        __game.s.t = 4 * 45 - 0.2;
      });
      T('until the weak joint gives way', await near(gap));
      await near(() => !document.querySelector('#dawn').hidden);
      await p.click('#cards button');
    }
    if (id === 'bridge') {
      // taking both ends is not the end of it
      T(
        'she is on your side',
        await get(() => Sim.ally(__game.s, 0, 3) && __game.s.players[3].mind === 'duchess'),
      );
      await get(WIN.bridge);
      T(
        'her army comes out of the trees, and is not yours',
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
      );
      await p.waitForTimeout(1500);
      await shot('bridge-army');
      T(
        'the twelve she lent you go back to her',
        await near(() => __game.s.mission.said.includes('back') && Sim.troopCount(__game.s, 0) < 20),
      );
      await p.waitForTimeout(500);
      await shot('bridge-guard');
    }
    await p.waitForTimeout(300);
    await shot(`${i + 1}${id}`);
    await get(WIN[id]);
    await ended();
    await shot(`${i + 1}${id}-won`);
    T(
      `${id} is won, and they have the last word`,
      /“.+”/.test(await p.textContent('#endText')) &&
        clean(await p.innerHTML('#endFace')) &&
        (i < 19 ? /Next mission/ : /Campaign/).test(await p.textContent('#again')) &&
        (await hit('#again')),
    );
    if (id === 'bridge') {
      T(
        'the Duchess shows her colours',
        /Duchess/.test(await p.textContent('#endText')) &&
          (await get(
            () =>
              Campaign.people(JSON.parse(localStorage.getItem('skirmish.campaign'))).find(
                (c) => c.id === 'duchess',
              ).side,
          )) === 'foe',
      );
    }
    if (['siege', 'tower', 'orchard', 'mail', 'medal', 'masterpiece', 'friday'].includes(id)) {
      T(`${id} has a prize`, (await p.textContent('#endPrize')).length > 20);
    }
    await p.click('#again');
    await p.waitForTimeout(200);
    if (i < 19) {
      T(
        'on to the next',
        await get(
          (id) => document.querySelector('#cpList [aria-pressed=true]').dataset.id === id,
          ids[i + 1],
        ),
      );
    }
  }
  T(
    'all of them are done, and all six are met',
    (await p.locator('#cpList .done').count()) === 20 && (await p.locator('#cpCast button').count()) === 6,
  );
  await shot('done');
  T(
    'every pair has something to say',
    await get(() => {
      const c = Object.keys(Campaign.CAST).sort();
      return c.every((a, i) => c.slice(i + 1).every((b) => Campaign.BANTER[a + '+' + b]?.length > 1));
    }),
  );
  T(
    'nobody goes on for long',
    await get(() =>
      Object.values(Campaign.BANTER)
        .flat(2)
        .every((l) => l[1].split(' ').length <= 9),
    ),
  );
  T(
    'they are met one at a time',
    await get(() => {
      const met = Campaign.MISSIONS.map(
        (m, i) =>
          Campaign.people(Object.fromEntries(Campaign.MISSIONS.slice(0, i).map((m) => [m.id, 1]))).length,
      );
      return met.every((n, i) => !i || n - met[i - 1] <= 1) && met[8] === 6 && met[7] === 5;
    }),
  );
  T(
    'everyone has their own colour, whichever you take',
    await get(() =>
      [0, 1, 2, 3, 4, 5, 6, 7].every((c) =>
        Campaign.MISSIONS.every((m) => {
          const all = Campaign.build(m.id, { color: c }).players.map((p) => p.color);
          return new Set(all).size === all.length;
        }),
      ),
    ),
  );
  await p.click('#cpList button >> nth=0');
  await p.click('#cpGo');
  await p.waitForTimeout(300);
  T('gifts do not go back in time', await get(() => !__game.s.players[0].quick));
  const form = () => get(() => JSON.parse(localStorage.getItem('skirmish.prefs')).form);
  const f0 = await form();
  await get(() => {
    __game.s.players[1].opened = 7;
  });
  await ended();
  T('winning makes the story harder, and an old mission does not count', f0 > 0 && (await form()) === f0);
  T('no script errors ' + errs, !errs.length);
}
browse((b) => [run(b, 'desk', DESK), run(b, 'phone', PHONE)]);
