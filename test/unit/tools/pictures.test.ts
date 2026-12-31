// How two pictures are compared, pixel by pixel (tools/lab/pictures/difference.ts).
import { expect, test } from 'vitest';
import { difference } from '../../../tools/lab/pictures/difference.ts';

type Pixel = [red: number, green: number, blue: number, alpha: number];
const GREEN: Pixel = [10, 200, 50, 255];
const BLUE: Pixel = [10, 200, 51, 255];
const GLASS: Pixel = [10, 200, 50, 254];
const RED: Pixel = [255, 0, 0, 255];
/** Green as it is where nothing differs. */
const PALE_GREEN: Pixel = [202, 240, 210, 255];

const pictureOf = (...pixels: Pixel[]) => new Uint8ClampedArray(pixels.flat());

test('the same picture has no difference, and turns pale', () => {
  const same = pictureOf(GREEN, GREEN);

  const { count, picture } = difference(same, same, 2);

  expect.soft(count).toBe(0);
  expect.soft(picture).toEqual(pictureOf(PALE_GREEN, PALE_GREEN));
  expect.soft(same, 'the picture itself is left alone').toEqual(pictureOf(GREEN, GREEN));
});

test.each([
  { name: 'one shade of one colour', other: BLUE },
  { name: 'how much shines through', other: GLASS },
])('a pixel differs by $name', ({ other }) => {
  const { count, box, picture } = difference(pictureOf(GREEN, GREEN), pictureOf(GREEN, other), 2);

  expect.soft(count).toBe(1);
  expect.soft(box).toEqual([1, 0, 1, 0]);
  expect.soft(picture).toEqual(pictureOf(PALE_GREEN, RED));
});

test('the box holds every pixel that differs', () => {
  const before = pictureOf(...Array<Pixel>(12).fill(GREEN));
  // Three rows of four, and two that differ: (2, 0) and (1, 2).
  const after = pictureOf(...Array.from({ length: 12 }, (_, i) => (i === 2 || i === 9 ? BLUE : GREEN)));

  const { count, box } = difference(before, after, 4);

  expect.soft(count).toBe(2);
  expect.soft(box).toEqual([1, 0, 2, 2]);
});
