// Ways round water, and what else the shape of a country means to those in it.
import { describe, expect, test } from 'vitest';
import * as AI from '../../../src/ai.ts';
import * as Sim from '../../../src/sim.ts';
import type { Outline, PlayerId, ShapeName, State, StructKind } from '../../../src/sim.ts';
import {
  baseOf,
  distance,
  middleOf,
  NEVER_TRAINS,
  run,
  savedAndLoaded,
  send,
  STEP,
  troopsOf,
} from '../../support/staged-war.ts';

const WE = 0;
const swimmersIn = (s: State) => s.troops.filter((troop) => Sim.deep(s, troop.x, troop.y));

describe('the seed', () => {
  test('gives the same map every time', () => {
    expect(JSON.stringify(Sim.create({ players: 6, seed: 77 }))).toBe(
      JSON.stringify(Sim.create({ players: 6, seed: 77 })),
    );
  });

  test('gives many kinds of country', () => {
    const kinds = new Set<string>();
    for (let i = 0; i < 200; i++) kinds.add(Sim.create({ players: 4, seed: i * 7919 }).place!.join());

    expect(kinds.size).toBeGreaterThan(25);
  });
});

describe('everyone who is sent to the far side of water', () => {
  /** Our first troops walk to the base opposite. Nobody else is there, and no wall. */
  function crossCountry(shape: ShapeName, players: number, seed: number) {
    const s = Sim.create({ players, seed, shape, climate: 'lakes' });
    s.nextDrop = 1e9;
    s.walls = [];
    s.troops = troopsOf(s, WE);
    const home = baseOf(s, WE);
    const goal = baseOf(s, Math.floor(players / 2));
    s.structs = [home];
    home.spawn = NEVER_TRAINS;
    const ideal = Sim.quickest(s, home.x, home.y, goal.x, goal.y).cost / Sim.RULES.troop.speed;
    send(s, WE, s.troops, [goal.x, goal.y]);

    let arrivedAt = Infinity;
    let stepsInDeepWater = 0;
    run(s, ideal * 1.5 + 10, () => {
      stepsInDeepWater += swimmersIn(s).length;
      const isAnyoneMoving = s.troops.some((troop) => troop.moving);
      if (!isAnyoneMoving) arrivedAt = Math.min(arrivedAt, s.t);
    });
    const missing = s.troops.filter((troop) => distance(troop, goal) >= 90).length;
    return { missing, stepsInDeepWater, timesIdeal: arrivedAt / ideal };
  }

  test.each<[ShapeName, number]>([
    ['mere', 2],
    ['mere', 6],
    ['narrows', 4],
    ['headlands', 7],
    ['bay', 5],
    ['continents', 2],
    ['continents', 6],
    ['isles', 4],
    ['ragged', 3],
    ['ragged', 7],
  ])('arrives in good time, and dry: %s, %i players', (shape, players) => {
    for (let seed = 1; seed <= 4; seed++) {
      const { missing, stepsInDeepWater, timesIdeal } = crossCountry(shape, players, seed);

      expect({ seed, missing, stepsInDeepWater }).toEqual({ seed, missing: 0, stepsInDeepWater: 0 });
      expect(timesIdeal, `seed ${seed}: times the ideal time`).toBeLessThan(1.4);
    }
  });
});

describe('a lake in the middle', () => {
  const withLake = () => Sim.create({ players: 2, seed: 3, shape: 'mere', climate: 'meadow' });

  test('stops those who are sent into it at the shore', () => {
    const s = withLake();

    send(s, WE, troopsOf(s, WE), middleOf(s));

    expect(troopsOf(s, WE).every((troop) => troop.moving)).toBe(true);
    expect(s.troops.filter((troop) => Sim.deep(s, troop.tx, troop.ty))).toEqual([]);
  });

  test('has nothing built in it', () => {
    const s = withLake();
    const [x, y] = middleOf(s);

    expect(Sim.blockedAt(s, WE, 'castle', x, y)).toBe('Water');
    expect(Sim.wallBlockedAt(s, WE, { x1: x, y1: y, x2: x + 40, y2: y })).toBe('Water');
  });
});

test.each<{ shape: ShapeName; seeds: number[] }>([
  { shape: 'mere', seeds: [60, 63] },
  { shape: 'narrows', seeds: [61, 64] },
  { shape: 'isles', seeds: [62, 65] },
])('nobody swims in whole wars on the map $shape', ({ shape, seeds }) => {
  let stepsInDeepWater = 0;
  for (const seed of seeds) {
    const s = Sim.create({ players: 3, seed, human: false, shape, climate: 'lakes' });
    run(s, 150, () => {
      AI.step(s, STEP);
      stepsInDeepWater += swimmersIn(s).length;
    });
  }

  expect(stepsInDeepWater).toBe(0);
});

test('a war that was saved before there were lakes carries on', () => {
  const saved: Sim.SavedState = savedAndLoaded(Sim.create({ players: 2, seed: 4, shape: 'plains' }));
  delete saved.coast;
  delete saved.lakes;

  const s = Sim.fit(saved);
  run(s, 5);

  expect(s.troops.length).toBeGreaterThan(0);
});

test('a war that was saved with boats out goes on without them, with everyone ashore', () => {
  const s = Sim.create({ players: 2, seed: 4, shape: 'mere' });
  const [x, y] = middleOf(s);
  // `as`: the game has neither any more.
  s.place![0] = 'sea' as ShapeName;
  Sim.addStruct(s, 'harbour' as StructKind, WE, 300, 300);
  for (const troop of s.troops) troop.sail = 0;
  Object.assign(s.troops[0], { x, y, sail: 1, moving: true, wp: [[x, y, 14, 1]] });

  Sim.fit(s);
  run(s, 5);

  expect(Sim.country(s)).toBeTruthy();
  expect(s.structs.filter((struct) => !Sim.RULES[struct.k])).toEqual([]);
  expect(swimmersIn(s)).toEqual([]);
});

test('players whose shores differ notice', () => {
  const s = Sim.create({ players: 2, seed: 4, shape: 'mere' });
  const before = Sim.mark(s);

  s.lakes[0][0][0]++;

  expect(Sim.mark(s)).not.toBe(before);
});

// A castle at the heart of each, a post on every land bridge, and teams of the same size on one each.
describe('continents', () => {
  const SEEDS = [1, 2, 3, 4, 5, 6];
  const teamsFor = (players: number) =>
    players % 2 === 1 ? null : Array.from({ length: players }, (_, i) => i % 2);
  const createWorld = (players: number, seed: number) =>
    Sim.create({ players, seed, shape: 'continents', teams: teamsFor(players) });

  test.each([2, 4, 5, 6, 8])('have castles far apart, and a barracks for each of %i players', (players) => {
    for (const seed of SEEDS) {
      const { structs } = createWorld(players, seed);
      const castles = structs.filter((struct) => struct.k === 'castle');
      const areCrowded = castles.some((a) => castles.some((b) => a !== b && distance(a, b) < 250));
      const barracks = structs.filter((struct) => struct.k === 'barracks').length;

      expect(castles.length, `seed ${seed}`).toBeGreaterThanOrEqual(2);
      expect({ seed, areCrowded, barracks }).toEqual({ seed, areCrowded: false, barracks: players });
    }
  });

  test('have teammates no further from each other than from rivals', () => {
    for (const seed of SEEDS) {
      const s = createWorld(4, seed);
      const wayBetween = (a: PlayerId, b: PlayerId) => {
        const [from, to] = [baseOf(s, a), baseOf(s, b)];
        return Sim.quickest(s, from.x, from.y, to.x, to.y).cost;
      };
      const toRival = wayBetween(0, 1);

      expect(wayBetween(0, 2), `seed ${seed}`).toBeLessThanOrEqual(toRival * 1.25);
      expect(wayBetween(1, 3), `seed ${seed}`).toBeLessThanOrEqual(toRival * 1.25);
    }
  });
});

const NUMBERS_OF_PLAYERS = [2, 3, 4, 5, 6, 7, 8];
const SEEDS = [1, 2, 3, 4];

test.each(NUMBERS_OF_PLAYERS)('a moat has a bridge for each of %i players', (players) => {
  const bridges = SEEDS.map((seed) => Sim.create({ players, seed, shape: 'moat' }).bridges.length);

  expect(bridges).toEqual(SEEDS.map(() => players));
});

// Or troops would find dry land in the sea.
test.each<ShapeName>(['continents', 'isles', 'ragged'])(
  'no shore of the shape %s crosses itself',
  (shape) => {
    /** The places at which two stretches of a shore cross that do not follow each other. */
    const findKnots = (shore: Outline) => {
      const stretches = shore.map((from, i) => ({ from, to: shore[(i + 1) % shore.length] }));
      return stretches.flatMap(({ from, to }, i) =>
        stretches
          .slice(i + 2)
          .filter((other) =>
            Sim.cross(...from, ...to, {
              x1: other.from[0],
              y1: other.from[1],
              x2: other.to[0],
              y2: other.to[1],
            }),
          )
          .map(() => from),
      );
    };

    for (const players of NUMBERS_OF_PLAYERS) {
      for (const seed of SEEDS) {
        const s = Sim.create({ players, seed, shape, climate: 'meadow' });
        const knots = [s.coast, ...s.lakes].flatMap(findKnots);
        expect({ players, seed, knots }).toEqual({ players, seed, knots: [] });
      }
    }
  },
);
