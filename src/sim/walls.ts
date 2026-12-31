// How walls wear at dawn, and how those who can mend get them back.
import { cacheOf } from './cache.ts';
import { emit } from './events.ts';
import { cos, lengthOf, sin, TAU } from './exact-math.ts';
import { segDist } from './geometry.ts';
import { wallBlockedAt } from './placement.ts';
import { ally } from './players.ts';
import { RULES } from './rules.ts';
import { addWall } from './things.ts';
import type { Player, PlayerId, State, Wall } from './types.ts';

/**
 * Does this wall stand round a base of its own side? Such a wall does not wear until the endgame, when nothing stays walled in for long.
 * Walls out in the open last a few days.
 */
export const rings = (s: State, w: Wall): boolean =>
  s.structs.some(
    (b) =>
      b.k === 'base' &&
      b.o >= 0 &&
      ally(s, b.o, w.o) &&
      lengthOf((w.x1 + w.x2) / 2 - b.x, (w.y1 + w.y2) / 2 - b.y) < RULES.gate.radius + 12,
  );

/** Wears all walls at dawn, and takes away those that fall. */
export function crumble(s: State) {
  for (const w of s.walls) {
    if ((w.hp -= s.final !== null ? RULES.final.wear : rings(s, w) ? 0 : RULES.wall.wear) <= 0) {
      keepRubble(s, w);
      emit(s, 'break', { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2, o: w.o });
    }
  }
  s.walls = s.walls.filter((w) => w.hp > 0);
  cacheOf(s).walls = null;
}

/** To be called for every wall that breaks. Whoever mends keeps the plan of every wall they lose, and has it back at dawn. */
export const keepRubble = (s: State, w: Wall) => {
  const p = s.players[w.o];
  if (p?.mends) (p.rubble ||= []).push([w.x1, w.y1, w.x2, w.y2]);
};

/** Makes the walls of a player who mends whole, and builds the broken ones again. A rival standing in the gap prevents it, until the next dawn. */
export function mendWalls(s: State, p: Player) {
  let n = 0;
  for (const w of s.walls) if (w.o === p.id) w.hp = RULES.wall.hp;
  p.rubble = (p.rubble || []).filter(([x1, y1, x2, y2]) => {
    if (s.troops.some((t) => !ally(s, t.o, p.id) && segDist(t.x, t.y, x1, y1, x2, y2) < RULES.mend.clear)) {
      return true;
    }
    if (!wallBlockedAt(s, p.id, { x1, y1, x2, y2 })) {
      addWall(s, p.id, x1, y1, x2, y2);
      n++;
    }
    return false;
  });
  if (n) emit(s, 'mend', { o: p.id, n });
}

/** Mends the ring of walls round somebody's base, and closes its gaps except where a rival stands. */
export function mendGate(s: State, o: PlayerId): void {
  const b = s.structs.find((q) => q.k === 'base' && q.o === o);
  const G = RULES.gate;
  if (!b) return;
  for (let k = 0; k < G.segments; k++) {
    const p = (k * TAU) / G.segments;
    const q = ((k + 1) * TAU) / G.segments;
    const w = {
      x1: b.x + cos(p) * G.radius,
      y1: b.y + sin(p) * G.radius,
      x2: b.x + cos(q) * G.radius,
      y2: b.y + sin(q) * G.radius,
    };
    const old = s.walls.find(
      (v) => v.o === o && lengthOf((v.x1 + v.x2 - w.x1 - w.x2) / 2, (v.y1 + v.y2 - w.y1 - w.y2) / 2) < 6,
    );
    if (old) old.hp = RULES.wall.hp;
    else if (
      !wallBlockedAt(s, o, w) &&
      !s.troops.some((t) => !ally(s, t.o, o) && segDist(t.x, t.y, w.x1, w.y1, w.x2, w.y2) < 16)
    ) {
      addWall(s, o, w.x1, w.y1, w.x2, w.y2);
    }
  }
}
