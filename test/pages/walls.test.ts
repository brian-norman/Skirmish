// @ts-nocheck
// Drawing walls by hand: do lines join up, and is what you see what you get? Mouse and touch.
import { DESK, PHONE, expect, hand, test } from '../support/game-page.ts';

async function drawAll({ open, picture }, opts, touch, zoom) {
  const { p, errs } = await open(opts, { fast: false });
  await p.goto('/');
  await p.waitForFunction(() => self.__game, null, { timeout: 8000 });
  const { down, move, up } = await hand(p, touch);
  // An open field, with the war standing still and nothing else about
  await p.evaluate((z) => {
    const s = Sim.create({ players: 2, seed: 7 });
    __game.begin(s, 'easy', 0);
    s.troops = s.troops.filter((t) => t.o);
    s.walls = [];
    for (const k of ['woods', 'hills', 'river', 'bridges', 'coast', 'lakes', 'drops']) s[k] = [];
    self.C = [s.w / 2, s.h / 2];
    s.structs = s.structs.filter((b) => Math.hypot(b.x - C[0], b.y - C[1]) > 260);
    [__game.cam.x, __game.cam.y] = C;
    __game.cam.z = z;
  }, zoom);
  await p.waitForTimeout(150);
  // Draws through points given from the middle of the field, with the walls in `lines` already there. Says how many pieces came, and the widest hole at each point
  async function draw(name, lines, path, holes = [], inv = 30) {
    const z = await p.evaluate(
      ([lines, inv]) => {
        const s = __game.s;
        s.walls = [];
        for (const [x1, y1, x2, y2, o = 0] of lines) {
          Sim.addWall(s, o, C[0] + x1, C[1] + y1, C[0] + x2, C[1] + y2);
        }
        s.players[0].inv.wall = inv;
        return __game.cam.z;
      },
      [lines, inv],
    );
    const { width: W, height: H } = p.viewportSize();
    const at = ([x, y]) => [x * z + W / 2, y * z + H / 2];
    await p.keyboard.press('Escape');
    await p.click('#t-wall');
    await down(...at(path[0]));
    for (let i = 1; i < path.length; i++) {
      for (let k = 1; k <= 12; k++) {
        await move(...at([0, 1].map((c) => path[i - 1][c] + ((path[i][c] - path[i - 1][c]) * k) / 12)));
      }
    }
    await p.waitForTimeout(80);
    await picture(p, name);
    const joins = await p.evaluate(() => __game.view.ghost?.joins.length);
    const seen = await p.evaluate(() =>
      (__game.view.ghost?.plan || []).filter((w) => !w.why).map((w) => [w.x1, w.y1, w.x2, w.y2].join()),
    );
    await up();
    await p.waitForTimeout(40);
    return p.evaluate(
      ([n, seen, holes, joins]) => {
        const s = __game.s;
        const now = s.walls.slice(n);
        const all = s.walls;
        const d = (x, y, w) => Sim.segDist(C[0] + x, C[1] + y, w.x1, w.y1, w.x2, w.y2);
        // nobody gets through between two walls nearer than twice the thickness: at each spot, some new wall and some other one must come that close
        const ends = (w) => [
          [w.x1, w.y1],
          [w.x2, w.y2],
        ];
        const gap = (a, b) =>
          Math.min(
            ...ends(a).map((e) => Sim.segDist(...e, b.x1, b.y1, b.x2, b.y2)),
            ...ends(b).map((e) => Sim.segDist(...e, a.x1, a.y1, a.x2, a.y2)),
          );
        const shut = holes.every(([x, y]) => {
          const near = all.filter((w) => d(x, y, w) < 20);
          return near.some(
            (a) => now.includes(a) && near.some((b) => b !== a && gap(a, b) < Sim.RULES.wall.thick * 2 - 4),
          );
        });
        return {
          n: now.length,
          same: now.map((w) => [w.x1, w.y1, w.x2, w.y2].join()).join(';') === seen.join(';'),
          shut,
          joins,
          left: s.players[0].inv.wall,
        };
      },
      [lines.length, seen, holes, joins],
    );
  }
  const near = Math.min(26, 16 / zoom);
  const W = [-100, 0, -60, 0];
  let r; // as far off as a finger would be
  const good = (n, r, count) =>
    expect
      .soft(r.shut && r.same && (count === undefined ? r.n > 0 : r.n === count), `${n}: ${JSON.stringify(r)}`)
      .toBeTruthy();
  good(
    'a line carries on from a wall',
    await draw(
      'on',
      [W],
      [
        [-60 + near * 0.7, near * 0.7],
        [60, 0],
      ],
      [[-60, 0]],
    ),
  );
  good(
    'and ends at one, however long the way',
    await draw(
      'end',
      [[62, 0, 102, 0]],
      [
        [-70, 0],
        [62 - near * 0.7, near * 0.7],
      ],
      [[62, 0]],
    ),
  );
  good(
    'one broken piece is filled with one',
    await draw(
      'gap',
      [W, [-20, 0, 20, 0]],
      [
        [-60, near * 0.6],
        [-20, near * 0.6],
      ],
      [
        [-60, 0],
        [-20, 0],
      ],
      1,
    ),
    1,
  );
  good(
    'it joins halfway along',
    await draw(
      'tee',
      [[-20, 60, 20, 60]],
      [
        [0, -60],
        [0, 52],
      ],
      [[0, 60]],
    ),
  );
  good(
    'it starts halfway along',
    await draw(
      'start',
      [[-20, 60, 20, 60]],
      [
        [4, 56],
        [4, -40],
      ],
      [[4, 60]],
    ),
  );
  good(
    'and at a sharp angle',
    await draw(
      'sharp',
      [[-40, 0, 0, 0]],
      [
        [0, 0],
        [-66, 66],
      ],
      [[0, 0]],
    ),
  );
  good(
    'a ring closes on itself',
    await draw(
      'ring',
      [],
      [
        [-60, -60],
        [60, -60],
        [60, 60],
        [-60, 60],
        [-60, -60 + near * 0.8],
      ],
      [[-60, -60]],
    ),
  );
  r = await draw(
    'row',
    [
      [-120, 0, -80, 0],
      [-80, 0, -40, 0],
      [-40, 0, 0, 0],
      [0, 0, 40, 0],
      [40, 0, 80, 0],
      [80, 0, 120, 0],
    ],
    [
      [-60, 30],
      [50, 30],
    ],
  );
  expect
    .soft(r.same && r.n === 3 && r.joins === 0, 'a second row beside a wall stays apart ' + JSON.stringify(r))
    .toBeTruthy();
  r = await draw(
    'along',
    [
      [-80, 0, -40, 0],
      [-40, 0, 0, 0],
      [0, 0, 40, 0],
      [40, 0, 80, 0],
    ],
    [
      [-60, 13],
      [55, 13],
    ],
  );
  expect
    .soft(r.same && r.n >= 3, 'a line close along a wall is not refused ' + JSON.stringify(r))
    .toBeTruthy();
  r = await draw(
    'rival',
    [[60, 0, 100, 0, 1]],
    [
      [-60, 0],
      [48, near * 0.6],
    ],
  );
  expect
    .soft(r.same && r.n > 0 && r.joins === 0, "a rival's walls are not joined " + JSON.stringify(r))
    .toBeTruthy();
  r = await draw(
    'back',
    [],
    [
      [-80, 0],
      [60, 0],
      [-80, 0],
    ],
  );
  expect
    .soft(r.n === 0 && r.left === 30, 'pulled all the way back, nothing is built ' + JSON.stringify(r))
    .toBeTruthy();
  r = await draw(
    'few',
    [],
    [
      [-100, 0],
      [100, 0],
    ],
    [],
    2,
  );
  expect
    .soft(r.n === 2 && r.same && r.left === 0, 'it stops when they run out ' + JSON.stringify(r))
    .toBeTruthy();
  r = await draw(
    'tap',
    [W],
    [
      [-60 + near * 0.7, near * 0.7],
      [-60 + near * 0.7 + 4 / zoom, near * 0.7],
    ],
  );
  expect.soft(r.n, 'a shaky tap beside a wall builds nothing').toBe(0);
  expect.soft(errs, 'no script errors').toEqual([]);
}

test('with a mouse', ({ open, picture }) => drawAll({ open, picture }, DESK, false, 1));
test('with a finger', ({ open, picture }) => drawAll({ open, picture }, PHONE, true, 0.75));
test('from far away', ({ open, picture }) => drawAll({ open, picture }, DESK, false, 0.6));
