// From a field to shores: traces where the land ends.
import { lengthOf } from '../exact-math.ts';
import { inside } from '../geometry.ts';
import { RULES } from '../rules.ts';
import type { Field, Outline, Point, State } from '../types.ts';
import { joinFields } from './fields.ts';

/** How far apart the points are at which the field is looked at, in map units. */
const GRID = 24;
/** How much sea there is at least between the land and the edge of the map. */
const SEA_AT_EDGE = 14;
/** How much land there is at least outside every gate. */
const LAND_ROUND_GATE = 72;
/** How widely that land runs into the rest. */
const GATE_ROUNDING = 40;
/** Shores with fewer corners than this are specks. */
const FEWEST_CORNERS = 6;
/** How often a shore is smoothed, and how far apart its corners are at least once it is. */
const SMOOTHINGS = 3;
const CORNERS_APART = 34;
/** The smallest lake worth having, in square map units: a puddle is not worth the way round it. */
const SMALLEST_LAKE_AREA = 14000;

/** A field where it has been looked at: point (i, j) of the grid is number `i * rows + j`. */
interface FieldGrid {
  cols: number;
  rows: number;
  /** Never 0, so that a point is always either land or sea. */
  values: Float32Array;
}

/** Looks at the field all over the map, with room added round every base and the sea all along the edge. */
function sampleField(s: State, field: Field): FieldGrid {
  const cols = Math.ceil(s.w / GRID) + 1;
  const rows = Math.ceil(s.h / GRID) + 1;
  const values = new Float32Array(cols * rows);
  const roomForBase = RULES.gate.radius + LAND_ROUND_GATE;
  const bases = s.structs.filter((building) => building.k === 'base');
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const x = i * GRID;
      const y = j * GRID;
      let value = field(x, y);
      for (const base of bases) {
        value = joinFields(value, roomForBase - lengthOf(x - base.x, y - base.y), GATE_ROUNDING);
      }
      const fromEdge = Math.min(x, s.w - x, y, s.h - y);
      values[i * rows + j] = Math.min(value, fromEdge - SEA_AT_EDGE) || 1e-6;
    }
  }
  return { cols, rows, values };
}

// An edge runs between two neighbouring points of the grid. Its number is twice that of its first point, plus 1 when it runs down and not right.

/** Where the shore crosses an edge: where the field would be 0 if it changed evenly from one end to the other. */
function shoreOnEdge({ rows, values }: FieldGrid, edge: number): Point {
  const point = edge >> 1;
  const runsDown = edge % 2 === 1;
  const i = Math.floor(point / rows);
  const j = point % rows;
  const neighbour = point + (runsDown ? 1 : rows);
  const share = values[point] / (values[point] - values[neighbour]);
  return runsDown ? [i * GRID, (j + share) * GRID] : [(i + share) * GRID, j * GRID];
}

/**
 * Walks round each square of the grid: where the land ends the shore comes in, and it goes out again where the land begins. Returns the edge at
 * which it goes out for each at which it comes in, which is the edge where it comes into the next square.
 */
function traceShores({ cols, rows, values }: FieldGrid): Map<number, number> {
  const nextEdge = new Map<number, number>();
  for (let i = 0; i < cols - 1; i++) {
    for (let j = 0; j < rows - 1; j++) {
      const point = i * rows + j;
      const corners = [point, point + rows, point + rows + 1, point + 1];
      const edges = [point * 2, (point + rows) * 2 + 1, (point + 1) * 2, point * 2 + 1];
      const land = corners.map((corner) => values[corner] > 0);
      for (let side = 0; side < 4; side++) {
        if (!land[side] || land[(side + 1) % 4]) continue;
        let out = (side + 1) % 4;
        while (land[out] || !land[(out + 1) % 4]) out = (out + 1) % 4;
        nextEdge.set(edges[side], edges[out]);
      }
    }
  }
  return nextEdge;
}

/** Follows the shores from edge to edge until each is closed. Empties `nextEdge` on the way. */
function followShores(grid: FieldGrid, nextEdge: Map<number, number>): Outline[] {
  const outlines: Outline[] = [];
  for (const start of nextEdge.keys()) {
    const outline: Outline = [];
    let edge = start;
    let next = nextEdge.get(edge);
    while (next !== undefined) {
      outline.push(shoreOnEdge(grid, edge));
      nextEdge.delete(edge);
      edge = next;
      next = nextEdge.get(edge);
    }
    if (outline.length >= FEWEST_CORNERS) outlines.push(outline);
  }
  return outlines;
}

/** How much an outline has inside it, in square map units. */
function areaOf(outline: Outline): number {
  let doubled = 0;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    doubled += outline[j][0] * outline[i][1] - outline[i][0] * outline[j][1];
  }
  return Math.abs(doubled / 2);
}

/** Moves every corner towards the two beside it. */
const smoothedOnce = (outline: Outline): Outline =>
  outline.map((corner, i): Point => {
    const before = outline[(i + outline.length - 1) % outline.length];
    const after = outline[(i + 1) % outline.length];
    return [(before[0] + 2 * corner[0] + after[0]) / 4, (before[1] + 2 * corner[1] + after[1]) / 4];
  });

/** The same shore without the steps of the grid, with fewer corners, and all of them in whole numbers. */
function smoothShore(outline: Outline): Outline {
  let smooth = outline;
  for (let round = 0; round < SMOOTHINGS; round++) smooth = smoothedOnce(smooth);
  const kept: Outline = [];
  for (const corner of smooth) {
    const last = kept.at(-1);
    if (!last || lengthOf(corner[0] - last[0], corner[1] - last[1]) >= CORNERS_APART) kept.push(corner);
  }
  return kept.map(([x, y]): Point => [Math.round(x), Math.round(y)]);
}

/**
 * Turns a field into the shores of a map. The biggest land there is becomes the coast, and the water inside it lakes. Every base gets room to walk
 * round its gate. Sets `s.coast` and `s.lakes`, or leaves both alone when there is no shore at all.
 */
export function mould(s: State, field: Field) {
  const grid = sampleField(s, field);
  const [mainland, ...others] = followShores(grid, traceShores(grid))
    .map((outline) => ({ outline, area: areaOf(outline) }))
    .sort((a, b) => b.area - a.area);
  if (!mainland) return;
  s.coast = smoothShore(mainland.outline);
  s.lakes = others
    .filter(({ outline, area }) => {
      const [x, y] = outline[0];
      // an island in a lake is out of reach
      const inLake = () => others.some((other) => other.area > area && inside(other.outline, x, y));
      return area > SMALLEST_LAKE_AREA && inside(mainland.outline, x, y) && !inLake();
    })
    .map(({ outline }) => smoothShore(outline));
}
