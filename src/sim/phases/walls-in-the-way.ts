// What a troop does about a rival wall in front of it: notices it, and looks for an opening beside it.
import { rnd } from '../chance.ts';
import { lengthOf } from '../exact-math.ts';
import { cross, segDist } from '../geometry.ts';
import { deep } from '../ground/deep-water.ts';
import { ally } from '../players.ts';
import { RULES } from '../rules.ts';
import type { State, Troop, Wall, Waypoint } from '../types.ts';
import { wallsNear } from '../wall-grid.ts';

// How a troop looks for an opening. Distances in map units.
/** Walls that begin further away than this are not looked at. */
const WALLS_IN_VIEW = 190;
/** How many places it tries on each side, and how far apart they are. */
const TRIES = 7;
const TRY_SPACING = 14;
/** The first turn is this far before the line of the wall, and the second this far further on, behind it. */
const TURN_BEFORE = 5;
const TURN_BEHIND = 36;
/** How much room there must be on both sides of the way through. */
const ELBOW_ROOM = 9;
/** How far the way on from there must be open, unless the goal is nearer. */
const WAY_ON = 80;

/** Is (x, y) further than `margin` outside the box round a wall? Then it is further than that from the wall, too. */
const isOutsideBox = (wall: Wall, x: number, y: number, margin: number) =>
  (x < wall.x1 - margin && x < wall.x2 - margin) ||
  (x > wall.x1 + margin && x > wall.x2 + margin) ||
  (y < wall.y1 - margin && y < wall.y2 - margin) ||
  (y > wall.y1 + margin && y > wall.y2 + margin);

/** The nearest rival wall that a troop would run into at (x, y), or null. A wall it is walking away from is not in the way. */
export function wallInWay(s: State, troop: Troop, x: number, y: number) {
  let nearest: Wall | null = null;
  let nearestDistance = RULES.wall.thick;
  for (const wall of wallsNear(s, x, y)) {
    if (isOutsideBox(wall, x, y, nearestDistance) || ally(s, wall.o, troop.o)) continue;
    const distance = segDist(x, y, wall.x1, wall.y1, wall.x2, wall.y2);
    if (
      distance < nearestDistance &&
      distance < segDist(troop.x, troop.y, wall.x1, wall.y1, wall.x2, wall.y2)
    ) {
      nearestDistance = distance;
      nearest = wall;
    }
  }
  return nearest;
}

/** Is there none of these walls between the two places? */
const isOpen = (walls: Wall[], x1: number, y1: number, x2: number, y2: number) =>
  !walls.some((wall) => cross(x1, y1, x2, y2, wall));

/** Does the way on from (x, y) to the goal begin without a wall? Beside a round gate, "past the end" is still outside. */
function leadsSomewhere(walls: Wall[], x: number, y: number, goalX: number, goalY: number) {
  const distance = lengthOf(goalX - x, goalY - y) || 1;
  const ahead = Math.min(WAY_ON, distance);
  return isOpen(walls, x, y, x + ((goalX - x) / distance) * ahead, y + ((goalY - y) / distance) * ahead);
}

/**
 * Look a short way along a rival wall for an opening, so breaches and loose ends get used. (goalX, goalY): where the troop wants to go. Returns the
 * two turns that lead through, or null. On which side it looks first is left to chance, anew for every distance.
 */
export function findGap(s: State, troop: Troop, wall: Wall, goalX: number, goalY: number): Waypoint[] | null {
  // Along the wall, and through it, on to the side where the goal is. Both one unit long.
  const length = lengthOf(wall.x2 - wall.x1, wall.y2 - wall.y1) || 1;
  const alongX = (wall.x2 - wall.x1) / length;
  const alongY = (wall.y2 - wall.y1) / length;
  let throughX = -alongY;
  let throughY = alongX;
  if (throughX * (goalX - troop.x) + throughY * (goalY - troop.y) < 0) {
    throughX = -throughX;
    throughY = -throughY;
  }
  const rivalWalls = s.walls.filter(
    (other) => !ally(s, other.o, troop.o) && lengthOf(other.x1 - troop.x, other.y1 - troop.y) < WALLS_IN_VIEW,
  );
  const sideX = alongX * ELBOW_ROOM;
  const sideY = alongY * ELBOW_ROOM;
  for (let i = 1; i <= TRIES; i++) {
    for (const side of rnd(s) < 0.5 ? [1, -1] : [-1, 1]) {
      const beforeX = troop.x + alongX * side * i * TRY_SPACING - throughX * TURN_BEFORE;
      const beforeY = troop.y + alongY * side * i * TRY_SPACING - throughY * TURN_BEFORE;
      const behindX = beforeX + throughX * TURN_BEHIND;
      const behindY = beforeY + throughY * TURN_BEHIND;
      if (!leadsSomewhere(rivalWalls, behindX, behindY, goalX, goalY)) continue;
      if (deep(s, beforeX, beforeY) || deep(s, behindX, behindY)) continue;
      if (
        isOpen(rivalWalls, troop.x, troop.y, beforeX, beforeY) &&
        isOpen(rivalWalls, beforeX, beforeY, behindX, behindY) &&
        isOpen(rivalWalls, beforeX + sideX, beforeY + sideY, behindX + sideX, behindY + sideY) &&
        isOpen(rivalWalls, beforeX - sideX, beforeY - sideY, behindX - sideX, behindY - sideY)
      ) {
        return [
          [beforeX, beforeY],
          [behindX, behindY],
        ];
      }
    }
  }
  return null;
}
