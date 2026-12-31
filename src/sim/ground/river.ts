// The river, which is shallow: how far it is, where one has to wade, and how often a walk crosses it.
import { cache } from '../cache.ts';
import { segDist, side } from '../geometry.ts';
import { RULES } from '../rules.ts';
import type { RiverGrid, State } from '../types.ts';

const RC = 16; // squares for the sea and the lie of the land, and for the river

// How far it is to the middle of the river, 1e9 without one
function riverDist(s: State, x: number, y: number): number {
  let m = 1e9;
  for (let i = 1; i < s.river.length; i++) {
    const a = s.river[i - 1];
    const b = s.river[i];
    m = Math.min(m, segDist(x, y, a[0], a[1], b[0], b[1]));
  }
  return m;
}

function onBridge(s: State, x: number, y: number): boolean {
  const B = RULES.bridge;
  for (const [bx, by, ux, uy] of s.bridges) {
    const dx = x - bx;
    const dy = y - by;
    if (Math.abs(dx * ux + dy * uy) <= B.half && Math.abs(dy * ux - dx * uy) <= B.wide) return true;
  }
  return false;
}

// Whether a square is all river, all dry or both is worked out once, outside the state, like `deep`. A new river must be a new list.
function banks(s: State): RiverGrid {
  const c = cache(s);
  const half = RULES.river.width / 2;
  let g = c.wet;
  if (!g || g.river !== s.river || g.half !== half) {
    const cols = Math.ceil(s.w / RC);
    const rows = Math.ceil(s.h / RC);
    g = c.wet = { river: s.river, half, cols, rows, cells: new Uint8Array(cols * rows) };
  }
  return g;
}

function inRiver(s: State, x: number, y: number) {
  const g = banks(s);
  const half = g.half;
  const i = Math.floor(x / RC);
  const j = Math.floor(y / RC);
  if (i < 0 || j < 0 || i >= g.cols || j >= g.rows) return riverDist(s, x, y) < half;
  const k = i * g.rows + j;
  let v = g.cells[k];
  if (!v) {
    const d = riverDist(s, (i + 0.5) * RC, (j + 0.5) * RC);
    v = g.cells[k] = d < half - RC * 0.75 ? 2 : d > half + RC * 0.75 ? 1 : 3;
  } // 1 dry, 2 wet, 3: look closely
  return v === 3 ? riverDist(s, x, y) < half : v === 2;
}

// Does whoever stands here have to wade?
const inWater = (s: State, x: number, y: number): boolean =>
  s.river.length > 0 && inRiver(s, x, y) && !onBridge(s, x, y);

function fords(s: State, x1: number, y1: number, x2: number, y2: number) {
  // how often a straight walk crosses the river
  let n = 0;
  const v = s.river;
  for (let i = 1; i < v.length; i++) {
    const a = v[i - 1];
    const b = v[i];
    if (
      side(x1, y1, x2, y2, a[0], a[1]) > 0 !== side(x1, y1, x2, y2, b[0], b[1]) > 0 &&
      side(a[0], a[1], b[0], b[1], x1, y1) > 0 !== side(a[0], a[1], b[0], b[1], x2, y2) > 0
    ) {
      n++;
    }
  }
  return n;
}

export { RC, riverDist, onBridge, banks, inWater, fords };
