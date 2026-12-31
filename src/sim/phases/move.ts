// Everyone's steps: what they stand on, whom they see, where that makes them go, and what stops them.
import { cacheOf, GROUND_SQUARE, NO_ITEMS } from '../cache.ts';
import { lengthOf, roughAngle, TAU } from '../exact-math.ts';
import { inAnyCircle, nearestPointOn } from '../geometry.ts';
import { ashore, deep, dryWay, seaChartOf } from '../ground/deep-water.ts';
import { groundGridOf, height, steepness, WOOD } from '../ground/hills-and-woods.ts';
import { inWater, RIVER_SQUARE, riverGridOf } from '../ground/river.ts';
import { setRoute } from '../ground/ways.ts';
import { RULES } from '../rules.ts';
import { fillCloseSquares, nearestRival } from '../troop-grid.ts';
import type { Circle, RiverGrid, SeaChart, State } from '../types.ts';
import { WALL_SQUARE, wallGridOf } from '../wall-grid.ts';
import { jostle, PUSH } from './crowding.ts';
import { findGap, wallInWay } from './walls-in-the-way.ts';

/** Steps between two thoughts of those who have nothing to do, and between two looks at the takeovers. */
export const STEPS_BETWEEN_LOOKS = 3;

/** Which ways to try, in turn, for whoever would step into deep water: how much of the step to keep, and how much of it to turn sideways. */
const SHORE_SLIDES = [
  [0.7, 0.7],
  [0.7, -0.7],
  [0, 1],
  [0, -1],
];

/** The square that `circlesReaching` is asked about, -1 off the map. `move` sets it for each troop. */
let squareAsked = -1;

/**
 * Which of the forests or hills in `list` reach into the square `squareAsked`, for those who are not on plain ground. All of them off the map.
 * Worked out once for each square. `far`: how far a circle reaches, as a share of its radius.
 */
const circlesReaching = (s: State, list: Circle[], name: 'inWoods' | 'onHills', far: number) => {
  if (squareAsked < 0) return list;
  const g = cacheOf(s).ground!; // whoever sets `squareAsked` has called `groundGridOf`
  const a = g[name][squareAsked];
  if (a) return a;
  const x = (Math.floor(squareAsked / g.rows) + 0.5) * GROUND_SQUARE;
  const y = ((squareAsked % g.rows) + 0.5) * GROUND_SQUARE;
  return (g[name][squareAsked] = list.filter(
    (c) => lengthOf(c[0] - x, c[1] - y) < c[2] * far + GROUND_SQUARE,
  ));
};

/** Is this in a square that has been looked at, with no water in it? */
const surelyDry = (g: RiverGrid | SeaChart, size: number, x: number, y: number) => {
  const i = Math.floor(x / size);
  const j = Math.floor(y / size);
  return i >= 0 && j >= 0 && i < g.cols && j < g.rows && g.cells[i * g.rows + j] === 1;
};

/**
 * Moves everyone by `dt` seconds: takes in the ground they stand on and the nearest rival, turns and walks them, keeps them apart, and stops them
 * at deep water and rival walls. Whoever has nothing to do is only looked at now and then.
 */
export function move(s: State, dt: number) {
  const T = RULES.troop;
  const g = cacheOf(s).troops!; // `step` has just filled it
  const { x: X, y: Y } = g;
  const all = s.troops;
  const count = all.length;
  fillCloseSquares(g);
  // Asked for everyone in every step, and nearly always answered by the square they stand in, so look there before calling anything.
  const land = groundGridOf(s);
  const lies = land.cells;
  const lx = land.cols;
  const ly = land.rows;
  const river = s.river.length > 0 ? riverGridOf(s) : null;
  const water = s.coast.length || s.lakes.length ? seaChartOf(s) : null;
  const fence = wallGridOf(s);
  // How far apart two can have been when the squares were filled and still be within 12 now: nobody goes further in a step than this.
  // Whatever makes troops faster belongs in here, or now and then one is overlooked, too rarely for tools/lab/same.js to notice.
  g.reach =
    12.1 +
    (T.speed *
      Math.max(1, T.wade, s.wade || 0) *
      Math.max(1, RULES.supply.rushSpeed) *
      Math.max(1, RULES.hill.up, RULES.hill.down) +
      34) *
      dt *
      1.01;
  const widest = Math.max(...RULES.hill.rings);
  let jumped = false; // jumped: somebody was put back ashore, which is further, so look wider from then on
  for (let me = 0; me < count; me++) {
    const t = all[me];
    const li = Math.floor(t.x / GROUND_SQUARE);
    const lj = Math.floor(t.y / GROUND_SQUARE);
    const at = li < 0 || lj < 0 || li >= lx || lj >= ly ? -1 : li * ly + lj;
    if (
      !t.moving &&
      (s.n + t.id) % STEPS_BETWEEN_LOOKS &&
      t.x === t.px &&
      t.y === t.py &&
      !t.alert &&
      !t.aid &&
      !t.raze &&
      !(t.wait > 0) &&
      at >= 0 &&
      !lies[at]
    ) {
      continue;
    } // standing about on plain ground in peace: a look round ten times a second is plenty
    if (
      t.moving &&
      !t.wp &&
      !t.wall &&
      !(t.wait > 0) &&
      (s.n + t.id) % 45 === 0 &&
      !(river && inWater(s, t.x, t.y))
    ) {
      setRoute(s, t);
    } // put off their way by a wall or a fight
    t.px = t.x;
    t.py = t.y;
    t.wall = 0;
    if (t.wait > 0) t.wait -= dt;
    squareAsked = at;
    const lie = at < 0 ? 3 : lies[at];
    const slope = lie & 2 ? circlesReaching(s, s.hills, 'onHills', widest) : NO_ITEMS;
    t.land = lie & 1 && inAnyCircle(circlesReaching(s, s.woods, 'inWoods', 1), t.x, t.y) ? WOOD : 0;
    t.high = lie & 2 ? height(s, t.x, t.y, slope) : 0;
    // Idle troops look further afield, but only a few times a second.
    const foe = nearestRival(s, t, t.moving || (!t.alert && (s.n + t.id) % 6) ? T.contact : T.sight);
    if (!t.moving) t.alert = foe ? 1 : 0;
    const ex = foe ? foe.x - t.x : 0;
    const ey = foe ? foe.y - t.y : 0;
    const fd = foe ? Math.sqrt(ex * ex + ey * ey) : 1e9;
    let gx = t.tx;
    let gy = t.ty;
    let go = t.moving;
    const bank = !go && (t.aid ? t.aid[2] > 0 : !!foe); // bank: stay out of the river, even if pushed
    let swing = 0;
    let fx = 0;
    let fy = 0; // how far they may turn in this step, and to face what
    if (fd < T.contact) {
      // turn to face them, which takes a moment
      go = false;
      swing = T.turn * dt;
      fx = ex;
      fy = ey;
    } else if (!t.moving) {
      if (
        foe &&
        lengthOf(foe.x - t.tx, foe.y - t.ty) < (t.aid ? T.help : T.leash) &&
        dryWay(s, t.x, t.y, foe.x, foe.y)
      ) {
        gx = foe.x;
        gy = foe.y;
        go = true;
      } else if (t.aid) {
        gx = t.aid[0];
        gy = t.aid[1];
        go = true;
      } else if (t.raze && wallGridOf(s).byId.has(t.raze)) {
        const w = wallGridOf(s).byId.get(t.raze)!;
        [gx, gy] = nearestPointOn(w, t.x, t.y);
        go = lengthOf(gx - t.x, gy - t.y) > 13;
      } else {
        const u = gx - t.x;
        const v = gy - t.y;
        go = Math.sqrt(u * u + v * v) > 14;
      }
    } else if (t.wp) {
      if (lengthOf(t.wp[0][0] - t.x, t.wp[0][1] - t.y) < (t.wp[0][2] || 5)) {
        t.wp.length > 1 ? t.wp.shift() : (t.wp = null);
        t.best = 1e9;
        t.stuck = 0;
      }
      if (t.wp) {
        gx = t.wp[0][0];
        gy = t.wp[0][1];
      }
    }
    let vx = 0;
    let vy = 0;
    if (!go && fd >= T.contact) t.run = 0;
    if (go) {
      const u = gx - t.x;
      const w = gy - t.y;
      const d = Math.sqrt(u * u + w * w);
      if (t.moving && !t.wp && d < 4) {
        t.moving = false;
      } else if (d > 0.01) {
        const wet = river !== null && !surelyDry(river, RIVER_SQUARE, t.x, t.y) && inWater(s, t.x, t.y);
        const H = RULES.hill;
        const up = t.high ? steepness(s, t.x, t.y, (gx - t.x) / d, (gy - t.y) / d, slope) : 0;
        const v =
          T.speed *
          (up > 0 ? 1 + up * (H.up - 1) : 1 - up * (H.down - 1)) *
          (wet ? s.wade || T.wade : 1) *
          (s.players[t.o].rush! > s.t ? RULES.supply.rushSpeed : 1);
        const m = Math.min(v * dt, d);
        t.run = Math.min(RULES.charge.run * RULES.charge.clashes, (t.run || 0) + m);
        vx = ((gx - t.x) / d) * m;
        vy = ((gy - t.y) / d) * m;
        swing = (t.moving ? 9 : T.turn) * dt;
        fx = vx;
        fy = vy;
      }
      if (t.moving) {
        if (d < t.best - 0.5) {
          t.best = d;
          t.stuck = 0;
        } else t.stuck += dt;
        if (t.stuck > 1.2 && !t.wp && d < 70) {
          t.moving = false;
          t.tx = t.x;
          t.ty = t.y;
        }
        if (t.stuck > 3 && t.wp) {
          t.wp = null;
          t.stuck = 0;
          t.best = 1e9;
        }
      }
    }
    if (swing) {
      let da = roughAngle(fy, fx) - t.a;
      da -= TAU * Math.round(da / TAU);
      t.a += Math.max(-swing, Math.min(swing, da));
    }
    // Personal space.
    let sx = 0;
    let sy = 0;
    if (jostle(g, me, t, jumped)) {
      sx = PUSH[0];
      sy = PUSH[1];
    }
    const sl = Math.sqrt(sx * sx + sy * sy);
    if (sl > 1) {
      sx /= sl;
      sy /= sl;
    }
    if (sl > 0.12) {
      vx += sx * 34 * dt;
      vy += sy * 34 * dt;
    }
    if (!vx && !vy) continue;
    let nx = Math.max(6, Math.min(s.w - 6, t.x + vx));
    let ny = Math.max(6, Math.min(s.h - 6, t.y + vy));
    if (water && !surelyDry(water, GROUND_SQUARE, nx, ny) && deep(s, nx, ny)) {
      // slide along the shore
      let ok = false;
      for (const [c, q] of SHORE_SLIDES) {
        const x = t.x + vx * c - vy * q;
        const y = t.y + vx * q + vy * c;
        if (x > 6 && y > 6 && x < s.w - 6 && y < s.h - 6 && !deep(s, x, y)) {
          nx = x;
          ny = y;
          ok = true;
          break;
        }
      }
      if (!ok) {
        if (deep(s, t.x, t.y)) {
          [t.x, t.y] = ashore(s, t.x, t.y);
          X[me] = t.x;
          Y[me] = t.y;
          jumped = true;
          g.reach = 1e9;
        }
        continue;
      }
    }
    if (bank && river && inWater(s, nx, ny) && !inWater(s, t.x, t.y)) {
      t.run = 0;
      continue;
    }
    const wi = Math.floor(nx / WALL_SQUARE);
    const wj = Math.floor(ny / WALL_SQUARE);
    const w =
      wi >= 0 && wj >= 0 && wi < fence.cols && wj < fence.rows && !fence.cells[wi * fence.rows + wj].length
        ? null
        : wallInWay(s, t, nx, ny);
    if (!w) {
      t.x = X[me] = nx;
      t.y = Y[me] = ny;
      continue;
    }
    if (!go) continue;
    if (t.moving && t.wait <= 0) {
      t.wait = 1.6;
      t.wp = findGap(s, t, w, t.tx, t.ty);
    }
    if (!t.wp) {
      t.wall = w.id;
      t.stuck = 0;
      t.run = 0;
    }
  }
}
