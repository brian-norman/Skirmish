// The sea and the lakes, where nobody can go: what is under water, how far the shore is, and whether a walk stays dry.
// s.coast is the outline of the land, empty when the land fills the map. s.lakes is a list of outlines. All are [x, y] corners.
// What follows from them (which ground is dry, the ways round) is worked out once and kept outside the state.
import { cacheOf, GROUND_SQUARE } from '../cache.ts';
import { cos, sin, TAU } from '../exact-math.ts';
import { inside, segDist, sideOfLine } from '../geometry.ts';
import type { Outline, Point, SeaChart, ShoreLine, State } from '../types.ts';

/** How far the shore is when there is none. */
const NO_SHORE = 1e9;

// What `SeaChart.cells` says about a square. 0 is one that nobody has looked at yet.
const LAND = 1;
const WATER = 2;
/** The shore runs through it, or close by, so each place in it needs a close look. */
const BOTH = 3;

/** The least that `SeaChart.clear` says, in map units: it must not be 0, which means that nobody has asked. */
const LEAST_CLEAR = 0.5;

/** Whoever is in deep water looks for land in circles, each this much wider than the last, in map units. */
const SEARCH_RING = 8;
/** In how many directions they look. */
const SEARCH_DIRECTIONS = 24;
/** How far from the edge of the map the land that they find has to be, in map units. */
const SEARCH_EDGE = 8;

/** All shores: of the land, unless it fills the map, and of the lakes. */
export const shoresOf = (s: State) => (s.coast.length ? [s.coast, ...s.lakes] : s.lakes);

/** How far it is to the nearest shore, from land or water. 1e9 when there is none. */
export function shoreDist(s: State, x: number, y: number): number {
  let nearest = NO_SHORE;
  for (const shore of shoresOf(s)) {
    for (let i = 0, before = shore.length - 1; i < shore.length; before = i++) {
      nearest = Math.min(
        nearest,
        segDist(x, y, shore[before][0], shore[before][1], shore[i][0], shore[i][1]),
      );
    }
  }
  return nearest;
}

/** What is remembered about deep water: which squares are dry, and the ways round. Made again when the shores have been replaced. */
export function seaChartOf(s: State): SeaChart {
  const cache = cacheOf(s);
  const chart = cache.chart;
  if (chart && chart.coast === s.coast && chart.lakes === s.lakes && chart.n === s.lakes.length) return chart;
  cache.chart = emptySeaChart(s);
  return cache.chart;
}

/** A chart of the shores as they are now, on which nothing has been looked at yet. */
function emptySeaChart(s: State): SeaChart {
  const cols = Math.ceil(s.w / GROUND_SQUARE);
  const rows = Math.ceil(s.h / GROUND_SQUARE);
  return {
    coast: s.coast,
    lakes: s.lakes,
    n: s.lakes.length,
    cols,
    rows,
    cells: new Uint8Array(cols * rows),
    clear: new Float32Array(cols * rows),
    ways: null,
  };
}

/** The same as `deep`, by going round every shore. */
const deepByOutline = (s: State, x: number, y: number) =>
  (s.coast.length > 0 && !inside(s.coast, x, y)) || s.lakes.some((lake) => inside(lake, x, y));

/** What there is in square (i, j) of the chart: `LAND`, `WATER` or `BOTH`. */
function lookAtSquare(s: State, i: number, j: number) {
  const middleX = (i + 0.5) * GROUND_SQUARE;
  const middleY = (j + 0.5) * GROUND_SQUARE;
  if (shoreDist(s, middleX, middleY) < GROUND_SQUARE) return BOTH;
  return deepByOutline(s, middleX, middleY) ? WATER : LAND;
}

/** Is this in a lake or the sea, where nobody can go? Nearly always answered by the square it is in. */
export function deep(s: State, x: number, y: number): boolean {
  if (!s.coast.length && !s.lakes.length) return false;
  const chart = seaChartOf(s);
  const i = Math.floor(x / GROUND_SQUARE);
  const j = Math.floor(y / GROUND_SQUARE);
  if (i < 0 || j < 0 || i >= chart.cols || j >= chart.rows) return deepByOutline(s, x, y);
  const square = i * chart.rows + j;
  let content = chart.cells[square];
  if (!content) {
    content = lookAtSquare(s, i, j);
    chart.cells[square] = content;
  }
  return content === BOTH ? deepByOutline(s, x, y) : content === WATER;
}

/** Is there dry land all along a straight line? */
export function dryWay(s: State, x1: number, y1: number, x2: number, y2: number): boolean {
  if (!s.coast.length && !s.lakes.length) return true;
  const chart = seaChartOf(s);
  if (staysClearOfShores(s, chart, x1, y1, x2, y2)) return true;
  chart.lines ||= shoresOf(s).map(shoreLineOf);
  for (const line of chart.lines) if (crossesShore(line, x1, y1, x2, y2)) return false;
  return true;
}

/** Is this way too short to get to any shore, as most ways are? Answered by the square it begins in, so false when that is not known. */
function staysClearOfShores(s: State, chart: SeaChart, x1: number, y1: number, x2: number, y2: number) {
  const i = Math.floor(x1 / GROUND_SQUARE);
  const j = Math.floor(y1 / GROUND_SQUARE);
  if (i < 0 || j < 0 || i >= chart.cols || j >= chart.rows) return false;
  const square = i * chart.rows + j;
  let clear = chart.clear[square];
  if (!clear) {
    const fromMiddle = shoreDist(s, (i + 0.5) * GROUND_SQUARE, (j + 0.5) * GROUND_SQUARE);
    clear = Math.max(LEAST_CLEAR, fromMiddle - GROUND_SQUARE);
    chart.clear[square] = clear;
  }
  const dx = x2 - x1;
  const dy = y2 - y1;
  return dx * dx + dy * dy < clear * clear;
}

/** Does a straight way cross this shore? Most stretches are passed over at once, as they lie wholly to one side of it. */
function crossesShore({ v: ends, box }: ShoreLine, x1: number, y1: number, x2: number, y2: number) {
  const left = Math.min(x1, x2);
  const right = Math.max(x1, x2);
  const top = Math.min(y1, y2);
  const bottom = Math.max(y1, y2);
  if (box[0] > right || box[2] < left || box[1] > bottom || box[3] < top) return false;
  for (let i = 0; i < ends.length; i += 4) {
    const ax = ends[i];
    const ay = ends[i + 1];
    const bx = ends[i + 2];
    const by = ends[i + 3];
    if (
      (ax < left && bx < left) ||
      (ax > right && bx > right) ||
      (ay < top && by < top) ||
      (ay > bottom && by > bottom)
    ) {
      continue;
    }
    if (
      sideOfLine(x1, y1, x2, y2, ax, ay) > 0 !== sideOfLine(x1, y1, x2, y2, bx, by) > 0 &&
      sideOfLine(ax, ay, bx, by, x1, y1) > 0 !== sideOfLine(ax, ay, bx, by, x2, y2) > 0
    ) {
      return true;
    }
  }
  return false;
}

/** A shore as one run of numbers, four to a stretch, and the box round it. */
function shoreLineOf(shore: Outline): ShoreLine {
  const ends = new Float64Array(shore.length * 4);
  const xs = shore.map((corner) => corner[0]);
  const ys = shore.map((corner) => corner[1]);
  for (let i = 0, before = shore.length - 1; i < shore.length; before = i++) {
    ends.set([xs[before], ys[before], xs[i], ys[i]], i * 4);
  }
  return { v: ends, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
}

/** The nearest dry ground, for anything that would otherwise end up in deep water. */
export function ashore(s: State, x: number, y: number): Point {
  if (!deep(s, x, y)) return [x, y];
  for (let radius = SEARCH_RING; radius < s.w + s.h; radius += SEARCH_RING) {
    for (let i = 0; i < SEARCH_DIRECTIONS; i++) {
      const landX = x + cos((i * TAU) / SEARCH_DIRECTIONS) * radius;
      const landY = y + sin((i * TAU) / SEARCH_DIRECTIONS) * radius;
      const onMap =
        landX > SEARCH_EDGE && landY > SEARCH_EDGE && landX < s.w - SEARCH_EDGE && landY < s.h - SEARCH_EDGE;
      if (onMap && !deep(s, landX, landY)) return [landX, landY];
    }
  }
  return [x, y];
}
