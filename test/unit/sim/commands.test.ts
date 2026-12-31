// What players can do, when they may. What makes no sense is in simulation.test.ts and properties.test.ts.
import { describe, expect, test } from 'vitest';
import { apply, choose, order, pack, place, placeWall } from '../../../src/sim/commands.ts';
import { deep } from '../../../src/sim/ground/deep-water.ts';
import { RULES } from '../../../src/sim/rules.ts';
import { addStruct, addTroop } from '../../../src/sim/things.ts';
import type { State } from '../../../src/sim/types.ts';
import { emptyWar, withLake } from './small-war.ts';

/** Two players with a base each, and `count` troops of player 0 round (300, 200). */
function aWar(count = 0) {
  const war = emptyWar();
  addStruct(war, 'base', 0, 200, 200);
  addStruct(war, 'base', 1, 800, 600);
  for (let i = 0; i < count; i++) addTroop(war, 0, 300 + (i % 5) * 8, 200 + Math.floor(i / 5) * 8);
  return war;
}
const idsOf = (war: State, pid = 0) => war.troops.filter((troop) => troop.o === pid).map((troop) => troop.id);

describe('putting something on the map', () => {
  test('takes a building from the tray', () => {
    const war = aWar();

    const barracks = apply(war, 0, ['put', 'barracks', 400, 400]);

    expect(barracks).toBe(war.structs[2]);
    expect(barracks).toMatchObject({ k: 'barracks', o: 0, x: 400, y: 400, cap: 0 });
    expect(war.players[0].inv.barracks).toBe(RULES.startKit.barracks - 1);
    expect(war.ev).toEqual([{ k: 'build', x: 400, y: 400, o: 0 }]);
  });

  test('sends an airstrike on its way', () => {
    const war = aWar();
    war.t = 100;
    war.players[0].inv.strike = 1;

    apply(war, 0, ['put', 'strike', 400, 400]);

    expect(war.bombs).toMatchObject([{ o: 0, x: 400, y: 400, at: 100 + RULES.strike.delay }]);
    expect(war.players[0].inv.strike).toBe(0);
    expect(war.ev).toEqual([{ k: 'aim', x: 400, y: 400, o: 0 }]);
  });

  test.each<[string, (war: State) => unknown]>([
    ['there is none in the tray', (war) => (war.players[0].inv.barracks = 0)],
    ['something is in the way', (war) => addStruct(war, 'castle', 0, 400, 400)],
    ['they are out of the war', (war) => (war.players[0].alive = false)],
  ])('is refused when %s', (_, prevent) => {
    const war = aWar();
    prevent(war);
    const before = JSON.stringify(war);

    expect(place(war, 0, 'barracks', 400, 400)).toBeNull();
    expect(JSON.stringify(war)).toBe(before);
  });

  test('is not for walls, which have two ends', () => {
    expect(place(aWar(), 0, 'wall', 400, 400)).toBeNull();
  });
});

describe('laying walls', () => {
  /** A piece that is forty long, in a row of others of which each is out of the way of the next. */
  const piece = (i: number) => {
    const x = 50 + (i % 10) * 60;
    const y = 320 + Math.floor(i / 10) * 30;
    return [x, y, x + 40, y];
  };

  test('takes each piece from the tray, as long as there are any', () => {
    const war = aWar();
    war.players[0].inv.wall = 2;

    expect(apply(war, 0, ['wall', [piece(0), piece(1), piece(2)]])).toBe(true);

    expect(war.walls).toHaveLength(2);
    expect(war.walls[0]).toMatchObject({ o: 0, x1: 50, y1: 320, x2: 90, y2: 320, hp: RULES.wall.hp });
    expect(war.players[0].inv.wall).toBe(0);
  });

  test('leaves out a piece that may not go there, and lays the others', () => {
    const war = aWar();

    apply(war, 0, ['wall', [piece(0), piece(0), 'junk', piece(1)]]);

    expect(war.walls.map((wall) => wall.x1)).toEqual([50, 110]);
  });

  test('stops at sixty', () => {
    const war = aWar();
    war.players[0].inv.wall = 100;

    apply(war, 0, ['wall', Array.from({ length: 70 }, (_, i) => piece(i))]);

    expect(war.walls).toHaveLength(60);
  });

  test.each([
    ['too short', 8, 0],
    ['just long enough', 8.1, 1],
    ['a little long', 43.9, 1],
    ['too long', 44.1, 0],
  ])('looks at how long a piece is: %s', (_, length, laid) => {
    const war = aWar();

    apply(war, 0, ['wall', [[100, 400, 100 + length, 400]]]);

    expect(war.walls).toHaveLength(laid);
  });

  test('is refused to whoever is out of the war', () => {
    const war = aWar();
    war.players[0].alive = false;

    expect(placeWall(war, 0, { x1: 100, y1: 400, x2: 140, y2: 400 })).toBeNull();
  });
});

describe('sending troops', () => {
  test('sends all of them, the nearest to the middle', () => {
    const war = aWar(20);

    const result = apply(war, 0, ['go', 600, 200, '*']);

    expect(result).toEqual({ x: 600, y: 200, n: 20 });
    expect(war.troops.every((troop) => troop.moving)).toBe(true);
    const nearest = war.troops.reduce((a, b) => (b.x > a.x ? b : a));
    expect([nearest.tx, nearest.ty]).toEqual([600, 200]);
    const goals = new Set(war.troops.map((troop) => `${troop.tx},${troop.ty}`));
    expect(goals.size).toBe(20);
    for (const troop of war.troops) {
      expect(Math.hypot(troop.tx - 600, troop.ty - 200)).toBeLessThan(Math.sqrt(20 * 58));
    }
  });

  test('sends only those that were named', () => {
    const war = aWar(5);
    const named = [war.troops[1].id, war.troops[3].id];

    expect(apply(war, 0, ['go', 600, 200, pack(named)])).toMatchObject({ n: 2 });
    expect(war.troops.filter((troop) => troop.moving).map((troop) => troop.id)).toEqual(named);
  });

  test("passes over somebody else's", () => {
    const war = aWar(3);
    addTroop(war, 1, 700, 600);

    expect(order(war, 0, idsOf(war, 1), 600, 200).n).toBe(0);
    expect(
      order(
        war,
        0,
        war.troops.map((troop) => troop.id),
        600,
        200,
      ).n,
    ).toBe(3);
  });

  test('makes a ring round a building, however near its middle one aimed', () => {
    const war = aWar(12);

    const result = order(war, 0, new Set(idsOf(war)), 810, 590);

    expect(result).toEqual({ x: 800, y: 600, n: 12 });
    for (const troop of war.troops) {
      expect(Math.hypot(troop.tx - 800, troop.ty - 600)).toBeGreaterThanOrEqual(RULES.base.r + 10 - 1e-6);
    }
  });

  test('keeps them on the map, and out of deep water', () => {
    const war = withLake(aWar(30));
    war.structs = [];

    order(war, 0, idsOf(war), 0, 0);
    expect(war.troops.every((troop) => troop.tx >= 8 && troop.ty >= 8)).toBe(true);

    order(war, 0, idsOf(war), 420, 320);
    expect(war.troops.some((troop) => deep(war, troop.tx, troop.ty))).toBe(false);
  });

  test('forgets what they were doing', () => {
    const war = aWar(1);
    const [troop] = war.troops;
    Object.assign(troop, { wp: [[1, 2]], best: 3, stuck: 4, wait: 5 });

    order(war, 0, [troop.id], 600, 200);

    expect(troop).toMatchObject({ wp: null, best: 1e9, stuck: 0, wait: 0 });
  });
});

describe("the morning's choice", () => {
  test.each([
    [0, 'castle', 1],
    [1, 'wall', RULES.wallBundle],
  ] as const)('card %i adds to the tray, once', (which, piece, count) => {
    const war = aWar();
    const [player] = war.players;
    player.offer = ['castle', 'wall'];
    const before = { ...player.inv };

    apply(war, 0, ['pick', which]);
    apply(war, 0, ['pick', which]);

    expect(player.offer).toBeNull();
    expect(player.inv).toEqual({ ...before, [piece]: before[piece] + count });
  });

  test('there is none without an offer', () => {
    const war = aWar();
    const before = JSON.stringify(war);

    choose(war, 0, 0);

    expect(JSON.stringify(war)).toBe(before);
  });
});

test('giving up ends a duel, in the endgame only', () => {
  const war = aWar(3);
  expect(apply(war, 0, ['yield'])).toBeNull();
  expect(war.over).toBeNull();

  war.final = war.t;

  expect(apply(war, 0, ['yield'])).toBe(true);
  expect(war.over).toBe(1);
  expect(war.players[0]).toMatchObject({ alive: false, gave: true });
});
