// The quickest ways, over bridges and round deep water, and setting a troop or a wagon on one.
import { lengthOf } from '../exact-math.ts';
import { RULES } from '../rules.ts';
import type { State, Turn, Walker, Way, Waypoint, Ways } from '../types.ts';
import { deep, dryWay, seaChartOf, shoreDist, shoresOf } from './deep-water.ts';
import { riverCrossings } from './river.ts';

/** How much longer it takes to wade the river than to cross as much dry land, in units of dry walking. */
const wadingDelay = (s: State) => RULES.river.width * (1 / (s.wade || RULES.troop.wade) - 1);

/** How long the straight way from (a, b) to (c, d) takes, in units of dry walking. 1e9 when deep water is in the way. */
const straightCost = (s: State, a: number, b: number, c: number, d: number) =>
  dryWay(s, a, b, c, d) ? lengthOf(c - a, d - b) + riverCrossings(s, a, b, c, d) * wadingDelay(s) : 1e9;

/**
 * Everywhere a detour can turn: both ends of each bridge, and points along the shores where the land bends round the water.
 * `far` is the quickest time between any two, `via` the first turn to take. Time is in units of dry walking.
 * Worked out once, and again when the shores, the river, the bridges or the speed of wading change.
 */
function waysOf(s: State): Ways {
  const g = seaChartOf(s);
  const W = g.ways;
  const key = s.bridges.length + (s.wade || 0);
  if (W && W.key === key && W.river === s.river && W.bridges === s.bridges) return W;
  const P: Turn[] = [];
  const h = RULES.bridge.half;
  const m = RULES.water.margin; // [x, y, sideways x, y, how near counts as there]
  for (const [x, y, ux, uy] of s.bridges) {
    P.push([x + ux * h, y + uy * h, -uy, ux, 16], [x - ux * h, y - uy * h, -uy, ux, 16]);
  }
  for (const v of shoresOf(s)) {
    let px = 1e9;
    let py = 1e9;
    for (let i = 0; i < v.length; i++) {
      const a = v[(i + v.length - 1) % v.length];
      const b = v[i];
      const c = v[(i + 1) % v.length];
      const l = lengthOf(c[0] - a[0], c[1] - a[1]) || 1;
      let nx = -(c[1] - a[1]) / l;
      let ny = (c[0] - a[0]) / l;
      if (deep(s, b[0] + nx * 6, b[1] + ny * 6)) {
        nx = -nx;
        ny = -ny;
      } // towards the land
      if (nx * (a[0] + c[0] - 2 * b[0]) + ny * (a[1] + c[1] - 2 * b[1]) > -0.5) continue; // the water does not stick out here, so nobody turns
      const x = b[0] + nx * m;
      const y = b[1] + ny * m;
      if (
        lengthOf(x - px, y - py) < 58 ||
        x < 12 ||
        y < 12 ||
        x > s.w - 12 ||
        y > s.h - 12 ||
        deep(s, x, y) ||
        shoreDist(s, x, y) < m * 0.6
      ) {
        continue;
      }
      P.push([(px = x), (py = y), nx, ny, 30]);
    }
  }
  const n = P.length;
  const B = s.bridges.length * 2;
  const far = P.map((a, i) =>
    P.map((b, j) => (i === j ? 0 : i < B && j === (i ^ 1) ? 2 * h : straightCost(s, a[0], a[1], b[0], b[1]))),
  );
  const via = P.map(() => P.map((_, j) => j));
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      if (far[i][k] < 1e9) {
        for (let j = 0; j < n; j++) {
          if (far[i][k] + far[k][j] < far[i][j] - 1e-6) {
            far[i][j] = far[i][k] + far[k][j];
            via[i][j] = via[i][k];
          }
        }
      }
    }
  }
  return (g.ways = { key, river: s.river, bridges: s.bridges, P, far, via });
}

/** The quickest way between two places, by bridges and round lakes. a and b are its first and last turns, or -1 when straight is best. */
export function quickest(s: State, x1: number, y1: number, x2: number, y2: number): Way {
  let cost = straightCost(s, x1, y1, x2, y2);
  let a = -1;
  let b = -1;
  const { P, far } = waysOf(s);
  const ends: [last: number, cost: number][] = [];
  P.forEach((p, i) => {
    if (lengthOf(p[0] - x2, p[1] - y2) >= cost) return;
    const c = straightCost(s, p[0], p[1], x2, y2);
    if (c < cost) ends.push([i, c]);
  });
  P.forEach((p, i) => {
    const c = lengthOf(p[0] - x1, p[1] - y1);
    if (c >= cost || !ends.length) return;
    const q = straightCost(s, x1, y1, p[0], p[1]);
    if (q >= cost) return;
    for (const [j, e] of ends) {
      const all = q + far[i][j] + e;
      if (all < cost) {
        cost = all;
        a = i;
        b = j;
      }
    }
  });
  return { cost, a, b };
}

/**
 * Sets the turns that a troop or wagon takes to where it is going. It goes round when the straight way is under deep water, or when a bridge is
 * quicker than wading. Otherwise its turns stay as they are.
 */
export function setRoute(s: State, t: Walker) {
  if (!s.bridges.length && !s.lakes.length && !s.coast.length) return;
  if (riverCrossings(s, t.x, t.y, t.tx, t.ty) % 2 === 0 && dryWay(s, t.x, t.y, t.tx, t.ty)) return;
  const q = quickest(s, t.x, t.y, t.tx, t.ty);
  if (q.a >= 0) t.wp = turnsBetween(s, t, q.a, q.b);
}

/** The turns from place `a` to place `b` in `waysOf`, for this troop: three lanes side by side, so that a crowd does not walk in single file. */
function turnsBetween(s: State, t: Walker, a: number, b: number) {
  const { P, via } = waysOf(s);
  const lane = ((t.id % 3) - 1) * 13;
  const out: Waypoint[] = [];
  if (a < 0) return out;
  for (let i = a; ; i = via[i][b]) {
    const [x, y, u, v, r] = P[i];
    const k = r === 16 ? lane : lane / 2;
    out.push([x + u * k, y + v * k, r]);
    if (i === b) return out;
  }
}
