// What idle troops do by themselves: help their neighbours, and pull down rival walls.
import { lengthOf } from '../exact-math.ts';
import { segDist } from '../geometry.ts';
import { dryWay } from '../ground/deep-water.ts';
import { inWater } from '../ground/river.ts';
import { ally, teamOf } from '../players.ts';
import { RULES } from '../rules.ts';
import { nearestRival } from '../troop-grid.ts';
import type { PlayerId, State, Troop, Wall, WallId } from '../types.ts';
import { wallGridOf } from '../wall-grid.ts';
import { ringOf } from './crates.ts';
import { wallBarringWagon } from './wagons.ts';

/**
 * Idle troops look after their own, and their teammates': whoever stands closest goes to meet rivals who are at a building,
 * a wall or a fight nearby, and walks back to their post when it is over. With no trouble about, they
 * pull down rival walls within reach. Rivals wading across are met on the bank, where an extra die still counts:
 * nobody goes in after them unless they have stopped there. Orders always come first.
 */
export function rally(s: State) {
  const T = RULES.troop;
  const all = s.troops;
  const P = s.players;
  const spots = P.map((): number[] | null => null); // spots: where a player is busy taking a building or opening a crate
  const spot = (o: PlayerId, x: number, y: number, r: number) => {
    if (o >= 0) (spots[o] ||= []).push(x, y, r);
  };
  for (const b of s.structs) spot(b.capBy, b.x, b.y, RULES[b.k].attackRadius);
  for (const d of s.drops) spot(d.capBy, d.x, d.y, ringOf(d));
  const idle = P.map((): Troop[] => []);
  const foes = P.map((): Troop[] => []);
  for (let i = 0; i < all.length; i++) {
    const t = all[i];
    t.aid = null;
    if (!t.moving) idle[t.o].push(t);
  }
  const byId = wallGridOf(s).byId;
  const posts: number[] = [];
  for (const b of s.structs) {
    if (b.o >= 0) {
      const r = RULES[b.k].attackRadius + 40;
      posts.push(b.x, b.y, r * r, teamOf(s, b.o));
    }
  }
  for (let j = 0; j < all.length; j++) {
    const e = all[j];
    const ex = e.x;
    const ey = e.y;
    let upset = 0;
    const et = P[e.o].team;
    const bar = wallBarringWagon(s, e);
    const w = (e.wall && byId.get(e.wall)) || (!e.moving && e.raze && byId.get(e.raze)) || bar;
    if (w && (e.wall || w === bar || segDist(ex, ey, w.x1, w.y1, w.x2, w.y2) < 17)) {
      upset |= 1 << teamOf(s, w.o);
    }
    for (let i = 0; i < posts.length; i += 4) {
      const u = posts[i] - ex;
      const v = posts[i + 1] - ey;
      if (u * u + v * v < posts[i + 2] && posts[i + 3] !== et) upset |= 1 << posts[i + 3];
    }
    const n = nearestRival(s, e, T.contact * 1.5);
    if (n) upset |= 1 << P[n.o].team;
    if (upset) for (const p of P) if (upset & (1 << p.team)) foes[p.id].push(e);
  }
  for (const p of P) {
    const walls = s.walls.filter((w) => !ally(s, w.o, p.id));
    const mine = idle[p.id];
    const F = foes[p.id];
    if (!F.length && !walls.length) {
      for (const t of mine) t.raze = 0;
      continue;
    }
    const at = spots[p.id];
    const free = !at
      ? mine
      : mine.filter((t) => {
          for (let i = 0; i < at.length; i += 3) {
            if (lengthOf(at[i] - t.x, at[i + 1] - t.y) < at[i + 2]) {
              t.raze = 0;
              return false;
            }
          }
          return true;
        });
    if (F.length && free.length) sendHelp(s, free, F);
    if (walls.length) {
      let W = wallEnds;
      if (W.length < walls.length * 2) W = wallEnds = new Float64Array(walls.length * 4);
      for (let i = 0; i < walls.length; i++) {
        W[i * 2] = walls[i].x1;
        W[i * 2 + 1] = walls[i].y1;
      }
    }
    for (const t of free) {
      if (t.aid) t.raze = 0;
      else if (!(t.raze && byId.has(t.raze))) t.raze = walls.length ? wallToRaze(s, t, walls) : 0;
    }
  }
}

/** One end of every rival wall, and where the idle are and belong: as plain numbers, which are quicker to go through. Made bigger when needed. */
let wallEnds = new Float64Array(1024);
let idlePlaces = new Float64Array(1024);

/** Sends the idle troops nearest to each rival in `foes`, `helpers` at most, in the order of `foes`: of two as near the first goes. */
function sendHelp(s: State, spare: Troop[], foes: Troop[]) {
  const T = RULES.troop;
  const H = T.help * T.help;
  const n = spare.length;
  let left = n;
  if (idlePlaces.length < n * 4) idlePlaces = new Float64Array(n * 8);
  const S = idlePlaces;
  for (let i = 0; i < n; i++) {
    const t = spare[i];
    const k = i * 4;
    S[k] = t.x;
    S[k + 1] = t.y;
    S[k + 2] = t.tx;
    S[k + 3] = t.ty;
  }
  for (const e of foes) {
    if (!left) return;
    const ex = e.x;
    const ey = e.y;
    const crossing = +(inWater(s, ex, ey) && (e.moving || lengthOf(e.tx - ex, e.ty - ey) > 14));
    for (let k = 0; k < T.helpers; k++) {
      let best = -1;
      let bd = 1e18;
      for (let i = 0; i < n * 4; i += 4) {
        const u = S[i] - ex;
        const v = S[i + 1] - ey;
        const d = u * u + v * v;
        if (!(d < bd)) continue;
        const a = S[i + 2] - ex;
        const b = S[i + 3] - ey;
        if (a * a + b * b < H && dryWay(s, S[i], S[i + 1], ex, ey)) {
          bd = d;
          best = i;
        }
      }
      if (best < 0) break;
      spare[best >> 2].aid = [ex, ey, crossing];
      S[best] = 1e12;
      left--; // out of anyone's reach
    }
  }
}

/** The wall nearest to where somebody stands, as long as it is near their post. 0 when there is none. `rally` has filled `wallEnds` from `walls`. */
function wallToRaze(s: State, t: Troop, walls: Wall[]): WallId {
  const T = RULES.troop;
  const W = wallEnds;
  const tx = t.tx;
  const ty = t.ty;
  const far = T.raze + 45;
  let d = T.raze;
  let id = 0;
  for (let i = 0; i < walls.length; i++) {
    const u = W[i * 2] - tx;
    const v = W[i * 2 + 1] - ty;
    if (u >= far || u <= -far || v >= far || v <= -far) continue;
    const w = walls[i];
    if (segDist(tx, ty, w.x1, w.y1, w.x2, w.y2) >= T.raze) continue;
    const q = segDist(t.x, t.y, w.x1, w.y1, w.x2, w.y2);
    if (q < d && dryWay(s, t.x, t.y, (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2)) {
      d = q;
      id = w.id;
    }
  }
  return id;
}
