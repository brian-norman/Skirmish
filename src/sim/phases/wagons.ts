// Wagons on their way home, and the walls that stop them.
import { emit } from '../events.ts';
import { lengthOf } from '../exact-math.ts';
import { segDist } from '../geometry.ts';
import { deep } from '../ground/deep-water.ts';
import { inWater } from '../ground/river.ts';
import { quickest, setRoute } from '../ground/ways.ts';
import { ally } from '../players.ts';
import { NOBODY, RULES } from '../rules.ts';
import type { Drop, PlayerId, Point, State, Troop, Walker, Wall } from '../types.ts';
import { wallGridOf, wallsNear } from '../wall-grid.ts';
import { openCrate, ringOf } from './crates.ts';

/**
 * Moves a wagon by `dt` seconds. It goes home with whoever has it to themselves, and those standing by it walk along. `hauls`, a trick of the
 * campaign (`trait` and GIFTS in campaign.ts), walks it home twice as fast. d.wp is its way, as a troop's.
 */
export function haul(s: State, d: Drop, who: PlayerId, dt: number) {
  const W = RULES.wagon;
  d.bar = 0;
  if (who !== d.capBy) {
    if (who < 0 || !ally(s, who, d.capBy)) d.cap = 0;
    if (who < 0) d.left = s.t;
    d.capBy = who;
    d.to = null;
  }
  if (who < 0) return;
  if (d.cap < 1) {
    if ((d.cap += dt / W.hitch) < 1) return;
    d.cap = 1;
    if (s.players[who].hauls) d.v = 2;
    else if (d.v) d.v = 1;
    emit(s, 'haul', { id: d.id, x: d.x, y: d.y, o: who, was: d.had ?? NOBODY });
    d.had = who;
  }
  let b = s.structs.find((b) => b.id === d.to && b.o === who);
  if (!b) {
    let far = 1e18;
    for (const c of s.structs) {
      if (c.k === 'base' && c.o === who) {
        const q = quickest(s, d.x, d.y, c.x, c.y).cost;
        if (q < far) {
          far = q;
          b = c;
        }
      }
    }
    if (!b) return;
    d.to = b.id;
    d.wp = null;
    d.tx = b.x;
    d.ty = b.y;
    setRoute(s, d as Walker); // it has all of that now
  }
  const [x, y] = d.wp ? d.wp[0] : [b.x, b.y];
  const l = lengthOf(x - d.x, y - d.y);
  const m = Math.min(l, W.speed * (d.v || 1) * dt * (inWater(s, d.x, d.y) ? RULES.troop.wade * 1.5 : 1));
  const u = ((x - d.x) / (l || 1)) * m;
  const v = ((y - d.y) / (l || 1)) * m;
  const gap = (w: Wall, x: number, y: number) => segDist(x, y, w.x1, w.y1, w.x2, w.y2);
  const bar = wallsNear(s, d.x + u, d.y + v).find(
    (w) => !ally(s, w.o, who) && gap(w, d.x + u, d.y + v) < Math.min(14, gap(w, d.x, d.y)),
  );
  if (bar) {
    d.bar = bar.id;
    return;
  } // see `wallBarringWagon`
  d.x += u;
  d.y += v;
  if (d.wp && l < 6) {
    d.wp.length > 1 ? d.wp.shift() : (d.wp = null);
  }
  for (const t of s.troops) {
    if (t.o === who && !t.moving && lengthOf(t.x - d.x, t.y - d.y) < ringOf(d)) {
      t.tx += u;
      t.ty += v;
      if (deep(s, t.tx, t.ty)) {
        t.tx = d.x;
        t.ty = d.y;
      }
    }
  }
  if (lengthOf(b.x - d.x, b.y - d.y) < RULES.gate.radius) {
    d.gone = true;
    openCrate(s, d, who);
  }
}

/** Where a wagon on its way will be in so many seconds. */
export function whither(d: Drop, secs: number): { x: number; y: number } {
  if (d.k !== 'wagon' || d.capBy < 0 || !d.to || d.bar) return d;
  let x = d.x;
  let y = d.y;
  let left = secs * RULES.wagon.speed * (d.v || 1);
  for (const [u, v] of [...(d.wp || []), [d.tx, d.ty] as Point]) {
    const l = lengthOf(u - x, v - y);
    if (l >= left) return { x: x + ((u - x) / (l || 1)) * left, y: y + ((v - y) / (l || 1)) * left };
    left -= l;
    x = u;
    y = v;
  }
  return { x, y };
}

/** The wall in the way of the wagon this troop is walking home, if there is one. */
export const wallBarringWagon = (s: State, t: Troop) => {
  if (t.moving) return null;
  const d = s.drops.find(
    (d) => d.bar && d.capBy >= 0 && ally(s, d.capBy, t.o) && lengthOf(d.x - t.x, d.y - t.y) < ringOf(d),
  );
  const w = d && wallGridOf(s).byId.get(d.bar!);
  return w && !ally(s, w.o, t.o) ? w : null;
};
