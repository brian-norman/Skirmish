// What may go where: why a building or a wall is refused at a place, and what stands there already.
import { lengthOf } from './exact-math.ts';
import { inAnyCircle, segDist, segmentGap, shortened } from './geometry.ts';
import { deep, shoreDist, shoresOf } from './ground/deep-water.ts';
import { riverDist } from './ground/river.ts';
import { ally } from './players.ts';
import { RULES } from './rules.ts';
import type { Obstacle, PlayerId, Segment, State, Struct, StructKind } from './types.ts';

// The least room there has to be, in map units. A building is measured from its rim.
/** Between two buildings, and between a building and the edge of the map. */
const ROOM_BETWEEN_BUILDINGS = 16;
/** Between a building and the bank of the river. */
const ROOM_TO_RIVER = 4;
/** Between a building and a shore. */
const ROOM_TO_SHORE = 6;
/** How far a building may reach into a forest. */
const REACH_INTO_WOODS = 6;
/** Between a building or a wall and the ring of a rival's gate. */
const ROOM_TO_RIVAL_GATE = 14;
/** Between a building and a wall. */
const ROOM_TO_WALL = 9;
/** Between a building and a rival troop. */
const ROOM_TO_TROOPS = 4;
/** Between a wall and the edge of the map. */
const WALL_TO_EDGE = 6;

/** Two walls may meet at their ends, so this much of each end is left out when looking whether they are too close. */
const WALL_ENDS = 7;
/** How far apart two walls have to be, but for their ends. */
const ROOM_BETWEEN_WALLS = 9;
/** Walls whose middles are further apart than this are never too close. */
const WALLS_FAR_APART = 60;

/** Why a building cannot go here, or '' when it can. */
export function blockedAt(
  s: State,
  pid: PlayerId,
  kind: StructKind | 'strike',
  x: number,
  y: number,
): Obstacle {
  if (kind === 'strike') return offMap(s, x, y) ? 'Off the map' : '';
  const radius = RULES[kind].r;
  if (
    x < radius + ROOM_BETWEEN_BUILDINGS ||
    y < radius + ROOM_BETWEEN_BUILDINGS ||
    x > s.w - radius - ROOM_BETWEEN_BUILDINGS ||
    y > s.h - radius - ROOM_BETWEEN_BUILDINGS
  ) {
    return 'Off the map';
  }
  if (tooWetToBuild(s, radius, x, y)) return 'Water';
  if (inAnyCircle(s.woods, x, y, radius - REACH_INTO_WOODS)) return 'Trees are in the way';
  return blockedByThings(s, pid, radius, x, y);
}

/** Does the water, shallow or deep, leave no room here for a building of this radius? */
function tooWetToBuild(s: State, radius: number, x: number, y: number) {
  if (s.river.length && riverDist(s, x, y) < RULES.river.width / 2 + radius + ROOM_TO_RIVER) return true;
  if (deep(s, x, y)) return true;
  return shoresOf(s).length > 0 && shoreDist(s, x, y) < radius + ROOM_TO_SHORE;
}

/** Which building, wall or rival troop leaves no room here for a building of this radius, or '' when none does. */
function blockedByThings(s: State, pid: PlayerId, radius: number, x: number, y: number): Obstacle {
  for (const struct of s.structs) {
    const distance = lengthOf(struct.x - x, struct.y - y);
    if (distance < RULES[struct.k].r + radius + ROOM_BETWEEN_BUILDINGS) return 'Something is here';
    if (isRivalBase(s, pid, struct) && distance < RULES.gate.radius + radius + ROOM_TO_RIVAL_GATE) {
      return 'Inside a rival gate';
    }
  }
  for (const wall of s.walls) {
    if (segDist(x, y, wall.x1, wall.y1, wall.x2, wall.y2) < radius + ROOM_TO_WALL) return 'A wall is here';
  }
  for (const troop of s.troops) {
    if (!ally(s, troop.o, pid) && lengthOf(troop.x - x, troop.y - y) < radius + ROOM_TO_TROOPS) {
      return 'Troops are here';
    }
  }
  return '';
}

/** Is this the base of a rival, or of nobody? Only bases have a gate. */
const isRivalBase = (s: State, pid: PlayerId, struct: Struct) =>
  struct.k === 'base' && !ally(s, struct.o, pid);

/** Why a piece of wall cannot go here, or '' when it can. `also`: walls about to be laid before this one. */
export function wallBlockedAt(s: State, pid: PlayerId, line: Segment, also: Segment[] = []): Obstacle {
  if (
    Math.min(line.x1, line.x2, line.y1, line.y2) < WALL_TO_EDGE ||
    Math.max(line.x1, line.x2) > s.w - WALL_TO_EDGE ||
    Math.max(line.y1, line.y2) > s.h - WALL_TO_EDGE
  ) {
    return 'Off the map';
  }
  if (tooWetForWall(s, line)) return 'Water';
  for (const struct of s.structs) {
    const distance = segDist(struct.x, struct.y, line.x1, line.y1, line.x2, line.y2);
    if (distance < RULES[struct.k].r + ROOM_TO_WALL) return 'Something is here';
    if (isRivalBase(s, pid, struct) && distance < RULES.gate.radius + ROOM_TO_RIVAL_GATE) {
      return 'Inside a rival gate';
    }
  }
  return tooCloseToWalls(line, s.walls) || tooCloseToWalls(line, also) ? 'A wall is here' : '';
}

/** Is either end of a piece of wall, or its middle, in the river or in deep water? */
function tooWetForWall(s: State, line: Segment) {
  const middleX = (line.x1 + line.x2) / 2;
  const middleY = (line.y1 + line.y2) / 2;
  if (
    s.river.length &&
    Math.min(riverDist(s, middleX, middleY), riverDist(s, line.x1, line.y1), riverDist(s, line.x2, line.y2)) <
      RULES.river.width / 2
  ) {
    return true;
  }
  return deep(s, middleX, middleY) || deep(s, line.x1, line.y1) || deep(s, line.x2, line.y2);
}

/** Does a piece of wall touch or cross one of these, other than end to end? */
function tooCloseToWalls(line: Segment, walls: Segment[]) {
  const middleX = (line.x1 + line.x2) / 2;
  const middleY = (line.y1 + line.y2) / 2;
  const withoutEnds = shortened(line, WALL_ENDS);
  for (const wall of walls) {
    if (
      lengthOf((wall.x1 + wall.x2) / 2 - middleX, (wall.y1 + wall.y2) / 2 - middleY) < WALLS_FAR_APART &&
      segmentGap(withoutEnds, shortened(wall, WALL_ENDS)) < ROOM_BETWEEN_WALLS
    ) {
      return true;
    }
  }
  return false;
}

/** Is this beyond the edge of the map? */
export const offMap = (s: State, x: number, y: number): boolean => x < 0 || y < 0 || x > s.w || y > s.h;

/** The building at a place, or within `pad` of it. */
export function structAt(s: State, x: number, y: number, pad = 12): Struct | undefined {
  return s.structs.find((struct) => lengthOf(struct.x - x, struct.y - y) < RULES[struct.k].r + pad);
}
