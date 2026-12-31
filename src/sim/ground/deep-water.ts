// The sea and the lakes, where nobody can go: what is under water, how far the shore is, and whether a walk stays dry.
import { cache, SC } from '../cache.ts';
import { cos, sin, TAU } from '../exact-math.ts';
import { inside, segDist, side } from '../geometry.ts';
import type { Outline, Point, SeaChart, ShoreLine, State } from '../types.ts';

// s.coast is the outline of the land, empty when the land fills the map. s.lakes is a list of outlines. All are [x, y] corners.
// What follows from them (which ground is dry, the ways round) is worked out once and kept outside the state.
const shores = (s: State) => (s.coast.length ? [s.coast, ...s.lakes] : s.lakes);

// How far it is to the nearest shore, from land or water. 1e9 when there is none
function shoreDist(s: State, x: number, y: number): number {
  let m = 1e9;
  for (const v of shores(s)) {
    for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
      m = Math.min(m, segDist(x, y, v[j][0], v[j][1], v[i][0], v[i][1]));
    }
  }
  return m;
}

function chart(s: State): SeaChart {
  const c = cache(s);
  let g = c.chart;
  if (!g || g.coast !== s.coast || g.lakes !== s.lakes || g.n !== s.lakes.length) {
    g = c.chart = {
      coast: s.coast,
      lakes: s.lakes,
      n: s.lakes.length,
      cols: Math.ceil(s.w / SC),
      rows: Math.ceil(s.h / SC),
      cells: new Uint8Array(Math.ceil(s.w / SC) * Math.ceil(s.h / SC)),
      clear: new Float32Array(Math.ceil(s.w / SC) * Math.ceil(s.h / SC)),
      ways: null,
    };
  }
  return g;
}
const sunk = (s: State, x: number, y: number) =>
  (s.coast.length > 0 && !inside(s.coast, x, y)) || s.lakes.some((l) => inside(l, x, y));

// Is this in a lake or the sea, where nobody can go?
function deep(s: State, x: number, y: number): boolean {
  if (!s.coast.length && !s.lakes.length) return false;
  const g = chart(s);
  const i = Math.floor(x / SC);
  const j = Math.floor(y / SC);
  if (i < 0 || j < 0 || i >= g.cols || j >= g.rows) return sunk(s, x, y);
  const k = i * g.rows + j;
  let v = g.cells[k];
  if (!v) {
    const mx = (i + 0.5) * SC;
    const my = (j + 0.5) * SC;
    v = g.cells[k] = shoreDist(s, mx, my) < SC ? 3 : sunk(s, mx, my) ? 2 : 1;
  } // 3: the shore runs through, so look closely
  return v === 3 ? sunk(s, x, y) : v === 2;
}

// Is there dry land all along a straight line?
function dryWay(s: State, x1: number, y1: number, x2: number, y2: number): boolean {
  if (!s.coast.length && !s.lakes.length) return true;
  const g = chart(s);
  const ci = Math.floor(x1 / SC);
  const cj = Math.floor(y1 / SC); // clear: how far the shore is at least from anywhere in the square, once asked. Most ways are shorter than that
  if (ci >= 0 && cj >= 0 && ci < g.cols && cj < g.rows) {
    const k = ci * g.rows + cj;
    const room = (g.clear[k] ||= Math.max(0.5, shoreDist(s, (ci + 0.5) * SC, (cj + 0.5) * SC) - SC));
    const dx = x2 - x1;
    const dy = y2 - y1;
    if (dx * dx + dy * dy < room * room) return true;
  }
  const lx = Math.min(x1, x2);
  const hx = Math.max(x1, x2);
  const ly = Math.min(y1, y2);
  const hy = Math.max(y1, y2);
  const dx = x2 - x1;
  const dy = y2 - y1;
  for (const { v, box } of (g.lines ||= shores(s).map(outline))) {
    if (box[0] > hx || box[2] < lx || box[1] > hy || box[3] < ly) continue;
    for (let i = 0; i < v.length; i += 4) {
      const ax = v[i];
      const ay = v[i + 1];
      const bx = v[i + 2];
      const by = v[i + 3];
      if ((ax < lx && bx < lx) || (ax > hx && bx > hx) || (ay < ly && by < ly) || (ay > hy && by > hy)) {
        continue;
      }
      if (
        dx * (ay - y1) - dy * (ax - x1) > 0 !== dx * (by - y1) - dy * (bx - x1) > 0 &&
        side(ax, ay, bx, by, x1, y1) > 0 !== side(ax, ay, bx, by, x2, y2) > 0
      ) {
        return false;
      }
    }
  }
  return true;
}

// A shore as one run of numbers, four to a stretch, and the box round it
function outline(v: Outline): ShoreLine {
  const o = new Float64Array(v.length * 4);
  const xs = v.map((p) => p[0]);
  const ys = v.map((p) => p[1]);
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) o.set([v[j][0], v[j][1], v[i][0], v[i][1]], i * 4);
  return { v: o, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
}

// The nearest dry ground, for anything that would otherwise end up in deep water.
function ashore(s: State, x: number, y: number): Point {
  if (!deep(s, x, y)) return [x, y];
  for (let r = 8; r < s.w + s.h; r += 8) {
    for (let i = 0; i < 24; i++) {
      const u = x + cos((i * TAU) / 24) * r;
      const v = y + sin((i * TAU) / 24) * r;
      if (u > 8 && v > 8 && u < s.w - 8 && v < s.h - 8 && !deep(s, u, v)) return [u, v];
    }
  }
  return [x, y];
}

export { shores, shoreDist, chart, deep, dryWay, ashore };
