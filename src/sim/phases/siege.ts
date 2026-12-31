// The siege crate of the endgame: when it comes, where it is fair to land it, and who has its power.
import { rnd } from '../chance.ts';
import { emit } from '../events.ts';
import { lengthOf } from '../exact-math.ts';
import { inAnyCircle, segDist } from '../geometry.ts';
import { deep, shoreDist, shoresOf } from '../ground/deep-water.ts';
import { riverDist } from '../ground/river.ts';
import { quickest } from '../ground/ways.ts';
import { teamOf } from '../players.ts';
import { NOBODY, RULES } from '../rules.ts';
import type { PlayerId, Point, State, Struct } from '../types.ts';

/** Do walls break fast for this player just now? In the oldest saves `siege` can be missing: comparing with undefined is false, as it should be. */
export const sieging = (s: State, o: PlayerId): boolean => o >= 0 && s.players[o].siege! > s.t;

/** Announces the next siege crate of the endgame when it is due, and sets when the one after it comes. */
export function scheduleSiegeCrate(s: State) {
  const F = RULES.final;
  const D = RULES.daySeconds;
  if (s.final === null || s.scripted || s.t < s.siegeAt - F.fall) return;
  if (!s.drops.some((d) => d.k === 'siege')) {
    // the last one may still be lying there
    const spot = fairSpot(s);
    if (!spot) {
      s.siegeAt += 2;
      return;
    }
    s.drops.push({
      id: s.next++,
      k: 'siege',
      x: spot[0],
      y: spot[1],
      at: s.siegeAt,
      capBy: NOBODY,
      cap: 0,
    });
    emit(s, 'drop', { x: spot[0], y: spot[1], kind: 'siege' });
  }
  s.siegeAt = Math.ceil((s.siegeAt + D / 2) / D) * D; // the first dawn that is at least half a day later
}

/**
 * Open ground that every side reaches in about the same time, as near the middle as can be.
 * A river between them may be the only fair place, and it is shallow. Walls are only in the way if there is a choice.
 */
function fairSpot(s: State): Point | null {
  const F = RULES.final;
  const homes = [...new Set(s.players.filter((p) => p.alive).map((p) => p.team))].map((t) =>
    s.structs.filter((b) => b.k === 'base' && b.o >= 0 && teamOf(s, b.o) === t),
  );
  const edge = F.r + 20;
  const lead = (f: (b: Struct) => number) => Math.min(...homes[0].map(f)) - Math.min(...homes[1].map(f)); // how much further the first side has to go
  const wet = (x: number, y: number) =>
    s.river.length && riverDist(s, x, y) < RULES.river.width / 2 + 30 ? 60 : 0;
  const lake = deep(s, s.w / 2, s.h / 2);
  const middle = (x: number, y: number) => (lake ? 0 : 0.1 * lengthOf(x - s.w / 2, y - s.h / 2));
  const tries = lake ? 640 : shoresOf(s).length ? 480 : 160; // with water about, little ground is fair, so look harder
  const apart = (f: (b: Struct) => number) => {
    const d = homes.map((h) => Math.min(...h.map(f)));
    return Math.max(...d) - Math.min(...d);
  }; // with more than two sides: how much further the last has to go than the first
  for (const strict of [true, false]) {
    const all: [bias: number, x: number, y: number, walked?: number][] = [];
    for (let i = 0; i < tries; i++) {
      const x = Math.round(edge + rnd(s) * (s.w - 2 * edge));
      const y = Math.round(edge + rnd(s) * (s.h - 2 * edge));
      if (
        inAnyCircle(s.woods, x, y, 30) ||
        deep(s, x, y) ||
        (shoresOf(s).length && shoreDist(s, x, y) < (lake ? 45 : 70))
      ) {
        continue;
      }
      if (
        s.structs.some((b) => lengthOf(b.x - x, b.y - y) < (b.k === 'base' ? RULES.gate.radius + F.r : 80)) ||
        s.drops.some((d) => lengthOf(d.x - x, d.y - y) < F.r + 80)
      ) {
        continue;
      }
      if (strict && s.walls.some((w) => segDist(x, y, w.x1, w.y1, w.x2, w.y2) < 45)) continue;
      all.push([(homes.length > 2 ? apart : lead)((b) => lengthOf(b.x - x, b.y - y)), x, y]);
    }
    all.sort((a, b) => a[0] - b[0]);
    if (homes.length > 2) {
      // the fairest by eye, then by walking
      let best: Point | null = null;
      let score = 1e8;
      for (const [, x, y] of all.slice(0, 20)) {
        const q = apart((b) => quickest(s, b.x, b.y, x, y).cost) + wet(x, y) + middle(x, y);
        if (q < score) {
          score = q;
          best = [x, y];
        }
      }
      if (best) return best;
      continue;
    }
    // By eye they now run from one side to the other. Walking them, round lakes and over bridges, shifts where the middle is, so halve the list until it is found.
    const walk = (i: number) => (all[i][3] ??= lead((b) => quickest(s, b.x, b.y, all[i][1], all[i][2]).cost));
    let lo = 0;
    let hi = all.length;
    while (hi - lo > 16) {
      const m = (lo + hi) >> 1;
      if (walk(m) < 0) lo = m - 2;
      else hi = m + 2;
    }
    let best: Point | null = null;
    let score = 1e8;
    for (let i = Math.max(0, lo - 4); i < Math.min(all.length, hi + 4); i++) {
      const [, x, y] = all[i];
      const q = Math.abs(walk(i)) + wet(x, y) + middle(x, y);
      if (q < score) {
        score = q;
        best = [x, y];
      }
    }
    if (best) return best;
  }
  return null;
}
