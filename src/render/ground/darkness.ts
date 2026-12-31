// Laying the night over the ground, tile by tile or over the whole screen.
import type { SeenWar } from '../../seen.ts';
import type { Circle } from '../../sim/types.ts';
import type { Flash, Frame, Lights, Palette } from '../types.ts';
import { reach } from './castle-reach.ts';
import { lights } from './lights.ts';
import { gloom, HOLE, LAMP, shade } from './scratch.ts';
import { CELL, TILE } from './tile-size.ts';

// Night lies over the ground only, so troops and buildings keep their colours. Buildings somebody owns, crates and explosions give light.
// Darkness with lamps in it on a small picture, as soft edges need few pixels. lamps: [x, y, r] in its own pixels
function darken(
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
  for (const [x, y, r] of lamps) c.drawImage(HOLE, x - r, y - r, r * 2, r * 2);
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = night * (dark ? 0.47 : 0.9);
  for (const [x, y, r] of lamps) c.drawImage(LAMP, x - r, y - r, r * 2, r * 2);
}
export function stamp(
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
  const n = gloom.width;
  const t = TILE / k;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(pic, 0, 0);
  g.setTransform(k, 0, 0, k, -i * TILE, -j * TILE);
  reach(g, s, view, P, [i * t, j * t, (i + 1) * t, (j + 1) * t]);
  darken(
    gloom.getContext('2d')!,
    n,
    n,
    all
      .filter((l) => !l[3])
      .map(([x, y, r]): Circle => [
        (x * k - i * TILE) / CELL + 1,
        (y * k - j * TILE) / CELL + 1,
        (r * k) / CELL,
      ])
      .filter(([x, y, r]) => x + r > 0 && y + r > 0 && x - r < n && y - r < n),
    view.night,
    1,
  );
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(gloom, -CELL, -CELL, n * CELL, n * CELL);
}
// The same over the whole screen, while zooming or before the tiles are ready
export function dusk(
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
  if (shade.width !== w || shade.height !== h) {
    shade.width = w;
    shade.height = h;
  }
  darken(
    shade.getContext('2d')!,
    w,
    h,
    [...lights(s).all.filter((l) => !l[3]), ...flashes]
      .map(([x, y, r]): Circle => [(x - cam.x) * z + (W * k) / 2, (y - cam.y) * z + (H * k) / 2, r * z])
      .filter(([x, y, r]) => x + r > 0 && y + r > 0 && x - r < w && y - r < h),
    dark,
    night,
  );
  g.save();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.drawImage(shade, 0, 0, w / k, h / k);
  g.restore();
}
