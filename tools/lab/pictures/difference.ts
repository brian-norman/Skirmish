// Where two pictures differ. It is used in the page and in Node, so it knows nothing of either.

/** The smallest box that holds every pixel that differs, both ends included. */
export type Box = [left: number, top: number, right: number, bottom: number];
export interface Difference {
  /** How many pixels differ. */
  count: number;
  box: Box;
  /** The second picture, pale, with those pixels in red. */
  picture: Uint8ClampedArray<ArrayBuffer>;
}

const RED = [255, 0, 0, 255];

/** Compares two pictures of the same size, given as red, green, blue and alpha of every pixel. */
export function difference(before: Uint8ClampedArray, after: Uint8ClampedArray, width: number): Difference {
  const picture = new Uint8ClampedArray(after);
  const box: Box = [Infinity, Infinity, -1, -1];
  let count = 0;
  for (let i = 0; i < after.length; i += 4) {
    if (RED.every((_, part) => before[i + part] === after[i + part])) {
      for (let j = 0; j < 3; j++) picture[i + j] = 200 + after[i + j] / 5;
      continue;
    }
    count++;
    const x = (i / 4) % width;
    const y = Math.floor(i / 4 / width);
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
    picture.set(RED, i);
  }
  return { count, box, picture };
}
