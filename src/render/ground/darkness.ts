// Laying the night over the ground, tile by tile or over the whole screen. It lies over the ground only, so troops and buildings keep their colours.
// Buildings somebody owns, crates and explosions give light.
import type { SeenWar } from '../../seen.ts';
import type { Circle } from '../../sim/types.ts';
import type { Flash, Frame, Lamp, Lights, Palette } from '../types.ts';
import { drawCastleReach } from './castle-reach.ts';
import { lightsOf } from './lights.ts';
import { tileGloom, LIGHT_HOLE, LAMP_GLOW, screenGloom } from './scratch.ts';
import { GLOOM_CELL, TILE_SIZE } from './tile-size.ts';

/** How strong the darkness is in the middle of the night: a share, over dark colours and over light ones. */
const GLOOM_ALPHA_DARK = 0.62;
const GLOOM_ALPHA_LIGHT = 0.386;

/** How strong the glow of a lamp is then, over the same. */
const GLOW_ALPHA_DARK = 0.47;
const GLOW_ALPHA_LIGHT = 0.9;

/** Pixels of the small picture of the darkness over the whole screen to one of the screen. */
const SCREEN_GLOOM_SCALE = 0.25;

/** How strongly to draw the glow of a lamp in the middle of the night. `isDark`: over dark colours. */
export const glowAlpha = (isDark: boolean) => (isDark ? GLOW_ALPHA_DARK : GLOW_ALPHA_LIGHT);

/** Is it a lamp, and not the reach of a castle? */
const isLamp = ([, , , castle]: Lamp) => !castle;

/** Does any of this light fall on a picture of that size? */
const isOnPicture = ([x, y, radius]: Circle, width: number, height: number) =>
  x + radius > 0 && y + radius > 0 && x - radius < width && y - radius < height;

/** Lays one of the small pictures of light on every lamp. */
function layOnLamps(g: CanvasRenderingContext2D, picture: HTMLCanvasElement, lamps: Circle[]) {
  for (const [x, y, radius] of lamps) {
    g.drawImage(picture, x - radius, y - radius, radius * 2, radius * 2);
  }
}

/**
 * Darkness with lamps in it on a small picture, as soft edges need few pixels. `lamps`: [x, y, radius] in its own pixels. `isDark`: over dark
 * colours.
 */
function paintDarkness(
  g: CanvasRenderingContext2D,
  width: number,
  height: number,
  lamps: Circle[],
  isDark: boolean,
  night: number,
) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'copy';
  g.globalAlpha = night * (isDark ? GLOOM_ALPHA_DARK : GLOOM_ALPHA_LIGHT);
  g.fillStyle = isDark ? '#05080f' : '#002382';
  g.fillRect(0, 0, width, height);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'destination-out';
  layOnLamps(g, LIGHT_HOLE, lamps);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = night * glowAlpha(isDark);
  layOnLamps(g, LAMP_GLOW, lamps);
}

/**
 * A tile as it looks in the middle of the night, on `canvas`: `plainTile` is how it looks by day, (i, j) which it is, and `scale` its pixels to a map
 * unit. At dusk and dawn it is laid over the plain one, more or less of it. The darkness is a pixel wider all round, or the tiles would not meet.
 */
export function paintNightTile(
  canvas: HTMLCanvasElement,
  plainTile: HTMLCanvasElement,
  s: SeenWar,
  view: Frame,
  palette: Palette,
  i: number,
  j: number,
  scale: number,
  { all }: Lights,
) {
  const g = canvas.getContext('2d', { alpha: false })!;
  const gloomSize = tileGloom.width;
  const side = TILE_SIZE / scale;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(plainTile, 0, 0);
  g.setTransform(scale, 0, 0, scale, -i * TILE_SIZE, -j * TILE_SIZE);
  drawCastleReach(g, s, view, palette, [i * side, j * side, (i + 1) * side, (j + 1) * side]);
  const lamps = all
    .filter(isLamp)
    .map(([x, y, radius]): Circle => [
      (x * scale - i * TILE_SIZE) / GLOOM_CELL + 1,
      (y * scale - j * TILE_SIZE) / GLOOM_CELL + 1,
      (radius * scale) / GLOOM_CELL,
    ])
    .filter((lamp) => isOnPicture(lamp, gloomSize, gloomSize));
  paintDarkness(tileGloom.getContext('2d')!, gloomSize, gloomSize, lamps, view.night, 1);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(tileGloom, -GLOOM_CELL, -GLOOM_CELL, gloomSize * GLOOM_CELL, gloomSize * GLOOM_CELL);
}

/** The same over the whole screen, while zooming or before the tiles are ready. */
export function layDarkness(
  g: CanvasRenderingContext2D,
  s: SeenWar,
  { cam, W: screenWidth, H: screenHeight, dpr, night: isDark }: Frame,
  night: number,
  flashes: Flash[],
) {
  const width = Math.ceil(screenWidth * SCREEN_GLOOM_SCALE);
  const height = Math.ceil(screenHeight * SCREEN_GLOOM_SCALE);
  const scale = cam.z * SCREEN_GLOOM_SCALE;
  if (screenGloom.width !== width || screenGloom.height !== height) {
    screenGloom.width = width;
    screenGloom.height = height;
  }
  const lamps = [...lightsOf(s).all.filter(isLamp), ...flashes]
    .map(([x, y, radius]): Circle => [
      (x - cam.x) * scale + (screenWidth * SCREEN_GLOOM_SCALE) / 2,
      (y - cam.y) * scale + (screenHeight * SCREEN_GLOOM_SCALE) / 2,
      radius * scale,
    ])
    .filter((lamp) => isOnPicture(lamp, width, height));
  paintDarkness(screenGloom.getContext('2d')!, width, height, lamps, isDark, night);
  g.save();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.drawImage(screenGloom, 0, 0, width / SCREEN_GLOOM_SCALE, height / SCREEN_GLOOM_SCALE);
  g.restore();
}
