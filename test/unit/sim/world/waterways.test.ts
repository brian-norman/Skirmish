// Rivers, moats and bridges. That everyone can walk to everyone else is in ../../maps/shapes.ts.
import { describe, expect, test } from 'vitest';
import { offMap } from '../../../../src/sim/placement.ts';
import { riverDist } from '../../../../src/sim/ground/river.ts';
import { RULES } from '../../../../src/sim/rules.ts';
import { addStruct } from '../../../../src/sim/things.ts';
import { blank } from '../../../../src/sim/world/blank.ts';
import { create } from '../../../../src/sim/world/create.ts';
import { makeBridges, makeMoat, makeRiver } from '../../../../src/sim/world/waterways.ts';

const WIDTH = 2000;
const HEIGHT = 1500;
const RING_TURN = 0.7;
const PLAYERS = [2, 3, 4, 5, 6, 7, 8];
const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);

/** A map with nothing but bases, on a ring round the middle as `create` has them. */
function mapWithBases(players: number, seed: number) {
  const s = blank({ players, w: WIDTH, h: HEIGHT, seed });
  for (let id = 0; id < players; id++) {
    const angle = RING_TURN + (id * 2 * Math.PI) / players;
    const x = WIDTH / 2 + Math.cos(angle) * (WIDTH / 2 - 205);
    const y = HEIGHT / 2 + Math.sin(angle) * (HEIGHT / 2 - 205);
    addStruct(s, 'base', id, x, y);
  }
  return s;
}

describe('makeRiver', () => {
  test.each(PLAYERS)('with %i players it crosses the map and spares every gate', (players) => {
    for (const seed of SEEDS) {
      const s = mapWithBases(players, seed);

      makeRiver(s, RING_TURN);

      if (!s.river.length) continue; // it kept coming too near
      expect(offMap(s, ...s.river[0]), 'it begins off the map').toBe(true);
      expect(offMap(s, ...s.river.at(-1)!), 'it ends off the map').toBe(true);
      expect(s.river.some(([x, y]) => !offMap(s, x, y))).toBe(true);
      for (const base of s.structs) {
        const toBank = riverDist(s, base.x, base.y) - RULES.river.width / 2;
        expect(toBank).toBeGreaterThan(RULES.gate.radius + 25);
      }
    }
  });

  test('most countries that ask for a river get one', () => {
    const maps = PLAYERS.flatMap((players) => SEEDS.map((seed) => mapWithBases(players, seed)));

    for (const s of maps) makeRiver(s, RING_TURN);

    const withRiver = maps.filter((s) => s.river.length).length;
    expect(withRiver / maps.length).toBeGreaterThan(0.8);
  });

  test('gives up when a base is in the way wherever it runs', () => {
    const s = mapWithBases(2, 1);
    for (let x = 100; x < WIDTH; x += 200) {
      for (let y = 100; y < HEIGHT; y += 200) addStruct(s, 'base', 0, x, y);
    }

    makeRiver(s, RING_TURN);

    expect(s.river).toEqual([]);
  });
});

describe('makeMoat', () => {
  test('is closed, and runs round the middle at about the same distance', () => {
    const s = mapWithBases(4, 1);

    makeMoat(s);

    expect(s.river.at(-1)).toEqual(s.river[0]);
    for (const [x, y] of s.river) {
      const far = Math.hypot((x - WIDTH / 2) / (WIDTH * 0.175), (y - HEIGHT / 2) / (HEIGHT * 0.21));
      expect(far).toBeGreaterThan(0.89);
      expect(far).toBeLessThan(1.11);
    }
  });
});

describe('makeBridges', () => {
  test.each([
    [2, 2],
    [3, 2],
    [4, 3],
    [5, 3],
    [6, 4],
    [8, 4],
  ])('over a clear river, %i players get %i bridges', (players, count) => {
    const s = blank({ players, w: 3000, h: 1500, seed: 1 });
    s.river = Array.from({ length: 40 }, (_, i) => [i * 80 - 60, 700]);

    makeBridges(s);

    expect(s.bridges).toHaveLength(count);
    for (const [, y, acrossX, acrossY] of s.bridges) {
      expect(y).toBe(700);
      expect(Math.abs(acrossX), 'one walks straight across').toBe(0);
      expect(acrossY).toBe(1);
    }
  });

  test('bridges keep apart from each other and clear of the bases', () => {
    for (const players of PLAYERS) {
      for (const seed of SEEDS) {
        const s = mapWithBases(players, seed);
        makeRiver(s, RING_TURN);
        makeBridges(s);

        s.bridges.forEach(([x, y], i) => {
          const others = s.bridges.slice(i + 1);
          expect(others.every((other) => Math.hypot(other[0] - x, other[1] - y) >= 260)).toBe(true);
          const toBases = s.structs.map((base) => Math.hypot(base.x - x, base.y - y));
          expect(Math.min(...toBases)).toBeGreaterThanOrEqual(RULES.gate.radius + 70);
        });
      }
    }
  });

  test.each(PLAYERS)('round a moat, each of %i bases has the nearest bridge to itself', (players) => {
    for (const seed of SEEDS) {
      const s = create({ players, seed, shape: 'moat' });
      const bases = s.structs.filter((building) => building.k === 'base');

      const nearest = bases.map((base) => {
        const distances = s.bridges.map(([x, y]) => Math.hypot(x - base.x, y - base.y));
        return distances.indexOf(Math.min(...distances));
      });

      expect(nearest).toEqual(bases.map((_, seat) => seat));
    }
  });
});
