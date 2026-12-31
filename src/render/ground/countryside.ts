// The soft colours of the country round forests, ponds and hills.
import type { SeenWar } from '../../seen.ts';
import type { Circle, Outline } from '../../sim/types.ts';
import type { Halo, Palette, Countryside } from '../types.ts';
import { isMadeFrom } from './made-from.ts';

/** Map units to a pixel of the small picture of the country. */
const COUNTRYSIDE_CELL = 8;

/** A lake with a larger radius than this is no pond, and colours nothing. In map units, like the next three. */
const LARGEST_POND = 130;

/** How far beyond its edge a forest or pond makes the country greener, and a hill drier. */
const GREEN_BEYOND = 190;
const DRY_BEYOND = 180;
/** A forest reaches farther the larger it is: so many times its radius. */
const WOOD_REACHES = 1.4;

/** How much one forest, pond or hill colours the ground in its middle: a share. */
const HALO_STRENGTH = 0.12;
/** How soon more of them stop making a difference. */
const CROWDING = 1.4;

/** The last one that was worked out. */
let lastCountryside: Countryside | null = null;

/**
 * The country round about takes after what is in it: greener towards forests and ponds, drier towards hills, so that regions can be told apart from
 * far off. Soft and pale, so that the edges that matter stay the ones you see. Being so soft, it is worked out once, small, and stretched: gradients
 * in every tile are slow, and the browser's own are speckled, which shows when stretched.
 */
export function paintCountryside(g: CanvasRenderingContext2D, s: SeenWar, palette: Palette) {
  const { canvas: picture } = countrysideOf(s, palette);
  g.drawImage(picture, 0, 0, picture.width * COUNTRYSIDE_CELL, picture.height * COUNTRYSIDE_CELL);
}

/** The small picture of the country, made again when the terrain or the colours have changed. */
function countrysideOf(s: SeenWar, palette: Palette): Countryside {
  const sources = [palette, s.woods, s.hills, s.lakes, s.woods.length, s.hills.length, s.lakes.length];
  if (lastCountryside && isMadeFrom(lastCountryside, sources)) return lastCountryside;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(s.w / COUNTRYSIDE_CELL);
  canvas.height = Math.ceil(s.h / COUNTRYSIDE_CELL);
  const { width, height } = canvas;
  const g = canvas.getContext('2d', { alpha: false })!;
  const image = g.createImageData(width, height);
  const moss = new Float32Array(width * height);
  const heath = new Float32Array(width * height);
  for (const halo of halosOf(s, moss, heath)) addHalo(halo, width, height);
  mixColours(image.data, moss, heath, palette);
  g.putImageData(image, 0, 0);
  lastCountryside = { of: sources, canvas };
  return lastCountryside;
}

/** Everything that colours the country round it: forests and ponds in the grid `moss`, hills in the grid `heath`. */
const halosOf = (s: SeenWar, moss: Float32Array, heath: Float32Array): Halo[] => [
  ...s.woods.map(([x, y, radius]): Halo => [x, y, radius * WOOD_REACHES + GREEN_BEYOND, moss]),
  ...pondsOf(s.lakes).map(([x, y, radius]): Halo => [x, y, radius + GREEN_BEYOND, moss]),
  ...s.hills.map(([x, y, radius]): Halo => [x, y, radius + DRY_BEYOND, heath]),
];

/** The small lakes, as circles round the middle of each. */
export const pondsOf = (lakes: Outline[]): Circle[] =>
  lakes.map(circleRound).filter(([, , radius]) => radius < LARGEST_POND);

/** A circle in the middle of an outline, as wide as the longer side of the box it fits in. */
function circleRound(outline: Outline): Circle {
  const xs = outline.map(([x]) => x);
  const ys = outline.map(([, y]) => y);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  return [(left + right) / 2, (top + bottom) / 2, Math.max(right - left, bottom - top) / 2];
}

/** Adds one halo to its grid, strong in the middle and fading outwards. */
function addHalo([x, y, radius, grid]: Halo, width: number, height: number) {
  const firstRow = Math.max(0, Math.floor((y - radius) / COUNTRYSIDE_CELL));
  const endColumn = Math.min(width, (x + radius) / COUNTRYSIDE_CELL);
  const endRow = Math.min(height, (y + radius) / COUNTRYSIDE_CELL);
  for (let i = Math.max(0, Math.floor((x - radius) / COUNTRYSIDE_CELL)); i < endColumn; i++) {
    for (let j = firstRow; j < endRow; j++) {
      const dx = (i + 0.5) * COUNTRYSIDE_CELL - x;
      const dy = (j + 0.5) * COUNTRYSIDE_CELL - y;
      const nearness = 1 - (dx * dx + dy * dy) / (radius * radius);
      if (nearness > 0) grid[j * width + i] += HALO_STRENGTH * nearness * nearness;
    }
  }
}

/** Colours the pixels (red, green, blue and alpha of each) by what the two grids have there. */
function mixColours(pixels: Uint8ClampedArray, moss: Float32Array, heath: Float32Array, palette: Palette) {
  const landColour = [1, 3, 5].map((at) => parseInt(palette.land.slice(at, at + 2), 16));
  const mossColour = palette.moss.split(',').map(Number);
  const heathColour = palette.heath.split(',').map(Number);
  for (let i = 0; i < moss.length; i++) {
    // However much there is, never as strong as the thing itself
    const crowd = 1 + CROWDING * (moss[i] + heath[i]);
    const mossShare = moss[i] / crowd;
    const heathShare = heath[i] / crowd;
    for (let part = 0; part < 3; part++) {
      pixels[i * 4 + part] = Math.round(
        landColour[part] * (1 - mossShare - heathShare) +
          mossColour[part] * mossShare +
          heathColour[part] * heathShare,
      );
    }
    pixels[i * 4 + 3] = 255;
  }
}
