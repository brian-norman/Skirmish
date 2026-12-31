// Painting one piece of the ground, with all that lies in it, on a canvas of its own.
import type { SeenWar } from '../../seen.ts';
import * as Sim from '../../sim.ts';
import { RULES } from '../../sim.ts';
import type { Outline } from '../../sim/types.ts';
import type { Box, Palette } from '../types.ts';
import { paintBridge } from './bridge.ts';
import { paintLand } from './land.ts';
import { traceShore, traceRiver } from './outlines.ts';
import { landSheet } from './scratch.ts';
import { paintRipples, paintLakeSeams } from './water.ts';

/**
 * A piece of the ground on a canvas of its own, `c`: `k` pixels to a map unit, from the pixel (ox, oy) of the whole picture on, with the detail for
 * zoom `z`. The land is a sheet with the water cut out of it, so its edge is exactly the shore of the rules, wherever river, lake and sea meet. Laid
 * over the water it throws a shadow, and shows a bank to the south.
 */
export function paintGround(
  c: HTMLCanvasElement,
  s: SeenWar,
  P: Palette,
  ox: number,
  oy: number,
  k: number,
  z: number,
) {
  const g = c.getContext('2d', { alpha: false })!;
  const w = c.width;
  const h = c.height;
  const near = z > 0.45;
  const pad = Math.ceil(15 * k) + 2;
  const W = w + pad * 2;
  const H = h + pad * 2;
  const box: Box = [ox / k - 12, oy / k - 12, (ox + w) / k + 12, (oy + h) / k + 12];
  const world = (g: CanvasRenderingContext2D, p = 0) => {
    g.setTransform(k, 0, 0, k, p - ox, p - oy);
    g.lineCap = g.lineJoin = 'round';
  };
  const plain = (g: CanvasRenderingContext2D) => g.setTransform(1, 0, 0, 1, 0, 0);
  const edge = (g: CanvasRenderingContext2D) => {
    g.beginPath();
    s.coast.length ? traceShore(g, s.coast) : g.roundRect(0, 0, s.w, s.h, 46);
  };
  const stream = (g: CanvasRenderingContext2D, c: string, n: number) => {
    if (!s.river.length) return;
    g.beginPath();
    traceRiver(g, s.river);
    g.strokeStyle = c;
    g.lineWidth = RULES.river.width * n;
    g.lineCap = 'butt';
    g.stroke();
    g.lineCap = 'round';
  };
  const lakes = (g: CanvasRenderingContext2D) => {
    g.beginPath();
    for (const l of s.lakes) traceShore(g, l);
  };
  // Most pieces are nothing but land, or nothing but what lies round it, and are done with far less work
  const X = (ox + w / 2) / k;
  const Y = (oy + h / 2) / k;
  const m = 50;
  const off = box[0] > s.w + m || box[1] > s.h + m || box[2] < -m || box[3] < -m;
  const brim = s.coast.length ? 0 : box[0] < m || box[1] < m || box[2] > s.w - m || box[3] > s.h - m;
  const close = (v: Outline, d: number, loop: boolean) =>
    v.some((b, i) => {
      const a = v[i || (loop ? v.length : 1) - 1];
      return (
        Math.max(a[0], b[0]) > box[0] - d &&
        Math.min(a[0], b[0]) < box[2] + d &&
        Math.max(a[1], b[1]) > box[1] - d &&
        Math.min(a[1], b[1]) < box[3] + d
      );
    });
  const dry =
    !close(s.coast, m, true) &&
    !close(s.river, m + RULES.river.width, false) &&
    !s.lakes.some((l) => close(l, m, true));
  const under = Sim.deep(s, X, Y);
  const out = s.coast.length ? dry && under && !s.lakes.some((l) => Sim.inside(l, X, Y)) : off;
  plain(g);
  if (dry && !brim && !under && !out) {
    g.fillStyle = P.land;
    g.fillRect(0, 0, w, h);
    world(g);
    paintLand(g, s, P, z, box);
    return;
  }
  g.fillStyle = s.coast.length ? P.water : P.off;
  g.fillRect(0, 0, w, h);
  if (out && !(near && s.coast.length)) return;
  world(g);
  g.save();
  if (s.coast.length) {
    edge(g);
    g.strokeStyle = P.shoal;
    g.lineWidth = 74;
    g.stroke();
  } else {
    edge(g);
    g.clip();
  }
  // Pale is shallow, blue is deep. A river that can be waded is pale at the sides, one in flood is blue all over
  if (s.river.length || s.lakes.length) {
    g.save();
    edge(g);
    g.clip();
    stream(g, P.shoal, 1.2);
    lakes(g);
    g.fillStyle = P.water;
    g.fill();
    g.strokeStyle = P.shoal;
    g.lineWidth = 34;
    g.stroke();
    paintLakeSeams(g, s, P);
    g.restore();
    stream(g, P.water, s.wade! < RULES.troop.wade ? 1.2 : 0.5);
  }
  if (near) {
    g.strokeStyle = P.foam;
    g.lineWidth = 2.4;
    paintRipples(g, s, ...box);
  }
  if (out) {
    g.restore();
    return;
  }
  if (landSheet.width !== W || landSheet.height !== H) {
    landSheet.width = W;
    landSheet.height = H;
  }
  const q = landSheet.getContext('2d')!;
  const only = (m: GlobalCompositeOperation) => {
    q.globalCompositeOperation = m;
  };
  plain(q);
  only('copy');
  q.fillStyle = 'transparent';
  q.fillRect(0, 0, W, H);
  only('source-over');
  world(q, pad);
  edge(q);
  q.fillStyle = '#000';
  q.fill();
  only('destination-out');
  stream(q, '#000', 1);
  if (s.lakes.length) {
    lakes(q);
    q.fill();
  }
  const dye = (c: string) => {
    plain(q);
    only('source-in');
    q.fillStyle = c;
    q.fillRect(0, 0, W, H);
  };
  const lay = (dx: number, dy: number) => g.drawImage(landSheet, dx - pad, dy - pad);
  const px = (n: number) => Math.max(1, Math.round(n * k));
  plain(g);
  if (s.coast.length || s.river.length || s.lakes.length) {
    g.globalAlpha = P.shade;
    lay(px(6), px(14));
    g.globalAlpha = 1;
    dye(P.bank);
    lay(0, px(8));
    dye(P.shore);
    const e = px(1.2);
    for (const [i, j] of [
      [1, 0],
      [-1, 1],
      [-1, -1],
    ]) {
      lay(i * e, j * e);
    }
  }
  dye(P.land);
  only('source-atop');
  world(q, pad);
  paintLand(q, s, P, z, box);
  only('source-over');
  lay(0, 0);
  world(g);
  for (const b of s.bridges) {
    if (b[0] > box[0] - 90 && b[0] < box[2] + 90 && b[1] > box[1] - 90 && b[1] < box[3] + 90) {
      paintBridge(g, b, P);
    }
  }
  g.restore();
}
