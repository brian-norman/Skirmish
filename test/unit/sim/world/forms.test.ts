// What hills, forests and lakes look like before they have a place.
import { describe, expect, test } from 'vitest';
import type { Circle, HillForm, WoodForm } from '../../../../src/sim/types.ts';
import { blank } from '../../../../src/sim/world/blank.ts';
import {
  chainOf,
  hillGrowth,
  lakeGrowth,
  placeForm,
  pondGrowth,
  woodGrowth,
} from '../../../../src/sim/world/forms.ts';

const LAST_TRY = 39;
const aState = (seed = 1) => blank({ players: 2, w: 1000, h: 800, seed });
const distance = (a: Circle, b: Circle) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const gaps = (chain: Circle[]) => chain.slice(1).map((circle, i) => distance(chain[i], circle));

describe('chainOf', () => {
  test.each([1, 4, 7])('a chain of %i has as many circles', (count) => {
    expect(chainOf(count, 50, 0.8, 0.2)).toHaveLength(count);
  });

  test('a straight one has its circles a step apart, with its middle at 0', () => {
    expect(chainOf(3, 50, 0.8, 0)).toEqual([
      [-40, 0, 50],
      [0, 0, 50],
      [40, 0, 50],
    ]);
  });

  test('a bent one has them all equally far apart, a little less than a step', () => {
    const [first, ...others] = gaps(chainOf(5, 50, 0.8, 0.5));

    for (const gap of others) expect(gap).toBeCloseTo(first, 6);
    expect(first).toBeGreaterThan(39);
    expect(first).toBeLessThan(40);
  });

  test('each circle gets its own share of the radius', () => {
    const radii = chainOf(4, 50, 0.8, 0.1, (i) => i + 1).map(([, , radius]) => radius);

    expect(radii).toEqual([50, 100, 150, 200]);
  });
});

describe('placeForm', () => {
  const FORM: Circle[] = [
    [0, 0, 80],
    [100, 0, 50],
    [0, 60, 40],
  ];

  test('moves a form without turning it', () => {
    expect(placeForm(FORM, 500, 300, 1, 0)).toEqual([
      [500, 300, 80],
      [600, 300, 50],
      [500, 360, 40],
    ]);
  });

  test('turns it clockwise by a quarter', () => {
    expect(placeForm(FORM, 500, 300, 0, 1)).toEqual([
      [500, 300, 80],
      [500, 400, 50],
      [440, 300, 40],
    ]);
  });

  test.each([0.3, 1, 2.5, 4])('turned by %d it keeps its shape, but for rounding', (angle) => {
    const turned = placeForm(FORM, 500, 300, Math.cos(angle), Math.sin(angle));

    FORM.forEach((circle, i) => {
      expect(turned[i][2]).toBe(circle[2]);
      expect(Math.abs(distance(turned[i], turned[0]) - distance(circle, FORM[0]))).toBeLessThanOrEqual(1.5);
    });
  });
});

describe('growths', () => {
  test.each<[HillForm, number, number]>([
    ['pair', 2, 2],
    ['tor', 1, 1],
    ['ridge', 4, 4],
    ['horns', 5, 5],
    ['range', 5, 7],
  ])('a hill of the form %s has %i to %i circles', (form, least, most) => {
    for (let seed = 1; seed <= 30; seed++) {
      const circles = hillGrowth(80, form)(aState(seed), 0).length;
      expect(circles).toBeGreaterThanOrEqual(least);
      expect(circles).toBeLessThanOrEqual(most);
    }
  });

  test.each<[WoodForm, number, number]>([
    ['clump', 4, 4],
    ['grove', 2, 2],
    ['belt', 5, 6],
    ['great', 7, 7],
  ])('a forest of the form %s has %i to %i circles', (form, least, most) => {
    for (let seed = 1; seed <= 30; seed++) {
      const circles = woodGrowth(false, form)(aState(seed), 0).length;
      expect(circles).toBeGreaterThanOrEqual(least);
      expect(circles).toBeLessThanOrEqual(most);
    }
  });

  test('after many tries hills and forests are small', () => {
    expect(hillGrowth(80, 'range')(aState(), LAST_TRY)).toHaveLength(2);
    expect(woodGrowth(true, 'great')(aState(), LAST_TRY)).toHaveLength(4);
  });

  test('a growth keeps the form it has drawn', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = aState(seed);
      const growth = hillGrowth(80);
      const first = growth(s, 0).length;
      const second = growth(s, 1).length;
      // Only a range could differ from itself, and that is never drawn unasked
      expect(second).toBe(first);
    }
  });

  test('a lake asks for less room at every try, but for never less than a lake needs', () => {
    const s = aState();
    const growth = lakeGrowth(s, 230);

    const radii = Array.from({ length: 40 }, (_, tries) => growth(s, tries)[0][2]);

    expect(radii[0]).toBeGreaterThanOrEqual(230 * 0.96);
    expect(radii[39]).toBeLessThan(82 + 24);
    expect(Math.min(...radii)).toBeGreaterThanOrEqual(82);
  });

  test('a pond is one small circle', () => {
    const [[, , radius], ...others] = pondGrowth(aState(), 0);

    expect(others).toHaveLength(0);
    expect(radius).toBeGreaterThanOrEqual(50);
    expect(radius).toBeLessThan(72);
  });
});
