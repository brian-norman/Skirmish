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
import { glowAlpha, paintNightTile } from './darkness.ts';
import { colourBeyond } from './ground-kind.ts';
import { lightsOf } from './lights.ts';
import { isMadeFrom } from './made-from.ts';
import { paintGround } from './painter.ts';
import { flashCanvas, LIGHT_HOLE, LAMP_GLOW } from './scratch.ts';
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
} from './tile-grid.ts';
import { TILE_SIZE } from './tile-size.ts';

/** How many canvases without a tile are kept at most. */
const MOST_SPARE_CANVASES = 64;

/** How far beyond the screen tiles are wanted, as the ground may shake: in CSS pixels. */
const EDGE = 20;
/** With nothing else to do, tiles are painted ahead up to so many pixels beyond the screen. Those farther off than the second are thrown away. */
const PAINTED_AHEAD = TILE_SIZE * 1.5;
const KEPT_BEYOND = TILE_SIZE * 3;

/** The camera has come to rest when it has not zoomed for so many seconds. */
const REST_SECONDS = 0.15;
/** Tiles stretched to more than so many times their size are too coarse, even while zooming. */
const TOO_COARSE = 1.6;
/** While zooming, the small picture of the whole map does by itself if it has at least this share of the pixels of the screen. */
const WIDE_IS_SHARP_ENOUGH = 0.7;
/** After so many seconds without the new tiles covering the screen, those there are go on top of the old ones. */
const LONG_IN_COMING = 1;

/** Painting tiles stops for this frame after so many milliseconds. */
const PAINT_BUDGET_MS = 4;
/** How many night pictures of tiles are made in a frame at most: in place of others whose light has changed, and ahead of the night. */
const MOST_RELIT = 4;
const MOST_LIT_AHEAD = 3;

/** The small picture of the whole map shows this much of what lies round it on every side, in map units. */
const WIDE_MARGIN = 120;
/** It has about as many pixels as the screen, but at least and at most so many, and never more than so many to a map unit. */
const FEWEST_WIDE_PIXELS = 2.5e6;
const MOST_WIDE_PIXELS = 5e6;
const SHARPEST_WIDE = 2;

/** Explosions over more than one part in so many of the screen are cheaper with the darkness laid over all of it in one go. */
const MOSTLY_ABLAZE = 5;

/** All painted ground. Null before the first frame. */
let painted: PaintedGround | null = null;

/** Canvases of tiles that are gone, to be used again. */
const spareCanvases: HTMLCanvasElement[] = [];

/** Puts a canvas with the spare ones, if there are not too many. */
const keepCanvas = (canvas?: HTMLCanvasElement) => {
  if (canvas && spareCanvases.length < MOST_SPARE_CANVASES) spareCanvases.push(canvas);
};

function newCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** A canvas for one tile, a spare one if there is any. What was on it is still there. */
const tileCanvas = () => spareCanvases.pop() || newCanvas(TILE_SIZE, TILE_SIZE);

/** Does away with the night pictures of these tiles. */
const dropNightTiles = (set: Tiles) => {
  for (const nightTile of set.nightTiles.values()) keepCanvas(nightTile.canvas);
  set.nightTiles.clear();
};

/** Does away with all of these tiles. */
const dropTiles = (set?: Tiles | null) => {
  if (!set) return;
  for (const canvas of set.tiles.values()) keepCanvas(canvas);
  dropNightTiles(set);
};

/** Tiles for this zoom, of which none are painted yet. */
const noTiles = (scale: number, zoom: number): Tiles => ({
  k: scale,
  zoom,
  tiles: new Map(),
  nightTiles: new Map(),
});

/** Lays the ground on the screen, shaken by (shakeX, shakeY) pixels. True when night and castle reach are on it already. */
export function layGround(
  g: CanvasRenderingContext2D,
  s: SeenWar,
  frame: Frame,
  palette: Palette,
  shakeX: number,
  shakeY: number,
  { night, soon }: Pick<Sky, 'night' | 'soon'>,
  flashes: Flash[],
): boolean {
  const view = groundViewOf(frame, shakeX, shakeY);
  const edge = EDGE * frame.dpr;
  const sources = sourcesOf(s, palette, frame.dpr);
  const kept = painted && isMadeFrom(painted, sources) ? painted : null;
  const isAfresh = !kept;
  const ground = kept || paintAfresh(s, frame, palette, view, sources);
  const isAtRest = followZoom(ground, view, frame, edge);
  const { tiles } = ground;

  const startedAt = performance.now();
  const wanted = tilesToPaint(view, tiles, edge, isAtRest, isAfresh);
  const lights = night > 0 || soon ? lightsOf(s) : null; // nobody asks for them by day
  if (!lights && tiles.nightTiles.size) dropNightTiles(tiles);
  for (const [i, j] of wanted) {
    paintTile(tiles, i, j, s, palette);
    if (lights) lightTile(tiles, i, j, s, frame, palette, lights);
    if (!isAfresh && performance.now() - startedAt > PAINT_BUDGET_MS) break;
  }
  dropFarTiles(view, tiles);
  if (ground.last && !missingTiles(view, tiles, edge).length) {
    dropTiles(ground.last);
    ground.last = null;
  }

  g.setTransform(1, 0, 0, 1, 0, 0);
  const shown = ground.last || tiles;
  const gaps = missingTiles(view, shown, edge);
  if (gaps.length) {
    if (!isAtRest && ground.wide.scale > view.scale * WIDE_IS_SHARP_ENOUGH) {
      layWide(g, ground.wide, view, colourBeyond(s, palette), 0, 0, view.width, view.height);
      return false;
    }
    layWithGaps(g, ground.wide, shown, gaps, view, colourBeyond(s, palette), edge);
    if (shown !== tiles && frame.now - ground.zoomedAt > LONG_IN_COMING) layTiles(g, tiles, view, edge);
    return false;
  }
  if (!lights || shown !== tiles || view.scale !== tiles.k || isMostlyAblaze(flashes, view)) {
    layTiles(g, shown, view, edge);
    return false;
  }
  layNight(g, s, frame, palette, view, tiles, lights, night, flashes, edge);
  return true;
}

// ---- what there is to paint ----------------------------------------------------

/** What the screen shows of the ground, shaken by so many CSS pixels. */
function groundViewOf({ cam, W, H, dpr }: Frame, shakeX: number, shakeY: number): GroundView {
  const { x, y, z: zoom } = cam;
  const scale = dpr * zoom;
  const width = W * dpr;
  const height = H * dpr;
  return {
    x,
    y,
    scale,
    width,
    height,
    mapLeft: width / 2 - x * scale + shakeX * dpr,
    mapTop: height / 2 - y * scale + shakeY * dpr,
  };
}

/** Everything that the ground is painted from. When one of these changes, all of it is stale. A list may also have grown, so its length counts too. */
const sourcesOf = (s: SeenWar, palette: Palette, dpr: number): unknown[] => [
  palette,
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

/** Does away with all painted ground, and begins again with the small picture of the whole map. */
function paintAfresh(
  s: SeenWar,
  { cam, now }: Frame,
  palette: Palette,
  view: GroundView,
  sources: unknown[],
): PaintedGround {
  const width = s.w + WIDE_MARGIN * 2;
  const height = s.h + WIDE_MARGIN * 2;
  const pixels = Math.max(FEWEST_WIDE_PIXELS, Math.min(MOST_WIDE_PIXELS, view.width * view.height));
  const scale = Math.min(SHARPEST_WIDE, Math.sqrt(pixels / (width * height)));
  const canvas = newCanvas(Math.ceil(width * scale), Math.ceil(height * scale));
  paintGround(canvas, s, palette, -WIDE_MARGIN * scale, -WIDE_MARGIN * scale, scale, cam.z);
  dropTiles(painted?.tiles);
  dropTiles(painted?.last);
  painted = {
    of: sources,
    wide: { canvas, scale, margin: WIDE_MARGIN },
    tiles: noTiles(view.scale, cam.z),
    last: null,
    zoom: cam.z,
    zoomedAt: now,
  };
  return painted;
}

/**
 * Notes whether the camera has zoomed, and starts new tiles when it has come to rest at another zoom, or when those there are have become too coarse
 * on the way in. Of the old ones and those before them, whichever cover the screen are kept to be shown until then. True when the camera is at rest.
 */
function followZoom(ground: PaintedGround, view: GroundView, { cam, now }: Frame, edge: number): boolean {
  if (ground.zoom !== cam.z) {
    ground.zoom = cam.z;
    ground.zoomedAt = now;
  }
  const isAtRest = now - ground.zoomedAt >= REST_SECONDS;
  const stretch = view.scale / ground.tiles.k;
  if (stretch === 1) return isAtRest;
  if (!isAtRest && stretch <= TOO_COARSE) return isAtRest;
  const isCovered = !missingTiles(view, ground.tiles, edge).length;
  if (!isAtRest && !isCovered) return isAtRest;
  if (!ground.last || isCovered) {
    dropTiles(ground.last);
    ground.last = ground.tiles;
  } else {
    dropTiles(ground.tiles);
  }
  ground.tiles = noTiles(view.scale, cam.z);
  return isAtRest;
}

/**
 * The tiles to paint, the most urgent first: those missing from the screen or, if there are none and the camera is at rest, one of those just out of
 * sight. None on the way out, where they would be of no use a moment later. `isAll`: all of them are painted in this frame, so their order is
 * nothing to work out.
 */
function tilesToPaint(
  view: GroundView,
  tiles: Tiles,
  edge: number,
  isAtRest: boolean,
  isAll: boolean,
): Point[] {
  const isZoomingOut = !isAtRest && view.scale / tiles.k < 1;
  const missing = isZoomingOut ? [] : missingTiles(view, tiles, edge);
  if (missing.length || !isAtRest) {
    if (!isAll) sortFromMiddle(missing, view, tiles);
    return missing;
  }
  const ahead = missingTiles(view, tiles, PAINTED_AHEAD);
  sortFromMiddle(ahead, view, tiles);
  return ahead.slice(0, 1);
}

/** Paints one tile. */
function paintTile(tiles: Tiles, i: number, j: number, s: SeenWar, palette: Palette) {
  const canvas = tileCanvas();
  paintGround(canvas, s, palette, i * TILE_SIZE, j * TILE_SIZE, tiles.k, tiles.zoom);
  tiles.tiles.set(tileKey(i, j), canvas);
}

/** Makes the night picture of a tile, which must be painted. False if it is right already. */
function lightTile(
  tiles: Tiles,
  i: number,
  j: number,
  s: SeenWar,
  frame: Frame,
  palette: Palette,
  lights: Lights,
): boolean {
  const key = tileKey(i, j);
  const old = tiles.nightTiles.get(key);
  const seal = lights.near(i, j, tiles.k);
  if (old?.seal === seal) return false;
  const canvas = old?.canvas || tileCanvas();
  paintNightTile(canvas, tiles.tiles.get(key)!, s, frame, palette, i, j, tiles.k, lights);
  tiles.nightTiles.set(key, { canvas, seal });
  return true;
}

/** Does away with the tiles far beyond the screen. */
function dropFarTiles(view: GroundView, tiles: Tiles) {
  const [left, top, right, bottom] = tilesInView(view, tiles, KEPT_BEYOND);
  for (const [key, canvas] of tiles.tiles) {
    const i = columnOf(key);
    const j = rowOf(key);
    if (i >= left && i < right && j >= top && j < bottom) continue;
    tiles.tiles.delete(key);
    keepCanvas(canvas);
    keepCanvas(tiles.nightTiles.get(key)?.canvas);
    tiles.nightTiles.delete(key);
  }
}

// ---- laying it down ------------------------------------------------------------

/** Lays down the tiles there are. */
function layTiles(g: CanvasRenderingContext2D, tiles: Tiles, view: GroundView, edge: number) {
  const [left, top, right, bottom] = tilesInView(view, tiles, edge);
  for (let i = left; i < right; i++) {
    for (let j = top; j < bottom; j++) {
      const canvas = tiles.tiles.get(tileKey(i, j));
      if (canvas) g.drawImage(canvas, ...placeOfTile(view, tiles, i, j));
    }
  }
}

/**
 * Lays down a part of the small picture of the whole map, and `beyond`, a colour, where it ends. Only what the picture holds is asked of it: past
 * its edges some browsers stretch what there is over the whole of the place.
 */
function layWide(
  g: CanvasRenderingContext2D,
  { canvas: picture, scale: pictureScale, margin }: PaintedGround['wide'],
  view: GroundView,
  beyond: string,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const shrink = pictureScale / view.scale;
  const pictureLeft = view.mapLeft - margin * view.scale;
  const pictureTop = view.mapTop - margin * view.scale;
  const left = Math.max(x, pictureLeft);
  const top = Math.max(y, pictureTop);
  const shownWidth = Math.min(x + width, pictureLeft + picture.width / shrink) - left;
  const shownHeight = Math.min(y + height, pictureTop + picture.height / shrink) - top;
  g.fillStyle = beyond;
  g.fillRect(x, y, width, height);
  if (shownWidth <= 0 || shownHeight <= 0) return;
  const fromX = Math.max(0, (left - pictureLeft) * shrink);
  const fromY = Math.max(0, (top - pictureTop) * shrink);
  const fromWidth = Math.min(picture.width - fromX, shownWidth * shrink);
  const fromHeight = Math.min(picture.height - fromY, shownHeight * shrink);
  g.drawImage(picture, fromX, fromY, fromWidth, fromHeight, left, top, shownWidth, shownHeight);
}

/** Lays down the tiles there are, and the small picture of the whole map round the block of them and in the gaps in it. */
function layWithGaps(
  g: CanvasRenderingContext2D,
  wide: PaintedGround['wide'],
  tiles: Tiles,
  gaps: Point[],
  view: GroundView,
  beyond: string,
  edge: number,
) {
  const { width, height } = view;
  // The first and last column and row of the block. Without a tile they are far off, so that the block is nowhere on the screen
  let firstColumn = 1e9;
  let firstRow = 1e9;
  let lastColumn = -1e9;
  let lastRow = -1e9;
  for (const key of tiles.tiles.keys()) {
    const i = columnOf(key);
    const j = rowOf(key);
    firstColumn = Math.min(firstColumn, i);
    firstRow = Math.min(firstRow, j);
    lastColumn = Math.max(lastColumn, i);
    lastRow = Math.max(lastRow, j);
  }
  const [firstX, firstY] = placeOfTile(view, tiles, firstColumn, firstRow);
  const [lastX, lastY, lastWidth, lastHeight] = placeOfTile(view, tiles, lastColumn, lastRow);
  const left = within(firstX, width);
  const right = Math.max(left, within(lastX + lastWidth, width));
  const top = within(firstY, height);
  const bottom = Math.max(top, within(lastY + lastHeight, height));
  for (const [x, y, stripWidth, stripHeight] of [
    [0, 0, width, top],
    [0, bottom, width, height - bottom],
    [0, top, left, bottom - top],
    [right, top, width - right, bottom - top],
  ]) {
    if (stripWidth > 0 && stripHeight > 0) layWide(g, wide, view, beyond, x, y, stripWidth, stripHeight);
  }
  for (const [i, j] of gaps) {
    if (i >= firstColumn && i <= lastColumn && j >= firstRow && j <= lastRow) {
      layWide(g, wide, view, beyond, ...placeOfTile(view, tiles, i, j));
    }
  }
  layTiles(g, tiles, view, edge);
}

/** The nearest number from 0 to `most`. */
const within = (value: number, most: number) => Math.max(0, Math.min(most, value));

// ---- by night ------------------------------------------------------------------

/** Are there explosions over much of the screen? */
const isMostlyAblaze = (flashes: Flash[], { scale, width, height }: GroundView) =>
  flashes.reduce((sum, [, , radius]) => sum + 4 * radius * radius * scale * scale, 0) >
  (width * height) / MOSTLY_ABLAZE;

/**
 * By night: the tiles as they are lit, made ready in the hour before, a few to a frame. At dusk and dawn they are laid over the plain ones, more or
 * less of them (`night`). In the hour before there is only the plain ground with the castles' reach.
 */
function layNight(
  g: CanvasRenderingContext2D,
  s: SeenWar,
  frame: Frame,
  palette: Palette,
  view: GroundView,
  tiles: Tiles,
  lights: Lights,
  night: number,
  flashes: Flash[],
  edge: number,
) {
  const inView = tilesOf(tilesInView(view, tiles, edge));
  lightTiles(tiles, inView, s, frame, palette, lights, night > 0);
  if (night < 1) {
    layTiles(g, tiles, view, edge);
    g.setTransform(view.scale, 0, 0, view.scale, view.mapLeft, view.mapTop);
    drawCastleReach(g, s, frame, palette);
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (!night) return;
  }
  g.globalAlpha = night;
  for (const [i, j] of inView) {
    g.drawImage(tiles.nightTiles.get(tileKey(i, j))!.canvas, ...placeOfTile(view, tiles, i, j));
  }
  g.globalAlpha = 1;
  for (const flash of flashes) layFlash(g, s, frame, palette, view, tiles, inView, flash, night);
}

/**
 * Makes the night pictures of the tiles on the screen that are missing or no longer right. A change of light may take a few frames, and so may making
 * them ahead of the night, but by night (`isNight`) no tile is ever without.
 */
function lightTiles(
  tiles: Tiles,
  inView: Point[],
  s: SeenWar,
  frame: Frame,
  palette: Palette,
  lights: Lights,
  isNight: boolean,
) {
  const hasChanged = tiles.seal !== lights.seal;
  let made = 0;
  for (const [i, j] of inView) {
    const isDue = tiles.nightTiles.has(tileKey(i, j))
      ? hasChanged && made < MOST_RELIT
      : isNight || made < MOST_LIT_AHEAD;
    if (isDue && lightTile(tiles, i, j, s, frame, palette, lights)) made++;
  }
  if (
    hasChanged &&
    inView.every(([i, j]) => tiles.nightTiles.get(tileKey(i, j))?.seal === lights.near(i, j, tiles.k))
  ) {
    tiles.seal = lights.seal;
  }
}

/** Where something blows up the plain ground shows through the night, in a warm light. */
function layFlash(
  g: CanvasRenderingContext2D,
  s: SeenWar,
  frame: Frame,
  palette: Palette,
  view: GroundView,
  tiles: Tiles,
  inView: Point[],
  [x, y, reach]: Flash,
  night: number,
) {
  const { scale } = view;
  const radius = reach * scale;
  const flashX = view.mapLeft + x * scale - radius;
  const flashY = view.mapTop + y * scale - radius;
  // The part of it on the screen
  const left = Math.max(0, Math.floor(flashX));
  const top = Math.max(0, Math.floor(flashY));
  const width = Math.min(view.width, Math.ceil(flashX + radius * 2)) - left;
  const height = Math.min(view.height, Math.ceil(flashY + radius * 2)) - top;
  if (width <= 0 || height <= 0) return;
  if (flashCanvas.width < width || flashCanvas.height < height) {
    flashCanvas.width = Math.max(flashCanvas.width, width);
    flashCanvas.height = Math.max(flashCanvas.height, height);
  }
  const plain = flashCanvas.getContext('2d')!;
  plain.save();
  plain.beginPath();
  plain.rect(0, 0, width, height);
  plain.clip();
  for (const [i, j] of inView) {
    const [tileX, tileY, tileWidth, tileHeight] = placeOfTile(view, tiles, i, j);
    if (
      tileX < left + width &&
      tileY < top + height &&
      tileX + tileWidth > left &&
      tileY + tileHeight > top
    ) {
      plain.drawImage(tiles.tiles.get(tileKey(i, j))!, tileX - left, tileY - top);
    }
  }
  plain.setTransform(scale, 0, 0, scale, view.mapLeft - left, view.mapTop - top);
  drawCastleReach(plain, s, frame, palette);
  plain.setTransform(1, 0, 0, 1, 0, 0);
  plain.globalCompositeOperation = 'destination-in';
  plain.drawImage(LIGHT_HOLE, flashX - left, flashY - top, radius * 2, radius * 2);
  plain.restore();
  g.drawImage(flashCanvas, 0, 0, width, height, left, top, width, height);
  g.globalAlpha = night * glowAlpha(frame.night);
  g.drawImage(LAMP_GLOW, flashX, flashY, radius * 2, radius * 2);
  g.globalAlpha = 1;
}
