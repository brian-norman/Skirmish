// Laying the night over the ground, tile by tile or over the whole screen. It lies over the ground only, so troops and buildings keep their colours.
// Buildings somebody owns, crates and explosions give light.
import type { SeenWar } from '../../seen.ts';
import type { Circle } from '../../sim/types.ts';
import type { Flash, Frame, Lights, Palette } from '../types.ts';
import { drawCastleReach } from './castle-reach.ts';
import { lightsOf } from './lights.ts';
import { tileGloom, LIGHT_HOLE, LAMP_GLOW, screenGloom } from './scratch.ts';
import { GLOOM_CELL, TILE_SIZE } from './tile-size.ts';

/** Darkness with lamps in it on a small picture, as soft edges need few pixels. `lamps`: [x, y, r] in its own pixels. `dark`: over dark colours. */
function paintDarkness(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  lamps: Circle[],
  dark: boolean,
  night: number,
) {
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'copy';
  c.globalAlpha = night * (dark ? 0.62 : 0.386);
  c.fillStyle = dark ? '#05080f' : '#002382';
  c.fillRect(0, 0, w, h);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'destination-out';
  for (const [x, y, r] of lamps) c.drawImage(LIGHT_HOLE, x - r, y - r, r * 2, r * 2);
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = night * (dark ? 0.47 : 0.9);
  for (const [x, y, r] of lamps) c.drawImage(LAMP_GLOW, x - r, y - r, r * 2, r * 2);
}

/**
 * A tile as it looks in the middle of the night, on canvas `c`: `pic` is the plain one, (i, j) which it is, and `k` its pixels to a map unit. At dusk
 * and dawn it is laid over the plain one, more or less of it. The darkness is a pixel wider all round, or the tiles would not meet.
 */
export function paintNightTile(
  c: HTMLCanvasElement,
  pic: HTMLCanvasElement,
  s: SeenWar,
  view: Frame,
  P: Palette,
  i: number,
  j: number,
  k: number,
  { all }: Lights,
) {
  const g = c.getContext('2d', { alpha: false })!;
  const n = tileGloom.width;
  const t = TILE_SIZE / k;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(pic, 0, 0);
  g.setTransform(k, 0, 0, k, -i * TILE_SIZE, -j * TILE_SIZE);
  drawCastleReach(g, s, view, P, [i * t, j * t, (i + 1) * t, (j + 1) * t]);
  paintDarkness(
    tileGloom.getContext('2d')!,
    n,
    n,
    all
      .filter((l) => !l[3])
      .map(([x, y, r]): Circle => [
        (x * k - i * TILE_SIZE) / GLOOM_CELL + 1,
        (y * k - j * TILE_SIZE) / GLOOM_CELL + 1,
        (r * k) / GLOOM_CELL,
      ])
      .filter(([x, y, r]) => x + r > 0 && y + r > 0 && x - r < n && y - r < n),
    view.night,
    1,
  );
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(tileGloom, -GLOOM_CELL, -GLOOM_CELL, n * GLOOM_CELL, n * GLOOM_CELL);
}

/** The same over the whole screen, while zooming or before the tiles are ready. */
export function layDarkness(
  g: CanvasRenderingContext2D,
  s: SeenWar,
  { cam, W, H, dpr, night: dark }: Frame,
  night: number,
  flashes: Flash[],
) {
  const k = 0.25;
  const w = Math.ceil(W * k);
  const h = Math.ceil(H * k);
  const z = cam.z * k;
  if (screenGloom.width !== w || screenGloom.height !== h) {
    screenGloom.width = w;
    screenGloom.height = h;
  }
  paintDarkness(
    screenGloom.getContext('2d')!,
    w,
    h,
    [...lightsOf(s).all.filter((l) => !l[3]), ...flashes]
      .map(([x, y, r]): Circle => [(x - cam.x) * z + (W * k) / 2, (y - cam.y) * z + (H * k) / 2, r * z])
      .filter(([x, y, r]) => x + r > 0 && y + r > 0 && x - r < w && y - r < h),
    dark,
    night,
  );
  g.save();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.drawImage(screenGloom, 0, 0, w / k, h / k);
  g.restore();
}
