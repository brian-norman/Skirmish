// Painting what is on the water: strokes, and the shores where lakes meet.
import type { SeenWar } from '../../seen.ts';
import * as Sim from '../../sim.ts';
import { RULES } from '../../sim.ts';
import type { Outline, Point } from '../../sim/types.ts';
import { chanceAt } from '../maths.ts';
import type { Palette, LakeShores } from '../types.ts';

/** How wide the shallow water round a lake is painted, half of it under the land, in map units. */
export const LAKE_SHOAL_WIDTH = 34;
/** The same where it is painted over with deep water. A little wider, or a pale line would be left. */
const SEAM_WIDTH = 37;

/** One stroke for so many map units of a river. */
const RIVER_STROKE_EVERY = 30;
/** How much of its width has strokes, and how many of the places for one do: shares. */
const RIVER_STROKE_SPREAD = 0.66;
const RIVER_STROKE_CHANCE = 0.75;
/** A quarter of the length of a stroke in a river, in map units: the shortest, and how much longer it may be. */
const SHORTEST_RIVER_STROKE = 3;
const RIVER_STROKE_VARIES = 1.8;

/** Deep water has a place for one stroke in every field of this size, in map units. */
const FIELD_WIDTH = 74;
const FIELD_HEIGHT = 58;
const DEEP_STROKE_CHANCE = 0.6;
/** A quarter of its length, and how far from the shore it stays, in map units. */
const DEEP_STROKE = 5.5;
const CLEAR_OF_SHORE = 34;

/** Map units from one place to the next where a shore is looked at for whether it lies in another lake. */
const SHORE_STEP = 12;

/** Adds one stroke with its middle at (x, y) to the path. (dx, dy) is a quarter of it. */
function traceWave(g: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number) {
  g.moveTo(x - dx * 2, y - dy * 2);
  g.quadraticCurveTo(x - dx + dy, y - dy - dx, x, y);
  g.quadraticCurveTo(x + dx - dy, y + dy + dx, x + dx * 2, y + dy * 2);
}

/** Short strokes on the water, in a box of the map: along the stream, and here and there where it is deep. They keep still. */
export function paintRipples(
  g: CanvasRenderingContext2D,
  s: SeenWar,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  g.beginPath();
  for (let i = 1; i < s.river.length - 1; i++) traceRiverWaves(g, s, i, x0, y0, x1, y1);
  if (s.coast.length || s.lakes.length) traceDeepWaves(g, s, x0, y0, x1, y1);
  g.stroke();
}

/** Adds the strokes along bend `i` of the river to the path: from halfway to the bend before it to halfway to the next, as `traceRiver` draws it. */
function traceRiverWaves(
  g: CanvasRenderingContext2D,
  s: SeenWar,
  i: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  const [bendX, bendY] = s.river[i];
  const [beforeX, beforeY] = s.river[i - 1];
  const [afterX, afterY] = s.river[i + 1];
  const startX = i > 1 ? (beforeX + bendX) / 2 : beforeX;
  const startY = i > 1 ? (beforeY + bendY) / 2 : beforeY;
  const endX = (bendX + afterX) / 2;
  const endY = (bendY + afterY) / 2;
  const count = Math.max(1, Math.round(Math.hypot(endX - startX, endY - startY) / RIVER_STROKE_EVERY));
  for (let j = 0; j < count; j++) {
    const done = (j + 0.5) / count;
    const left = 1 - done;
    const dx = left * (bendX - startX) + done * (endX - bendX);
    const dy = left * (bendY - startY) + done * (endY - bendY);
    const length = Math.hypot(dx, dy) || 1;
    const aside = (chanceAt(i, j) - 0.5) * RULES.river.width * RIVER_STROKE_SPREAD;
    const size = SHORTEST_RIVER_STROKE + RIVER_STROKE_VARIES * chanceAt(j, i);
    const x = left * left * startX + 2 * left * done * bendX + done * done * endX - (dy / length) * aside;
    const y = left * left * startY + 2 * left * done * bendY + done * done * endY + (dx / length) * aside;
    const isInBox = x > x0 && x < x1 && y > y0 && y < y1;
    if (isInBox && chanceAt(j + 5, i) < RIVER_STROKE_CHANCE && !Sim.deep(s, x, y)) {
      traceWave(g, x, y, (dx / length) * size, (dy / length) * size);
    }
  }
}

/** Adds the strokes on deep water to the path, here and there. */
function traceDeepWaves(
  g: CanvasRenderingContext2D,
  s: SeenWar,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  for (let i = Math.floor(x0 / FIELD_WIDTH); i * FIELD_WIDTH < x1; i++) {
    for (let j = Math.floor(y0 / FIELD_HEIGHT); j * FIELD_HEIGHT < y1; j++) {
      const x = (i + 0.2 + 0.6 * chanceAt(i, j)) * FIELD_WIDTH;
      const y = (j + 0.2 + 0.6 * chanceAt(j, i + 7)) * FIELD_HEIGHT;
      const isWanted = chanceAt(i + 3, j) < DEEP_STROKE_CHANCE;
      if (isWanted && Sim.deep(s, x, y) && Sim.shoreDist(s, x, y) > CLEAR_OF_SHORE) {
        traceWave(g, x, y, DEEP_STROKE, 0);
      }
    }
  }
}

/** The shores that were last worked out. */
let lastShores: LakeShores | null = null;

/** Which parts of the shores of these lakes lie in another lake. Worked out once for a map. */
function shoresOf(lakes: Outline[]): LakeShores {
  if (lastShores?.of === lakes && lastShores.n === lakes.length) return lastShores;
  const shores: LakeShores = { of: lakes, n: lakes.length, seam: new Path2D(), rim: new Path2D() };
  for (const lake of lakes) {
    for (let i = 0; i < lake.length; i++) {
      addSide(shores, lake, lake[i], lake[(i + 1) % lake.length]);
    }
  }
  lastShores = shores;
  return shores;
}

/** Adds one side of a lake to the seams and the rims, step by step. */
function addSide({ of: lakes, seam, rim }: LakeShores, lake: Outline, from: Point, to: Point) {
  const [x, y] = from;
  const [toX, toY] = to;
  const count = Math.ceil(Math.hypot(toX - x, toY - y) / SHORE_STEP);
  const placeAt = (step: number): Point => [x + ((toX - x) * step) / count, y + ((toY - y) * step) / count];
  for (let j = 0; j < count; j++) {
    const middle = placeAt(j + 0.5);
    const isInAnother = lakes.some((other) => other !== lake && Sim.inside(other, ...middle));
    const path = isInAnother ? seam : rim;
    path.moveTo(...placeAt(j));
    path.lineTo(...placeAt(j + 1));
  }
}

/** Mends the shores where two lakes overlap: there the shore of the one lies in the other, and is no shore at all. */
export function paintLakeSeams(g: CanvasRenderingContext2D, s: SeenWar, palette: Palette) {
  if (s.lakes.length < 2) return;
  const { seam, rim } = shoresOf(s.lakes);
  g.lineCap = 'round';
  g.strokeStyle = palette.water;
  g.lineWidth = SEAM_WIDTH;
  g.stroke(seam);
  // Deep water over the seam of the one had taken some of the shallows of the other
  g.strokeStyle = palette.shoal;
  g.lineWidth = LAKE_SHOAL_WIDTH;
  g.stroke(rim);
}
