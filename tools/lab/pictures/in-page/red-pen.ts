// Marks where two pictures differ. It runs in a page, which can read pictures.
import { difference, type Box } from '../difference.ts';

/** What two pictures have not in common, and a picture of it as an address that holds all of it. */
export interface MarkedDifference {
  count: number;
  box: Box;
  picture: string;
}

/** The pixels of a picture, and a canvas with it. */
async function read(address: string) {
  const image = new Image();
  image.src = address;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const g = canvas.getContext('2d', { willReadFrequently: true })!; // it has no other kind of context
  g.drawImage(image, 0, 0);
  return { canvas, g, pixels: g.getImageData(0, 0, canvas.width, canvas.height).data };
}

/** Compares two pictures, given as such addresses. */
export async function markDifference(before: string, after: string): Promise<MarkedDifference> {
  const was = await read(before);
  const { canvas, g, pixels } = await read(after);
  const { count, box, picture } = difference(was.pixels, pixels, canvas.width);
  g.putImageData(new ImageData(picture, canvas.width), 0, 0);
  return { count, box, picture: canvas.toDataURL() };
}
