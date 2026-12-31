// What a troop does about a rival wall in front of it: notices it, and looks for an opening beside it.
import { rnd } from '../chance.ts';
import { lengthOf } from '../exact-math.ts';
import { cross, segDist } from '../geometry.ts';
import { deep } from '../ground/deep-water.ts';
import { ally } from '../players.ts';
import { RULES } from '../rules.ts';
import type { State, Troop, Wall, Waypoint } from '../types.ts';
import { wallsNear } from '../wall-grid.ts';

/** The nearest rival wall that a troop would run into at (nx, ny), or null. A wall it is walking away from is not in the way. */
export function wallInWay(s: State, t: Troop, nx: number, ny: number) {
  let hit: Wall | null = null;
  let hd = RULES.wall.thick;
  for (const w of wallsNear(s, nx, ny)) {
    if (
      !(
        (nx < w.x1 - hd && nx < w.x2 - hd) ||
        (nx > w.x1 + hd && nx > w.x2 + hd) ||
        (ny < w.y1 - hd && ny < w.y2 - hd) ||
        (ny > w.y1 + hd && ny > w.y2 + hd)
      ) &&
      !ally(s, w.o, t.o)
    ) {
      const d = segDist(nx, ny, w.x1, w.y1, w.x2, w.y2);
      if (d < hd && d < segDist(t.x, t.y, w.x1, w.y1, w.x2, w.y2)) {
        hd = d;
        hit = w;
      }
    }
  }
  return hit;
}

/**
 * Look a short way along a rival wall for an opening, so breaches and loose ends get used. (gx, gy): where the troop wants to go. Returns the two
 * turns that lead through, or null.
 */
export function findGap(s: State, t: Troop, w: Wall, gx: number, gy: number): Waypoint[] | null {
  const l = lengthOf(w.x2 - w.x1, w.y2 - w.y1) || 1;
  const ux = (w.x2 - w.x1) / l;
  const uy = (w.y2 - w.y1) / l;
  let nx = -uy;
  let ny = ux;
  if (nx * (gx - t.x) + ny * (gy - t.y) < 0) {
    nx = -nx;
    ny = -ny;
  }
  const foes = s.walls.filter((v) => !ally(s, v.o, t.o) && lengthOf(v.x1 - t.x, v.y1 - t.y) < 190);
  const open = (a: number, b: number, c: number, d: number) => !foes.some((v) => cross(a, b, c, d, v));
  for (let k = 1; k <= 7; k++) {
    for (const g of rnd(s) < 0.5 ? [1, -1] : [-1, 1]) {
      const qx = t.x + ux * g * k * 14 - nx * 5;
      const qy = t.y + uy * g * k * 14 - ny * 5;
      const ex = qx + nx * 36;
      const ey = qy + ny * 36;
      // It must lead somewhere: beside a round gate, "past the end" is still outside.
      const gd = lengthOf(gx - ex, gy - ey) || 1;
      const far = Math.min(80, gd);
      if (!open(ex, ey, ex + ((gx - ex) / gd) * far, ey + ((gy - ey) / gd) * far)) continue;
      if (deep(s, qx, qy) || deep(s, ex, ey)) continue;
      if (
        open(t.x, t.y, qx, qy) &&
        open(qx, qy, ex, ey) &&
        open(qx + ux * 9, qy + uy * 9, ex + ux * 9, ey + uy * 9) &&
        open(qx - ux * 9, qy - uy * 9, ex - ux * 9, ey - uy * 9)
      ) {
        return [
          [qx, qy],
          [ex, ey],
        ];
      }
    }
  }
  return null;
}
