// The shapes from which the maps of missions are laid out.
import { describe, expect, test } from 'vitest';
import { RULES } from '../../../src/sim.ts';
import type { Point } from '../../../src/sim.ts';
import { grove, pond, smoothShore } from '../../../src/campaign/maps/landscape.ts';
import { addBarracks, addBase, addCrowd, addWalls, wallArc } from '../../../src/campaign/maps/settlements.ts';
import { orchardWall } from '../../../src/campaign/maps/twins-orchard.ts';
import { smallMission } from './small-mission.ts';

const between = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const areWhole = (numbers: number[]) => numbers.every(Number.isInteger);

describe('wallArc', () => {
  test('goes from one angle to the other, 0 being east and 90 south', () => {
    const pieces = wallArc(500, 500, 100, 0, 90);
    const [first] = pieces;
    const last = pieces[pieces.length - 1];

    expect([first.x1, first.y1].map(Math.round)).toEqual([600, 500]);
    expect([last.x2, last.y2].map(Math.round)).toEqual([500, 600]);
  });

  test('has no gap between its pieces, each about 39 long and on the circle', () => {
    const pieces = wallArc(500, 500, 128, 115, 245);

    for (const [i, { x1, y1, x2, y2 }] of pieces.entries()) {
      expect(between([x1, y1], [x2, y2])).toBeCloseTo(39, -1);
      expect(between([x1, y1], [500, 500])).toBeCloseTo(128);
      if (i) expect([x1, y1]).toEqual([pieces[i - 1].x2, pieces[i - 1].y2]);
    }
  });
});

test('smoothShore goes through every point given, in short straight pieces of whole numbers', () => {
  const points: Point[] = [
    [0, 0],
    [100, 0],
    [160, 80],
    [160, 300],
  ];

  const shore = smoothShore(points);

  for (const point of points) expect(shore).toContainEqual(point);
  expect(shore[0]).toEqual(points[0]);
  expect(shore[shore.length - 1]).toEqual(points[3]);
  for (let i = 1; i < shore.length; i++) expect(between(shore[i - 1], shore[i])).toBeLessThan(40);
  expect(areWhole(shore.flat())).toBe(true);
});

test('pond is a closed shape of whole numbers, wider than it is high', () => {
  const outline = pond(500, 400, 100);
  const width = Math.max(...outline.map(([x]) => x)) - Math.min(...outline.map(([x]) => x));
  const height = Math.max(...outline.map(([, y]) => y)) - Math.min(...outline.map(([, y]) => y));

  expect(outline).toHaveLength(24);
  expect(areWhole(outline.flat())).toBe(true);
  expect(width).toBeGreaterThan(height);
  for (const corner of outline) expect(between(corner, [500, 400])).toBeLessThanOrEqual(106);
});

test('grove is four circles that overlap, the first the biggest', () => {
  const [biggest, ...others] = grove(300, 300, 50);

  expect(biggest).toEqual([300, 300, 50]);
  expect(others).toHaveLength(3);
  for (const [x, y, radius] of others) {
    expect(radius).toBeLessThan(50);
    expect(between([x, y], [300, 300])).toBeLessThan(50 + radius);
    expect(areWhole([x, y, radius])).toBe(true);
  }
});

test('orchardWall runs straight from north to south, with one gap in the middle', () => {
  const pieces = orchardWall();
  const gaps = pieces.slice(1).filter((piece, i) => piece.y1 !== pieces[i].y2);

  expect(pieces.every(({ x1, x2 }) => x1 === 730 && x2 === 730)).toBe(true);
  expect([pieces[0].y1, pieces[pieces.length - 1].y2]).toEqual([80, 720]);
  expect(gaps.map(({ y1 }) => y1)).toEqual([400]);
});

describe('settlements', () => {
  test('a crowd stands round its middle, and never over the edge of the map', () => {
    const s = smallMission();

    addCrowd(s, 0, 30, 1000, 1000);
    addCrowd(s, 1, 30, 5, 1995);

    const [ours, theirs] = [0, 1].map((owner) => s.troops.filter((troop) => troop.o === owner));
    expect(ours).toHaveLength(30);
    expect(ours.every(({ x, y }) => between([x, y], [1000, 1000]) < 80)).toBe(true);
    expect(theirs.every(({ x, y }) => x >= 12 && y <= s.h - 12)).toBe(true);
  });

  test('a base comes with a closed ring of walls and its troops', () => {
    const s = smallMission();

    addBase(s, 1, 1000, 1000, 9);

    expect(s.structs).toMatchObject([{ k: 'base', o: 1, x: 1000, y: 1000 }]);
    expect(s.troops).toHaveLength(9);
    expect(s.walls.length).toBeGreaterThan(5);
    for (const wall of s.walls) {
      expect(wall.o).toBe(1);
      expect(between([wall.x1, wall.y1], [1000, 1000])).toBeCloseTo(RULES.gate.radius);
    }
  });

  test('barracks stand at every spot, empty unless a number is given', () => {
    const s = smallMission();

    addBarracks(s, -1, [[300, 300]]);
    addBarracks(
      s,
      1,
      [
        [900, 300],
        [900, 900],
      ],
      4,
    );

    expect(s.structs.map(({ k, o }) => [k, o])).toEqual([
      ['barracks', -1],
      ['barracks', 1],
      ['barracks', 1],
    ]);
    expect(s.troops).toHaveLength(8);
  });

  test('walls go up in the order given', () => {
    const s = smallMission();
    const pieces = wallArc(1000, 1000, 100, 0, 90);

    addWalls(s, 1, pieces);

    expect(s.walls).toMatchObject(pieces);
  });
});
