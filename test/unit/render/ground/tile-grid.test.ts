// Which tiles cover the screen, in which order they are painted, and where they go.
import { describe, expect, test } from 'vitest';
import { isMadeFrom } from '../../../../src/render/ground/made-from.ts';
import {
  columnOf,
  type GroundView,
  missingTiles,
  placeOfTile,
  rowOf,
  sortFromMiddle,
  tileKey,
  tilesInView,
  tilesOf,
} from '../../../../src/render/ground/tile-grid.ts';

/** A screen of 1000 by 600 with this place in its middle. */
function viewOf(x: number, y: number, scale = 1): GroundView {
  const width = 1000;
  const height = 600;
  return { x, y, scale, width, height, mapLeft: width / 2 - x * scale, mapTop: height / 2 - y * scale };
}

const tilesAt = (scale: number, ...painted: [number, number][]) => ({
  k: scale,
  tiles: new Map(painted.map(([i, j]) => [tileKey(i, j), 'painted'])),
});

test.each([
  [0, 0],
  [3, 7],
  [-1, 0],
  [0, -1],
  [-5, -9],
  [40, 2047],
])('tile (%i, %i) has a number that leads back to it', (i, j) => {
  const key = tileKey(i, j);

  expect(columnOf(key) + 0).toBe(i);
  expect(rowOf(key) + 0).toBe(j);
});

describe('the tiles on the screen', () => {
  test.each([
    { name: 'as painted', scale: 1, tileScale: 1, margin: 0, range: [1, 0, 6, 4] },
    { name: 'with a margin', scale: 1, tileScale: 1, margin: 300, range: [0, -1, 7, 5] },
    { name: 'zoomed in, with sharp tiles', scale: 2, tileScale: 2, margin: 0, range: [5, 2, 9, 6] },
    { name: 'zoomed in, with the old tiles', scale: 2, tileScale: 1, margin: 0, range: [2, 1, 5, 3] },
    { name: 'zoomed out, with the old tiles', scale: 0.5, tileScale: 1, margin: 0, range: [-1, -1, 8, 5] },
  ])('$name', ({ scale, tileScale, margin, range }) => {
    expect(tilesInView(viewOf(900, 500, scale), { k: tileScale }, margin)).toEqual(range);
  });

  test.each([0.3, 0.77, 1, 1.9])('leave no part of it bare at a scale of %d', (scale) => {
    const view = viewOf(777.7, 333.3, scale);
    const set = tilesAt(1);

    const places = tilesOf(tilesInView(view, set, 0)).map(([i, j]) => placeOfTile(view, set, i, j));
    const left = Math.min(...places.map(([x]) => x));
    const top = Math.min(...places.map(([, y]) => y));
    const right = Math.max(...places.map(([x, , width]) => x + width));
    const bottom = Math.max(...places.map(([, y, , height]) => y + height));

    expect(left).toBeLessThanOrEqual(0);
    expect(top).toBeLessThanOrEqual(0);
    expect(right).toBeGreaterThanOrEqual(view.width);
    expect(bottom).toBeGreaterThanOrEqual(view.height);
  });

  test('come column by column, without the last of the range', () => {
    expect(tilesOf([1, 5, 3, 7])).toEqual([
      [1, 5],
      [1, 6],
      [2, 5],
      [2, 6],
    ]);
  });
});

describe('the tiles still to be painted', () => {
  const view = viewOf(256, 256, 1); // tiles -1 to 2 across and -1 to 2 down

  test('are all of them at first', () => {
    expect(missingTiles(view, tilesAt(1), 0)).toHaveLength(16);
  });

  test('are those without a picture', () => {
    const set = tilesAt(1, [0, 0], [1, 1], [50, 50]);

    const missing = missingTiles(view, set, 0);

    expect(missing).toHaveLength(14);
    expect(missing).not.toContainEqual([0, 0]);
    expect(missing).not.toContainEqual([1, 1]);
  });

  test('begin in the middle of the screen', () => {
    const onTile = viewOf(1.5 * 256, 2.5 * 256);
    const missing = missingTiles(onTile, tilesAt(1), 0);

    sortFromMiddle(missing, onTile, { k: 1 });

    expect(missing[0]).toEqual([1, 2]);
    const distances = missing.map(([i, j]) => Math.hypot(i - 1, j - 2));
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
  });
});

describe('where a tile goes', () => {
  test('is where its part of the map is', () => {
    expect(placeOfTile(viewOf(500, 300), { k: 1 }, 1, 2)).toEqual([256, 512, 256, 256]);
  });

  test('is in whole pixels, and the size of the tile, when it is as painted', () => {
    expect(placeOfTile(viewOf(500.4, 300.7), { k: 1 }, 1, 2)).toEqual([256, 511, 256, 256]);
  });

  test.each([0.37, 0.81, 1.23, 1.59])('leaves no line between two tiles, stretched %d times', (scale) => {
    const view = viewOf(433.3, 291.9, scale);

    for (let i = -3; i < 6; i++) {
      const [x, y, width, height] = placeOfTile(view, { k: 1 }, i, i);
      const [nextX, nextY] = placeOfTile(view, { k: 1 }, i + 1, i + 1);

      expect(x + width).toBe(nextX);
      expect(y + height).toBe(nextY);
      expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
    }
  });
});

describe('what was painted', () => {
  const woods = [[1, 2, 3]];

  test('holds for the very same things', () => {
    expect(isMadeFrom({ of: ['palette', undefined, woods, 1] }, ['palette', undefined, woods, 1])).toBe(true);
  });

  test.each<[change: string, sources: unknown[]]>([
    ['other colours', ['night palette', undefined, woods, 1]],
    ['another list, though it looks the same', ['palette', undefined, [[1, 2, 3]], 1]],
    ['a list that has grown', ['palette', undefined, woods, 2]],
  ])('is stale with %s', (_, sources) => {
    expect(isMadeFrom({ of: ['palette', undefined, woods, 1] }, sources)).toBe(false);
  });
});
