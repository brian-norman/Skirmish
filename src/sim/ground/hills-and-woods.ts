// Forests and hills: where they are, how high and how steep a place is, and whom a forest hides.
import { cacheOf, GROUND_SQUARE } from '../cache.ts';
import { lengthOf } from '../exact-math.ts';
import { inAnyCircle } from '../geometry.ts';
import { ally } from '../players.ts';
import { RULES } from '../rules.ts';
import type { Circle, GroundGrid, PlayerId, State, Troop } from '../types.ts';

/** What a troop stands on when it is in a forest, in `Troop.land`. */
export const WOOD = 1;

// What `GroundGrid.cells` says about a square is the sum of these.
const FOREST_IN_SQUARE = 1;
const HILL_IN_SQUARE = 2;

/** How much further than its `attackRadius` one sees into a forest from a building, in map units. */
const SIGHT_BEYOND_ATTACK = 40;

/** How many steps up a hill a place is, 0 on the flat. `hills`: the only ones that can matter, if that is known. */
export const height = (s: State, x: number, y: number, hills = s.hills): number => {
  let steps = 0;
  const rings = RULES.hill.rings;
  for (const hill of hills) {
    const dx = x - hill[0];
    const dy = y - hill[1];
    const distanceSquared = dx * dx + dy * dy;
    // From the innermost ring outwards, and only those that are higher than another hill has already brought it.
    for (let i = rings.length - 1; i >= steps; i--) {
      if (distanceSquared < hill[2] * rings[i] * hill[2] * rings[i]) steps = i + 1;
    }
  }
  return steps;
};

/**
 * Which squares a forest (1) or a hill (2) reaches into, so that troops on plain ground need not ask every circle. Made again when there are other
 * forests or hills: new ones must be a new list, or added to it.
 */
export function groundGridOf(s: State): GroundGrid {
  const cache = cacheOf(s);
  const grid = cache.ground;
  if (
    grid &&
    grid.woods === s.woods &&
    grid.hills === s.hills &&
    grid.nw === s.woods.length &&
    grid.nh === s.hills.length
  ) {
    return grid;
  }
  cache.ground = newGroundGrid(s);
  return cache.ground;
}

/** Looks at every square of the map. */
function newGroundGrid(s: State): GroundGrid {
  const cols = Math.ceil(s.w / GROUND_SQUARE);
  const rows = Math.ceil(s.h / GROUND_SQUARE);
  const cells = new Uint8Array(cols * rows);
  const widestRing = Math.max(...RULES.hill.rings);
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) cells[i * rows + j] = lookAtSquare(s, i, j, widestRing);
  }
  return {
    woods: s.woods,
    hills: s.hills,
    nw: s.woods.length,
    nh: s.hills.length,
    cols,
    rows,
    cells,
    inWoods: [],
    onHills: [],
  };
}

/** What reaches into square (i, j), when the lowest step of a hill reaches as far as `widestRing`, a share of its radius: `FOREST_IN_SQUARE`, `HILL_IN_SQUARE`, the sum of both, or 0. A little too often rather than not. */
function lookAtSquare(s: State, i: number, j: number, widestRing: number) {
  const middleX = (i + 0.5) * GROUND_SQUARE;
  const middleY = (j + 0.5) * GROUND_SQUARE;
  const forest = inAnyCircle(s.woods, middleX, middleY, GROUND_SQUARE);
  const onHill = s.hills.some(
    (hill) => lengthOf(hill[0] - middleX, hill[1] - middleY) < hill[2] * widestRing + GROUND_SQUARE,
  );
  return (forest ? FOREST_IN_SQUARE : 0) + (onHill ? HILL_IN_SQUARE : 0);
}

/** How steeply a step in the direction (ux, uy) climbs: 1 straight up a hill, -1 straight down, 0 along it, on the flat or on the level top. */
export function steepness(s: State, x: number, y: number, ux: number, uy: number, hills = s.hills) {
  const levelTop = 1 - RULES.hill.rings[RULES.hill.rings.length - 1];
  // Where circles overlap, the one that stands highest here. Heights go from 0 at the rim to 1 in the middle.
  let highest: Circle | null = null;
  let highestHeight = 0;
  let highestDistance = 0;
  for (const hill of hills) {
    const dx = hill[0] - x;
    const dy = hill[1] - y;
    const distance = lengthOf(dx, dy);
    const heightHere = 1 - distance / hill[2];
    if (heightHere > highestHeight) {
      highestHeight = heightHere;
      highest = hill;
      highestDistance = distance;
    }
  }
  if (!highest || !(highestHeight < levelTop)) return 0;
  return ((highest[0] - x) * ux + (highest[1] - y) * uy) / highestDistance;
}

/** Can this player not see that troop? Only forests hide anyone, and teammates share what they see. */
export function hidden(s: State, troop: Troop, pid: PlayerId): boolean {
  if (troop.land !== WOOD || ally(s, troop.o, pid)) return false;
  const sight = RULES.wood.spot;
  for (const watcher of s.troops) {
    if (ally(s, watcher.o, pid)) {
      const dx = watcher.x - troop.x;
      const dy = watcher.y - troop.y;
      if (dx * dx + dy * dy < sight * sight) return false;
    }
  }
  return !s.structs.some(
    (struct) =>
      ally(s, struct.o, pid) &&
      lengthOf(struct.x - troop.x, struct.y - troop.y) < RULES[struct.k].attackRadius + SIGHT_BEYOND_ATTACK,
  );
}
