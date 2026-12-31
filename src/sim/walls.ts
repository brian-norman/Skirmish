// How walls wear at dawn, and how those who can mend get them back.
import { cacheOf } from './cache.ts';
import { emit } from './events.ts';
import { cos, lengthOf, sin, TAU } from './exact-math.ts';
import { segDist } from './geometry.ts';
import { wallBlockedAt } from './placement.ts';
import { ally } from './players.ts';
import { RULES } from './rules.ts';
import { addWall } from './things.ts';
import type { Player, PlayerId, Rubble, Segment, State, Struct, Wall } from './types.ts';

/** How much further from a base than the ring of its gate the middle of a wall may be, and still belong to that ring. In map units. */
const RING_LEEWAY = 12;
/** A wall whose middle is this near to that of a piece of the ring stands in its place. In map units. */
const SAME_PLACE = 6;
/** A rival this near to a gap in the ring keeps it open, in map units. */
const GATE_CLEAR = 16;

/**
 * Does this wall stand round a base of its own side? Such a wall does not wear until the endgame, when nothing stays walled in for long.
 * Walls out in the open last a few days.
 */
export const rings = (s: State, wall: Wall): boolean =>
  s.structs.some(
    (struct) =>
      struct.k === 'base' &&
      struct.o >= 0 &&
      ally(s, struct.o, wall.o) &&
      lengthOf((wall.x1 + wall.x2) / 2 - struct.x, (wall.y1 + wall.y2) / 2 - struct.y) <
        RULES.gate.radius + RING_LEEWAY,
  );

/** How much a wall loses at dawn. */
function wearAtDawn(s: State, wall: Wall) {
  if (s.final !== null) return RULES.final.wear;
  return rings(s, wall) ? 0 : RULES.wall.wear;
}

/** Wears all walls at dawn, and takes away those that fall. */
export function crumble(s: State) {
  for (const wall of s.walls) {
    wall.hp -= wearAtDawn(s, wall);
    if (wall.hp <= 0) {
      keepRubble(s, wall);
      emit(s, 'break', { x: (wall.x1 + wall.x2) / 2, y: (wall.y1 + wall.y2) / 2, o: wall.o });
    }
  }
  s.walls = s.walls.filter((wall) => wall.hp > 0);
  cacheOf(s).walls = null;
}

/** To be called for every wall that breaks. Whoever mends keeps the plan of every wall they lose, and has it back at dawn. */
export const keepRubble = (s: State, wall: Wall) => {
  const owner = s.players[wall.o];
  if (!owner?.mends) return;
  owner.rubble ||= [];
  owner.rubble.push([wall.x1, wall.y1, wall.x2, wall.y2]);
};

/** Does a rival of this player stand within `clear` of a piece of wall? */
const rivalStandsAt = (s: State, pid: PlayerId, line: Segment, clear: number) =>
  s.troops.some(
    (troop) =>
      !ally(s, troop.o, pid) && segDist(troop.x, troop.y, line.x1, line.y1, line.x2, line.y2) < clear,
  );

/** Makes the walls of a player who mends whole, and builds the broken ones again. A rival standing in the gap prevents it, until the next dawn. */
export function mendWalls(s: State, player: Player) {
  for (const wall of s.walls) if (wall.o === player.id) wall.hp = RULES.wall.hp;
  let rebuilt = 0;
  const stillBroken: Rubble[] = [];
  for (const rubble of player.rubble || []) {
    const [x1, y1, x2, y2] = rubble;
    const line = { x1, y1, x2, y2 };
    if (rivalStandsAt(s, player.id, line, RULES.mend.clear)) {
      stillBroken.push(rubble);
    } else if (!wallBlockedAt(s, player.id, line)) {
      addWall(s, player.id, x1, y1, x2, y2);
      rebuilt++;
    } // where something else is now, it is given up
  }
  player.rubble = stillBroken;
  if (rebuilt) emit(s, 'mend', { o: player.id, n: rebuilt });
}

/** Mends the ring of walls round somebody's base, and closes its gaps except where a rival stands. */
export function mendGate(s: State, pid: PlayerId): void {
  const base = s.structs.find((struct) => struct.k === 'base' && struct.o === pid);
  if (!base) return;
  for (let i = 0; i < RULES.gate.segments; i++) {
    const piece = pieceOfRing(base, i);
    const standing = wallInPlaceOf(s, pid, piece);
    if (standing) {
      standing.hp = RULES.wall.hp;
    } else if (!wallBlockedAt(s, pid, piece) && !rivalStandsAt(s, pid, piece, GATE_CLEAR)) {
      addWall(s, pid, piece.x1, piece.y1, piece.x2, piece.y2);
    }
  }
}

/** Where piece number `i` of the ring round a base goes. */
function pieceOfRing(base: Struct, i: number): Segment {
  const { radius, segments } = RULES.gate;
  const from = (i * TAU) / segments;
  const to = ((i + 1) * TAU) / segments;
  return {
    x1: base.x + cos(from) * radius,
    y1: base.y + sin(from) * radius,
    x2: base.x + cos(to) * radius,
    y2: base.y + sin(to) * radius,
  };
}

/** The wall of this player that stands where this piece would go, if there is one. */
const wallInPlaceOf = (s: State, pid: PlayerId, piece: Segment) =>
  s.walls.find(
    (wall) =>
      wall.o === pid &&
      lengthOf((wall.x1 + wall.x2 - piece.x1 - piece.x2) / 2, (wall.y1 + wall.y2 - piece.y1 - piece.y2) / 2) <
        SAME_PLACE,
  );
