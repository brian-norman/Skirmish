// What may go where: why a building or a wall is refused at a place, and what stands there already.
import { lengthOf } from './exact-math.ts';
import { inAnyCircle, segDist, segmentGap, shortened } from './geometry.ts';
import { deep, shoreDist, shoresOf } from './ground/deep-water.ts';
import { riverDist } from './ground/river.ts';
import { ally } from './players.ts';
import { RULES } from './rules.ts';
import type { Obstacle, PlayerId, Segment, State, Struct, StructKind } from './types.ts';

/** Why a building cannot go here, or '' when it can. */
export function blockedAt(s: State, pid: PlayerId, k: StructKind | 'strike', x: number, y: number): Obstacle {
  const r = RULES[k].r;
  if (k === 'strike') return offMap(s, x, y) ? 'Off the map' : '';
  if (x < r + 16 || y < r + 16 || x > s.w - r - 16 || y > s.h - r - 16) return 'Off the map';
  if (s.river.length && riverDist(s, x, y) < RULES.river.width / 2 + r + 4) return 'Water';
  if (deep(s, x, y) || (shoresOf(s).length && shoreDist(s, x, y) < r + 6)) return 'Water';
  if (inAnyCircle(s.woods, x, y, r - 6)) return 'Trees are in the way';
  for (const b of s.structs) {
    const d = lengthOf(b.x - x, b.y - y);
    if (d < RULES[b.k].r + r + 16) return 'Something is here';
    if (b.k === 'base' && !ally(s, b.o, pid) && d < RULES.gate.radius + r + 14) return 'Inside a rival gate';
  }
  for (const w of s.walls) if (segDist(x, y, w.x1, w.y1, w.x2, w.y2) < r + 9) return 'A wall is here';
  for (const t of s.troops) {
    if (!ally(s, t.o, pid) && lengthOf(t.x - x, t.y - y) < r + 4) return 'Troops are here';
  }
  return '';
}

/** Why a piece of wall cannot go here, or '' when it can. `also`: walls about to be laid before this one. */
export function wallBlockedAt(s: State, pid: PlayerId, seg: Segment, also: Segment[] = []): Obstacle {
  const mx = (seg.x1 + seg.x2) / 2;
  const my = (seg.y1 + seg.y2) / 2;
  if (
    Math.min(seg.x1, seg.x2, seg.y1, seg.y2) < 6 ||
    Math.max(seg.x1, seg.x2) > s.w - 6 ||
    Math.max(seg.y1, seg.y2) > s.h - 6
  ) {
    return 'Off the map';
  }
  if (
    s.river.length &&
    Math.min(riverDist(s, mx, my), riverDist(s, seg.x1, seg.y1), riverDist(s, seg.x2, seg.y2)) <
      RULES.river.width / 2
  ) {
    return 'Water';
  }
  if (deep(s, mx, my) || deep(s, seg.x1, seg.y1) || deep(s, seg.x2, seg.y2)) return 'Water';
  for (const b of s.structs) {
    const d = segDist(b.x, b.y, seg.x1, seg.y1, seg.x2, seg.y2);
    if (d < RULES[b.k].r + 9) return 'Something is here';
    if (b.k === 'base' && !ally(s, b.o, pid) && d < RULES.gate.radius + 14) return 'Inside a rival gate';
  }
  const mine = shortened(seg, 7);
  for (const l of [s.walls, also]) {
    for (const w of l) {
      if (
        lengthOf((w.x1 + w.x2) / 2 - mx, (w.y1 + w.y2) / 2 - my) < 60 &&
        segmentGap(mine, shortened(w, 7)) < 9
      ) {
        return 'A wall is here';
      }
    }
  }
  return '';
}

/** Is this beyond the edge of the map? */
export const offMap = (s: State, x: number, y: number): boolean => x < 0 || y < 0 || x > s.w || y > s.h;

/** The building at a place, or within `pad` of it. */
export function structAt(s: State, x: number, y: number, pad = 12): Struct | undefined {
  return s.structs.find((b) => lengthOf(b.x - x, b.y - y) < RULES[b.k].r + pad);
}
