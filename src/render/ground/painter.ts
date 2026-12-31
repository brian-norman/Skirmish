// Painting one piece of the ground, with all that lies in it, on a canvas of its own.
import type { SeenWar } from '../../seen.ts';
import { RULES } from '../../sim.ts';
import type { Box, Palette } from '../types.ts';
import { paintBridge } from './bridge.ts';
import { colourBeyond, kindOfGround } from './ground-kind.ts';
import { paintLand, showsDetail } from './land.ts';
import { traceEdgeOfLand, traceRiver, traceShore } from './outlines.ts';
import { landSheet } from './scratch.ts';
import { LAKE_SHOAL_WIDTH, paintLakeSeams, paintRipples } from './water.ts';

/** How far beyond its own edge a piece looks for things to draw, in map units. */
const BOX_MARGIN = 12;

/** How wide the shallow water along the coast is painted, half of it under the land, in map units. */
const COAST_SHOAL_WIDTH = 74;
/** How wide the shallows of a river are painted, in times its width, and the deep part in the middle of one that can be waded. */
const RIVER_SHOAL_SHARE = 1.2;
const WADED_RIVER_DEEP_SHARE = 0.5;
const RIPPLE_WIDTH = 2.4;

/** How far the sheet of land goes on beyond the piece on every side, so that shadow and bank come in from there: in map units, and pixels on top. */
const SHEET_MARGIN = 15;
const SHEET_MARGIN_PIXELS = 2;

/** Where the shadow of the land falls on the water, how deep its bank is, and how thick the line along the shore, in map units. */
const LAND_SHADOW_X = 6;
const LAND_SHADOW_Y = 14;
const BANK_DEPTH = 8;
const SHORE_LINE_WIDTH = 1.2;
/** The sheet is laid down in the colour of that line once in each of these directions, and then the land on top. */
const SHORE_LINE_DIRECTIONS = [
  [1, 0],
  [-1, 1],
  [-1, -1],
];

/** How far from its middle a bridge is seen, in map units. */
const BRIDGE_REACHES = 90;

/** A piece of the ground that is being painted. */
interface Piece {
  /** Its size, in pixels. */
  width: number;
  height: number;
  /** Pixels to a map unit. */
  scale: number;
  /** Where on the whole picture of the ground its top left corner is, in pixels. */
  offsetX: number;
  offsetY: number;
  /** The zoom whose detail it gets. */
  zoom: number;
  /** The part of the map it shows, and a little more. */
  box: Box;
}

/** From here on (x, y) are pixels. */
const usePixels = (g: CanvasRenderingContext2D) => g.setTransform(1, 0, 0, 1, 0, 0);

/** From here on (x, y) are a place on the map. `margin`: how many pixels the canvas goes on beyond the piece. */
function useMapUnits(g: CanvasRenderingContext2D, { scale, offsetX, offsetY }: Piece, margin = 0) {
  g.setTransform(scale, 0, 0, scale, margin - offsetX, margin - offsetY);
  g.lineCap = 'round';
  g.lineJoin = 'round';
}

/**
 * A piece of the ground on a canvas of its own: `scale` pixels to a map unit, from the pixel (offsetX, offsetY) of the whole picture on, with the
 * detail for `zoom`. The land is a sheet with the water cut out of it, so its edge is exactly the shore of the rules, wherever river, lake and sea
 * meet. Laid over the water it throws a shadow, and shows a bank to the south.
 */
export function paintGround(
  canvas: HTMLCanvasElement,
  s: SeenWar,
  palette: Palette,
  offsetX: number,
  offsetY: number,
  scale: number,
  zoom: number,
) {
  const g = canvas.getContext('2d', { alpha: false })!;
  const { width, height } = canvas;
  const box: Box = [
    offsetX / scale - BOX_MARGIN,
    offsetY / scale - BOX_MARGIN,
    (offsetX + width) / scale + BOX_MARGIN,
    (offsetY + height) / scale + BOX_MARGIN,
  ];
  const piece: Piece = { width, height, scale, offsetX, offsetY, zoom, box };
  const kind = kindOfGround(s, box, (offsetX + width / 2) / scale, (offsetY + height / 2) / scale);
  const hasRipples = showsDetail(zoom);
  usePixels(g);
  if (kind === 'land') {
    g.fillStyle = palette.land;
    g.fillRect(0, 0, width, height);
    useMapUnits(g, piece);
    paintLand(g, s, palette, zoom, box);
    return;
  }
  g.fillStyle = colourBeyond(s, palette);
  g.fillRect(0, 0, width, height);
  if (kind === 'beyond' && !(hasRipples && s.coast.length)) return;
  useMapUnits(g, piece);
  g.save();
  paintWater(g, s, palette);
  if (hasRipples) {
    g.strokeStyle = palette.foam;
    g.lineWidth = RIPPLE_WIDTH;
    paintRipples(g, s, ...box);
  }
  if (kind === 'mixed') {
    layLand(g, s, palette, piece);
    paintBridges(g, s, palette, piece);
  }
  g.restore();
}

/** The sea, the river and the lakes, without strokes. Without a coast nothing is painted beyond the edge of the map from here on. */
function paintWater(g: CanvasRenderingContext2D, s: SeenWar, palette: Palette) {
  g.beginPath();
  traceEdgeOfLand(g, s);
  if (s.coast.length) {
    g.strokeStyle = palette.shoal;
    g.lineWidth = COAST_SHOAL_WIDTH;
    g.stroke();
  } else {
    g.clip();
  }
  if (s.river.length || s.lakes.length) paintInlandWater(g, s, palette);
}

/** The river and the lakes. Pale is shallow, blue is deep. A river that can be waded is pale at the sides, one in flood is blue all over. */
function paintInlandWater(g: CanvasRenderingContext2D, s: SeenWar, palette: Palette) {
  g.save();
  g.beginPath();
  traceEdgeOfLand(g, s);
  g.clip();
  strokeRiver(g, s, palette.shoal, RIVER_SHOAL_SHARE);
  traceLakes(g, s);
  g.fillStyle = palette.water;
  g.fill();
  g.strokeStyle = palette.shoal;
  g.lineWidth = LAKE_SHOAL_WIDTH;
  g.stroke();
  paintLakeSeams(g, s, palette);
  g.restore();
  const isInFlood = s.wade !== undefined && s.wade < RULES.troop.wade;
  strokeRiver(g, s, palette.water, isInFlood ? RIVER_SHOAL_SHARE : WADED_RIVER_DEEP_SHARE);
}

/** Draws the river, if there is one, `share` times as wide as the rules have it. */
function strokeRiver(g: CanvasRenderingContext2D, s: SeenWar, colour: string, share: number) {
  if (!s.river.length) return;
  g.beginPath();
  traceRiver(g, s.river);
  g.strokeStyle = colour;
  g.lineWidth = RULES.river.width * share;
  g.lineCap = 'butt';
  g.stroke();
  g.lineCap = 'round';
}

/** Begins a path with the shores of all lakes. */
function traceLakes(g: CanvasRenderingContext2D, s: SeenWar) {
  g.beginPath();
  for (const lake of s.lakes) traceShore(g, lake);
}

/** Makes the sheet of land and lays it on the water, several times: as its shadow, its bank and the line along the shore, and then as it is. */
function layLand(g: CanvasRenderingContext2D, s: SeenWar, palette: Palette, piece: Piece) {
  const { scale } = piece;
  const margin = Math.ceil(SHEET_MARGIN * scale) + SHEET_MARGIN_PIXELS;
  const sheet = cutLandSheet(s, piece, margin);
  usePixels(g);
  if (s.coast.length || s.river.length || s.lakes.length) {
    g.globalAlpha = palette.shade;
    laySheet(g, margin, toPixels(LAND_SHADOW_X, scale), toPixels(LAND_SHADOW_Y, scale));
    g.globalAlpha = 1;
    dyeSheet(sheet, palette.bank);
    laySheet(g, margin, 0, toPixels(BANK_DEPTH, scale));
    dyeSheet(sheet, palette.shore);
    const lineWidth = toPixels(SHORE_LINE_WIDTH, scale);
    for (const [dx, dy] of SHORE_LINE_DIRECTIONS) laySheet(g, margin, dx * lineWidth, dy * lineWidth);
  }
  dyeSheet(sheet, palette.land);
  sheet.globalCompositeOperation = 'source-atop';
  useMapUnits(sheet, piece, margin);
  paintLand(sheet, s, palette, piece.zoom, piece.box);
  sheet.globalCompositeOperation = 'source-over';
  laySheet(g, margin, 0, 0);
}

/** A length on the map in whole pixels, 1 at least. */
const toPixels = (length: number, scale: number) => Math.max(1, Math.round(length * scale));

/** Makes the sheet as large as the piece with its margin, covers it in black where there is land, and cuts the water out of it. */
function cutLandSheet(s: SeenWar, piece: Piece, margin: number): CanvasRenderingContext2D {
  const width = piece.width + margin * 2;
  const height = piece.height + margin * 2;
  if (landSheet.width !== width || landSheet.height !== height) {
    landSheet.width = width;
    landSheet.height = height;
  }
  const sheet = landSheet.getContext('2d')!;
  usePixels(sheet);
  sheet.globalCompositeOperation = 'copy';
  sheet.fillStyle = 'transparent';
  sheet.fillRect(0, 0, width, height);
  sheet.globalCompositeOperation = 'source-over';
  useMapUnits(sheet, piece, margin);
  sheet.beginPath();
  traceEdgeOfLand(sheet, s);
  sheet.fillStyle = '#000';
  sheet.fill();
  sheet.globalCompositeOperation = 'destination-out';
  strokeRiver(sheet, s, '#000', 1);
  if (s.lakes.length) {
    traceLakes(sheet, s);
    sheet.fill();
  }
  return sheet;
}

/** Gives all the land on the sheet one colour. */
function dyeSheet(sheet: CanvasRenderingContext2D, colour: string) {
  usePixels(sheet);
  sheet.globalCompositeOperation = 'source-in';
  sheet.fillStyle = colour;
  sheet.fillRect(0, 0, landSheet.width, landSheet.height);
}

/** Lays the sheet of land on the piece, moved by (dx, dy) pixels. */
const laySheet = (g: CanvasRenderingContext2D, margin: number, dx: number, dy: number) =>
  g.drawImage(landSheet, dx - margin, dy - margin);

/** The bridges that can be seen on this piece. */
function paintBridges(g: CanvasRenderingContext2D, s: SeenWar, palette: Palette, piece: Piece) {
  const [x0, y0, x1, y1] = piece.box;
  useMapUnits(g, piece);
  for (const bridge of s.bridges) {
    const [x, y] = bridge;
    if (
      x > x0 - BRIDGE_REACHES &&
      x < x1 + BRIDGE_REACHES &&
      y > y0 - BRIDGE_REACHES &&
      y < y1 + BRIDGE_REACHES
    ) {
      paintBridge(g, bridge, palette);
    }
  }
}
