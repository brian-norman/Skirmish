// The ground on the screen: which tiles there are, when each is painted, and where it goes. All painted ground is kept here.
//
// The ground does not change, so it is painted in square tiles, a few milliseconds' worth to a frame, which move about with the camera. Under them
// lies the whole map in one small picture (`wide`), so there is always something to see before a tile is ready. While zooming the tiles are
// stretched, and `wide` shows what lies round them. New ones are painted when the camera comes to rest, or on the way in when the old ones are too
// coarse; those (`last`) are shown until the new ones cover the screen. No spot is drawn twice in a frame if it can be helped: on a big screen that
// is most of the work.
import type { SeenWar } from '../../seen.ts';
import type { Point } from '../../sim/types.ts';
import type { Flash, Frame, Lights, Palette, PaintedGround, Sky, Tiles } from '../types.ts';
import { drawCastleReach } from './castle-reach.ts';
import { paintNightTile } from './darkness.ts';
import { lightsOf } from './lights.ts';
import { paintGround } from './painter.ts';
import { flashCanvas, LIGHT_HOLE, LAMP_GLOW } from './scratch.ts';
import { TILE_SIZE } from './tile-size.ts';

/** All painted ground. Null before the first frame. */
let painted: PaintedGround | null = null;

/** Canvases of tiles that are gone, to be used again. */
const spareCanvases: HTMLCanvasElement[] = [];

/** Puts a canvas with the spare ones, if there are not too many. */
const keepCanvas = (c?: HTMLCanvasElement) => {
  if (c && spareCanvases.length < 64) spareCanvases.push(c);
};

/** Does away with the night pictures of these tiles. */
const dropNightTiles = (set: Tiles) => {
  for (const l of set.lit.values()) keepCanvas(l.c);
  set.lit.clear();
};

/** Does away with all of these tiles. */
const dropTiles = (set?: Tiles | null) => {
  if (set) {
    for (const c of set.tiles.values()) keepCanvas(c);
    dropNightTiles(set);
  }
};

/** Lays the ground on the screen, shaken by (jx, jy) pixels. True when night and castle reach are on it already. */
export function layGround(
  g: CanvasRenderingContext2D,
  s: SeenWar,
  view: Frame,
  P: Palette,
  jx: number,
  jy: number,
  { night, soon }: Pick<Sky, 'night' | 'soon'>,
  flashes: Flash[],
): boolean {
  const {
    cam: { x, y, z },
    W,
    H,
    dpr,
    now,
  } = view;
  const k = dpr * z;
  const of = [
    P,
    dpr,
    s.w,
    s.h,
    s.wade,
    s.coast,
    s.river,
    s.lakes,
    s.lakes.length,
    s.bridges,
    s.bridges.length,
    s.woods,
    s.woods.length,
    s.hills,
    s.hills.length,
  ];
  const w = W * dpr;
  const h = H * dpr;
  const edge = 20 * dpr;
  const afresh = !painted || of.some((v, i) => v !== painted!.of[i]);
  const set = (): Tiles => ({ k, z, tiles: new Map(), lit: new Map() });
  const key = (i: number, j: number) => i * 4096 + j;
  const canvas = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  if (afresh) {
    const far = 120;
    const q = Math.min(
      2,
      Math.sqrt(Math.max(2.5e6, Math.min(5e6, w * h)) / ((s.w + far * 2) * (s.h + far * 2))),
    );
    const c = canvas(Math.ceil((s.w + far * 2) * q), Math.ceil((s.h + far * 2) * q));
    paintGround(c, s, P, -far * q, -far * q, q, z);
    dropTiles(painted?.tiles);
    dropTiles(painted?.last);
    painted = { of, wide: { c, q, far }, tiles: set(), last: null, z, moved: now };
  }
  // From here on there is a scene
  if (painted!.z !== z) {
    painted!.z = z;
    painted!.moved = now;
  }
  // The tiles of a set on the screen, or up to `more` pixels beyond it, and which of them are still to be painted
  const seen = (t: Tiles, more: number) => {
    const r = k / t.k;
    const a = (w / 2 + more) / r;
    const b = (h / 2 + more) / r;
    const X = x * t.k;
    const Y = y * t.k;
    return [
      Math.floor((X - a) / TILE_SIZE),
      Math.floor((Y - b) / TILE_SIZE),
      Math.ceil((X + a) / TILE_SIZE),
      Math.ceil((Y + b) / TILE_SIZE),
    ];
  };
  const wants = (t: Tiles, more = edge) => {
    const [a, b, c, d] = seen(t, more);
    const out: Point[] = [];
    for (let i = a; i < c; i++) for (let j = b; j < d; j++) if (!t.tiles.has(key(i, j))) out.push([i, j]);
    return out;
  };
  const f = k / painted!.tiles.k;
  const rest = now - painted!.moved >= 0.15;
  if (f !== 1 && (rest || (f > 1.6 && !wants(painted!.tiles).length))) {
    if (!painted!.last || !wants(painted!.tiles).length) {
      dropTiles(painted!.last);
      painted!.last = painted!.tiles;
    } else dropTiles(painted!.tiles);
    painted!.tiles = set();
  }
  const T = painted!.tiles;
  const u = (x * T.k) / TILE_SIZE - 0.5;
  const v = (y * T.k) / TILE_SIZE - 0.5;
  const away = ([i, j]: Point) => (i - u) * (i - u) + (j - v) * (j - v);
  const from = performance.now();
  let todo = f < 1 && !rest ? [] : wants(T);
  let n = todo.length; // on the way out they would be of no use a moment later
  if (!n && rest) {
    todo = wants(T, TILE_SIZE * 1.5);
    n = 1;
  } // with nothing else to do, those just out of sight
  if (n < todo.length || !afresh) todo.sort((a, b) => away(a) - away(b));
  const dark = night > 0 || soon;
  const glow = (dark && lightsOf(s)) as Lights; // nobody asks for it by day
  // Makes the night picture of a tile, unless it is right already
  const light = (i: number, j: number) => {
    const q = key(i, j);
    const old = T.lit.get(q);
    const h = glow.near(i, j, T.k);
    if (old?.h === h) return false;
    const c = old?.c || spareCanvases.pop() || canvas(TILE_SIZE, TILE_SIZE);
    paintNightTile(c, T.tiles.get(q)!, s, view, P, i, j, T.k, glow);
    T.lit.set(q, { c, h });
    return true;
  };
  if (!dark && T.lit.size) dropNightTiles(T);
  for (const [i, j] of todo.slice(0, n)) {
    const c = spareCanvases.pop() || canvas(TILE_SIZE, TILE_SIZE);
    paintGround(c, s, P, i * TILE_SIZE, j * TILE_SIZE, T.k, T.z);
    T.tiles.set(key(i, j), c);
    if (dark) light(i, j);
    if (!afresh && performance.now() - from > 4) break;
  }
  const [a, b, c, d] = seen(T, TILE_SIZE * 3);
  for (const [q, pic] of T.tiles) {
    const i = Math.round(q / 4096);
    const j = q - i * 4096;
    if (i < a || i >= c || j < b || j >= d) {
      T.tiles.delete(q);
      keepCanvas(pic);
      keepCanvas(T.lit.get(q)?.c);
      T.lit.delete(q);
    }
  }
  if (painted!.last && !wants(T).length) {
    dropTiles(painted!.last);
    painted!.last = null;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  const ox = w / 2 - x * k + jx * dpr;
  const oy = h / 2 - y * k + jy * dpr;
  // Where a square goes: whole pixels, or a line would show between two of them
  const at = (t: Tiles, i: number, j: number): [x: number, y: number, w: number, h: number] => {
    const r = k / t.k;
    const X = r === 1 ? Math.round(ox) : ox;
    const Y = r === 1 ? Math.round(oy) : oy;
    const u = Math.round(X + i * TILE_SIZE * r);
    const v = Math.round(Y + j * TILE_SIZE * r);
    return [u, v, Math.round(X + (i + 1) * TILE_SIZE * r) - u, Math.round(Y + (j + 1) * TILE_SIZE * r) - v];
  };
  const lay = (t: Tiles) => {
    const [a, b, c, d] = seen(t, edge);
    for (let i = a; i < c; i++) {
      for (let j = b; j < d; j++) {
        const pic = t.tiles.get(key(i, j));
        if (pic) g.drawImage(pic, ...at(t, i, j));
      }
    }
  };
  // Only what the picture holds is asked of it: past its edges some browsers stretch what there is over the whole of the place
  const under = (x: number, y: number, w: number, h: number) => {
    const { c, q, far } = painted!.wide;
    const r = q / k;
    const X = ox - far * k;
    const Y = oy - far * k;
    const l = Math.max(x, X);
    const t = Math.max(y, Y);
    const W = Math.min(x + w, X + c.width / r) - l;
    const H = Math.min(y + h, Y + c.height / r) - t;
    g.fillStyle = s.coast.length ? P.water : P.off;
    g.fillRect(x, y, w, h);
    if (W > 0 && H > 0) {
      const a = Math.max(0, (l - X) * r);
      const b = Math.max(0, (t - Y) * r);
      g.drawImage(c, a, b, Math.min(c.width - a, W * r), Math.min(c.height - b, H * r), l, t, W, H);
    }
  };
  const top = painted!.last || T;
  const bare = wants(top);
  if (!bare.length) {
    const blaze = flashes.reduce((n, [, , r]) => n + 4 * r * r * k * k, 0) > (w * h) / 5; // explosions over much of the screen are cheaper with all of it in one go
    if (!dark || top !== T || k !== T.k || blaze) {
      lay(top);
      return false;
    }
    // By night: the tiles as they are lit, made ready in the hour before, a few to a frame. A change of light may take a few frames too, but no tile is ever without
    const [a, b, c, d] = seen(T, edge);
    const all: Point[] = [];
    for (let i = a; i < c; i++) for (let j = b; j < d; j++) all.push([i, j]);
    let made = 0;
    for (const [i, j] of all) {
      if (T.lit.has(key(i, j)) ? T.seal !== glow.seal && made < 4 : night > 0 || made < 3) {
        made += +light(i, j);
      }
    }
    if (T.seal !== glow.seal && all.every(([i, j]) => T.lit.get(key(i, j))?.h === glow.near(i, j, T.k))) {
      T.seal = glow.seal;
    }
    if (night < 1) {
      lay(T);
      g.setTransform(k, 0, 0, k, ox, oy);
      drawCastleReach(g, s, view, P);
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (!night) return true;
    }
    g.globalAlpha = night;
    for (const [i, j] of all) g.drawImage(T.lit.get(key(i, j))!.c, ...at(T, i, j));
    g.globalAlpha = 1;
    // Where something blows up the plain ground shows through
    for (const [X, Y, R] of flashes) {
      const n = R * k;
      const u = ox + X * k - n;
      const v = oy + Y * k - n;
      const l = Math.max(0, Math.floor(u));
      const t = Math.max(0, Math.floor(v));
      const p = Math.min(w, Math.ceil(u + n * 2)) - l;
      const q = Math.min(h, Math.ceil(v + n * 2)) - t;
      if (p <= 0 || q <= 0) continue;
      if (flashCanvas.width < p || flashCanvas.height < q) {
        flashCanvas.width = Math.max(flashCanvas.width, p);
        flashCanvas.height = Math.max(flashCanvas.height, q);
      }
      const f = flashCanvas.getContext('2d')!;
      f.save();
      f.beginPath();
      f.rect(0, 0, p, q);
      f.clip();
      for (const [i, j] of all) {
        const [x, y, a, b] = at(T, i, j);
        if (x < l + p && y < t + q && x + a > l && y + b > t) {
          f.drawImage(T.tiles.get(key(i, j))!, x - l, y - t);
        }
      }
      f.setTransform(k, 0, 0, k, ox - l, oy - t);
      drawCastleReach(f, s, view, P);
      f.setTransform(1, 0, 0, 1, 0, 0);
      f.globalCompositeOperation = 'destination-in';
      f.drawImage(LIGHT_HOLE, u - l, v - t, n * 2, n * 2);
      f.restore();
      g.drawImage(flashCanvas, 0, 0, p, q, l, t, p, q);
      g.globalAlpha = night * (view.night ? 0.47 : 0.9);
      g.drawImage(LAMP_GLOW, u, v, n * 2, n * 2);
      g.globalAlpha = 1;
    }
    return true;
  }
  if (!rest && painted!.wide.q > k * 0.7) {
    under(0, 0, w, h);
    return false;
  } // far enough off for the small picture to do
  // `wide` round the block of tiles there is, and in the gaps in it
  let x0 = 1e9;
  let y0 = 1e9;
  let x1 = -1e9;
  let y1 = -1e9;
  for (const q of top.tiles.keys()) {
    const i = Math.round(q / 4096);
    const j = q - i * 4096;
    x0 = Math.min(x0, i);
    y0 = Math.min(y0, j);
    x1 = Math.max(x1, i);
    y1 = Math.max(y1, j);
  }
  const [l, t] = at(top, x0, y0);
  const [r, m, dx, dy] = at(top, x1, y1);
  const in_ = (v: number, most: number) => Math.max(0, Math.min(most, v));
  const L = in_(l, w);
  const R = Math.max(L, in_(r + dx, w));
  const A = in_(t, h);
  const B = Math.max(A, in_(m + dy, h));
  for (const [x, y, a, b] of [
    [0, 0, w, A],
    [0, B, w, h - B],
    [0, A, L, B - A],
    [R, A, w - R, B - A],
  ]) {
    if (a > 0 && b > 0) under(x, y, a, b);
  }
  for (const [i, j] of bare) if (i >= x0 && i <= x1 && j >= y0 && j <= y1) under(...at(top, i, j));
  lay(top);
  if (top !== T && now - painted!.moved > 1) lay(T);
  return false; // the new ones are long in coming: show what there is
}
