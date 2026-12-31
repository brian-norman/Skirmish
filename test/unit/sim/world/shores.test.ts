// Lakes, coasts, and the shores traced from a field.
import { describe, expect, test } from 'vitest';
import { cross, inside, segDist } from '../../../../src/sim/geometry.ts';
import { RULES } from '../../../../src/sim/rules.ts';
import { addStruct } from '../../../../src/sim/things.ts';
import type { Outline, State } from '../../../../src/sim/types.ts';
import { blank } from '../../../../src/sim/world/blank.ts';
import { SHAPES } from '../../../../src/sim/world/countries.ts';
import { landStrip } from '../../../../src/sim/world/fields.ts';
import { mould } from '../../../../src/sim/world/mould.ts';
import { lakeOutline, makeCoast } from '../../../../src/sim/world/shores.ts';

const WIDTH = 2000;
const HEIGHT = 1600;
const RING_TURN = 0.4;

/** A map with nothing but bases, on a ring round the middle as `create` has them. */
function mapWithBases(players: number, seed = 1) {
  const s = blank({ players, w: WIDTH, h: HEIGHT, seed });
  for (let id = 0; id < players; id++) {
    const angle = RING_TURN + (id * 2 * Math.PI) / players;
    const x = WIDTH / 2 + Math.cos(angle) * (WIDTH / 2 - 205);
    const y = HEIGHT / 2 + Math.sin(angle) * (HEIGHT / 2 - 205);
    addStruct(s, 'base', id, x, y);
  }
  return s;
}

/** The stretches of an outline, the one that closes it included. */
const stretches = (outline: Outline) =>
  outline.map(([x1, y1], i) => {
    const [x2, y2] = outline[(i + 1) % outline.length];
    return { x1, y1, x2, y2 };
  });

const crossesItself = (outline: Outline) =>
  stretches(outline).some((a, i, all) => all.slice(i + 2).some((b) => cross(a.x1, a.y1, a.x2, a.y2, b)));

const longestStretch = (outline: Outline) =>
  Math.max(...stretches(outline).map(({ x1, y1, x2, y2 }) => Math.hypot(x2 - x1, y2 - y1)));

const toShore = (outline: Outline, x: number, y: number) =>
  Math.min(...stretches(outline).map(({ x1, y1, x2, y2 }) => segDist(x, y, x1, y1, x2, y2)));

describe('lakeOutline', () => {
  const s = () => blank({ players: 2, w: WIDTH, h: HEIGHT, seed: 9 });

  test('goes all the way round its middle, within the wobble it was given', () => {
    const lake = lakeOutline(s(), 700, 600, 100, 0.06);

    expect(inside(lake, 700, 600)).toBe(true);
    expect(crossesItself(lake)).toBe(false);
    for (const [x, y] of lake) expect(Math.hypot(x - 700, y - 600)).toBeLessThanOrEqual(100 * 1.12 + 1);
  });

  test.each([
    { radius: 50, corners: 18 },
    { radius: 400, corners: 50 },
  ])('a lake of radius $radius has $corners corners', ({ radius, corners }) => {
    expect(lakeOutline(s(), 700, 600, radius, 0.05)).toHaveLength(corners);
  });
});

describe('makeCoast', () => {
  const COASTS = Object.values(SHAPES).filter((shape) => shape.coast);
  const cases = COASTS.flatMap((shape) => [2, 3, 5, 8].map((players) => ({ shape, players })));

  test.each(cases)('$shape.name with $players players is sound', ({ shape, players }) => {
    for (let seed = 1; seed <= 10; seed++) {
      const s = mapWithBases(players, seed);

      makeCoast(s, RING_TURN, shape);

      expect(s.coast).toHaveLength(120);
      expect(longestStretch(s.coast), 'its shore has no jumps').toBeLessThan(600);
      for (const [x, y] of s.coast) {
        expect(x >= 10 && x <= WIDTH - 10 && y >= 10 && y <= HEIGHT - 10, 'it is on the map').toBe(true);
      }
      for (const { x, y } of s.structs) {
        expect(inside(s.coast, x, y), 'every base is on land').toBe(true);
        expect(toShore(s.coast, x, y), 'there is a way round every gate').toBeGreaterThan(
          RULES.gate.radius + 24,
        );
      }
    }
  });

  test('bays bite between bases, never at one', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = mapWithBases(5, seed);
      makeCoast(s, RING_TURN, SHAPES.headlands);

      for (let seat = 0; seat < 5; seat++) {
        const far = (seats: number) => {
          const angle = RING_TURN + ((seat + seats) * 2 * Math.PI) / 5;
          let share = 0;
          const isLand = () =>
            inside(
              s.coast,
              WIDTH / 2 + Math.cos(angle) * share * WIDTH,
              HEIGHT / 2 + Math.sin(angle) * share * HEIGHT,
            );
          while (isLand()) share += 0.01;
          return share;
        };
        expect(far(0.5)).toBeLessThan(far(0));
      }
    }
  });
});

describe('mould', () => {
  const circle = (x: number, y: number, radius: number) => (atX: number, atY: number) =>
    landStrip(atX, atY, [x, y], [x, y], radius);
  const emptyMap = () => blank({ players: 0, w: WIDTH, h: HEIGHT });
  const everyOutline = (s: State) => [s.coast, ...s.lakes];

  test('traces one island, closed and smooth', () => {
    const s = emptyMap();

    mould(s, circle(1000, 800, 500));

    expect(s.lakes).toHaveLength(0);
    expect(crossesItself(s.coast)).toBe(false);
    expect(longestStretch(s.coast)).toBeLessThan(80);
    for (const [x, y] of s.coast) expect(Math.abs(Math.hypot(x - 1000, y - 800) - 500)).toBeLessThan(5);
  });

  test('keeps only the biggest land', () => {
    const s = emptyMap();
    const big = circle(600, 800, 400);
    const small = circle(1600, 800, 200);

    mould(s, (x, y) => Math.max(big(x, y), small(x, y)));

    expect(inside(s.coast, 600, 800)).toBe(true);
    expect(inside(s.coast, 1600, 800)).toBe(false);
    expect(s.lakes).toHaveLength(0);
  });

  test.each([
    { name: 'a hole becomes a lake', radius: 150, lakes: 1 },
    { name: 'a puddle does not', radius: 50, lakes: 0 },
  ])('$name', ({ radius, lakes }) => {
    const s = emptyMap();
    const land = circle(1000, 800, 600);
    const hole = circle(1000, 800, radius);

    mould(s, (x, y) => Math.min(land(x, y), -hole(x, y)));

    expect(s.lakes).toHaveLength(lakes);
  });

  test('an island in a lake is left out', () => {
    const s = emptyMap();
    const land = circle(1000, 800, 700);
    const hole = circle(1000, 800, 400);
    const island = circle(1000, 800, 150);

    mould(s, (x, y) => Math.max(Math.min(land(x, y), -hole(x, y)), island(x, y)));

    expect(s.lakes).toHaveLength(1);
    expect(inside(s.lakes[0], 1000, 800)).toBe(true);
  });

  test('gives every base land round its gate, even in the sea', () => {
    const s = blank({ players: 1, w: WIDTH, h: HEIGHT });
    addStruct(s, 'base', 0, 1000, 800);

    mould(s, () => -500);

    expect(inside(s.coast, 1000, 800)).toBe(true);
    expect(toShore(s.coast, 1000, 800)).toBeGreaterThan(RULES.gate.radius + 24);
  });

  test('keeps sea all along the edge of the map, and leaves whole numbers', () => {
    const s = emptyMap();

    mould(s, () => 1000);

    for (const [x, y] of everyOutline(s).flat()) {
      expect(x >= 10 && x <= WIDTH - 10 && y >= 10 && y <= HEIGHT - 10).toBe(true);
      expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
    }
  });

  test('leaves the map alone when there is no land', () => {
    const s = emptyMap();

    mould(s, () => -1);

    expect(everyOutline(s)).toEqual([[]]);
  });
});
