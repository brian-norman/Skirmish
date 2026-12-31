// Where terraces, cracks, grass and trees stand on hills and in forests.
import { describe, expect, test } from 'vitest';
import { reliefOf, treesOf } from '../../../../src/render/ground/landforms.ts';
import { create, RULES } from '../../../../src/sim.ts';
import type { Circle } from '../../../../src/sim/types.ts';

const HILLS: Circle[] = [
  [300, 300, 120],
  [400, 340, 90],
  [900, 200, 40],
];
const WOODS: Circle[] = [
  [300, 300, 100],
  [380, 330, 80],
  [900, 200, 45],
];

const real = create({ players: 4, seed: 7 });

/** How far a place is inside the circle that holds it best. Below 0 it is in none. */
const depthIn = (circles: Circle[], x: number, y: number) =>
  Math.max(...circles.map(([cx, cy, radius]) => radius - Math.hypot(x - cx, y - cy)));

describe.each([
  ['three hills', HILLS],
  ['the hills of a real map', real.hills],
])('%s', (_, hills) => {
  const relief = reliefOf([...hills]);

  test('have a terrace for each ring of the rules, exactly there', () => {
    expect(relief.steps).toHaveLength(RULES.hill.rings.length);
    relief.steps.forEach(({ rings }, level) => {
      expect(rings.map(([x, y, radius]) => [x, y, radius])).toEqual(
        hills.map(([x, y, radius]) => [x, y, radius * RULES.hill.rings[level]]),
      );
    });
  });

  test('have rock faces from 6 to 13 high', () => {
    for (const { rings } of relief.steps) {
      for (const [, , , drop] of rings) {
        expect(drop).toBeGreaterThanOrEqual(6);
        expect(drop).toBeLessThanOrEqual(13);
      }
    }
  });

  test('have cracks that begin at the southern edge of a terrace and end within its rock face', () => {
    for (const { rings, cracks } of relief.steps) {
      expect(cracks.length).toBeGreaterThan(rings.length);
      for (const [x, y, , dy] of cracks) {
        const ring = rings.find(
          ([cx, cy, radius]) => y >= cy && Math.abs(Math.hypot(x - cx, y - cy) - radius) < 1e-6,
        );
        expect(ring).toBeDefined();
        expect(dy).toBeGreaterThan(0);
        expect(dy).toBeLessThanOrEqual(ring![3]);
      }
    }
  });

  test('have grass inside the hill, clear of all edges and not crowded', () => {
    const { tufts } = relief;

    expect(tufts.length).toBeGreaterThan(0);
    tufts.forEach(([x, y], i) => {
      expect(depthIn(hills, x, y)).toBeGreaterThan(7);
      for (const [cx, cy, radius] of hills) {
        for (const share of RULES.hill.rings) {
          if (y < cy) expect(Math.abs(Math.hypot(x - cx, y - cy) - radius * share)).toBeGreaterThan(7);
        }
      }
      for (const [otherX, otherY] of tufts.slice(i + 1)) {
        expect(Math.hypot(x - otherX, y - otherY)).toBeGreaterThanOrEqual(17);
      }
    });
  });
});

describe.each([
  ['three forests', WOODS],
  ['the forests of a real map', real.woods],
])('%s', (_, woods) => {
  const { all: trees } = treesOf([...woods]);

  test('have trees that stand inside, with foot and top', () => {
    expect(trees.length).toBeGreaterThan(woods.length);
    for (const [x, y, size] of trees) {
      expect(depthIn(woods, x, y)).toBeGreaterThan(5);
      expect(depthIn(woods, x, y - 17 * size)).toBeGreaterThan(1);
    }
  });

  test('have trees of about the usual size', () => {
    for (const [, , size] of trees) {
      expect(size).toBeGreaterThanOrEqual(0.8);
      expect(size).toBeLessThan(1.25);
    }
  });

  test('have no two trees in one place', () => {
    trees.forEach(([x, y], i) => {
      for (const [otherX, otherY] of trees.slice(i + 1)) {
        expect(Math.hypot(x - otherX, y - otherY)).toBeGreaterThanOrEqual(14.5);
      }
    });
  });
});

describe.each([
  ['hills', reliefOf],
  ['forests', treesOf],
])('what is worked out for %s', (_, workOut) => {
  test('is kept for as long as the war has the same list', () => {
    const list = [...HILLS];

    expect(workOut(list)).toBe(workOut(list));
  });

  test('is worked out again when the list has grown', () => {
    const list = [...HILLS];
    const before = workOut(list);
    list.push([600, 600, 60]);

    expect(workOut(list)).not.toBe(before);
    expect(workOut(list).n).toBe(4);
  });

  test('is the same for another list with the same places', () => {
    const first = workOut([...HILLS]);
    const second = workOut([...HILLS]);

    expect(second).not.toBe(first);
    expect(second).toEqual(first);
  });

  test('is nothing much where there are none', () => {
    expect(workOut([]).n).toBe(0);
  });
});
