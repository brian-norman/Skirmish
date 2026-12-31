// What idle troops do by themselves: help their neighbours, and pull down rival walls.
import { lengthOf } from '../exact-math.ts';
import { segDist } from '../geometry.ts';
import { dryWay } from '../ground/deep-water.ts';
import { inWater } from '../ground/river.ts';
import { ally, teamOf } from '../players.ts';
import { RULES } from '../rules.ts';
import { nearestRival } from '../troop-grid.ts';
import type { Player, PlayerId, State, Troop, Wall, WallId } from '../types.ts';
import { wallGridOf } from '../wall-grid.ts';
import { ringOf } from './crates.ts';
import { wallBarringWagon } from './wagons.ts';

// Distances, in map units.
/** Rivals this much further from a building than those who take it are trouble already. */
const EARLY_WARNING = 40;
/** How near a wall somebody idle must be to be pulling it down. */
const AT_WALL = 17;
/** A rival in the water who is further than this from their post is on the way somewhere. */
const OFF_POST = 14;
/** A wall this much further away than `RULES.troop.raze` may still have its other end within reach: a little more than a wall is long. */
const WALL_SPAN = 45;

/** Round places by twos: their middles and radii, three numbers for each. Plain numbers are quicker to go through. */
type FlatCircles = number[];

// Plain numbers again, both made bigger when needed.
/** One end of every rival wall of the player at hand: x and y. */
let wallEnds = new Float64Array(1024);
/** Where the idle are, and where they belong: x and y of both, four numbers for each. */
let idlePlaces = new Float64Array(1024);

/**
 * Idle troops look after their own, and their teammates': whoever stands closest goes to meet rivals who are at a building,
 * a wall or a fight nearby, and walks back to their post when it is over. With no trouble about, they
 * pull down rival walls within reach. Rivals wading across are met on the bank, where an extra die still counts:
 * nobody goes in after them unless they have stopped there. Orders always come first.
 * Sets `aid` and `raze` of every troop that is idle, and takes away the `aid` of the others.
 */
export function rally(s: State) {
  const busyPlaces = findBusyPlaces(s);
  const idle = s.players.map((): Troop[] => []);
  for (let i = 0; i < s.troops.length; i++) {
    const troop = s.troops[i];
    troop.aid = null;
    if (!troop.moving) idle[troop.o].push(troop);
  }
  const troublemakers = findTroublemakers(s);
  for (const player of s.players) {
    sendIdle(s, player, idle[player.id], busyPlaces[player.id], troublemakers[player.id]);
  }
}

/** For each player, the rings in which they are busy taking a building or opening a crate, or null when there are none. */
function findBusyPlaces(s: State) {
  const busyPlaces = s.players.map((): FlatCircles | null => null);
  const add = (owner: PlayerId, x: number, y: number, radius: number) => {
    if (owner >= 0) (busyPlaces[owner] ||= []).push(x, y, radius);
  };
  for (const struct of s.structs) add(struct.capBy, struct.x, struct.y, RULES[struct.k].attackRadius);
  for (const drop of s.drops) add(drop.capBy, drop.x, drop.y, ringOf(drop));
  return busyPlaces;
}

// ---- trouble -------------------------------------------------------------------

/** For each player, everyone who gives them or their teammates trouble, in the order of s.troops. */
function findTroublemakers(s: State) {
  const troublemakers = s.players.map((): Troop[] => []);
  const wallById = wallGridOf(s).byId;
  const guarded = listGuarded(s);
  for (let i = 0; i < s.troops.length; i++) {
    const troop = s.troops[i];
    const upset = teamsUpsetBy(s, troop, wallById, guarded);
    if (!upset) continue;
    for (const player of s.players) if (upset & (1 << player.team)) troublemakers[player.id].push(troop);
  }
  return troublemakers;
}

/** Every building that is somebody's, as four plain numbers: x, y, the square of how near a rival is trouble, and the owner's team. */
function listGuarded(s: State): number[] {
  const guarded: number[] = [];
  for (const struct of s.structs) {
    if (struct.o < 0) continue;
    const radius = RULES[struct.k].attackRadius + EARLY_WARNING;
    guarded.push(struct.x, struct.y, radius * radius, teamOf(s, struct.o));
  }
  return guarded;
}

/** The teams this troop gives trouble, one bit each: it is at a wall or a building of theirs, or near a troop. `guarded` is from `listGuarded`. */
function teamsUpsetBy(s: State, troop: Troop, wallById: Map<WallId, Wall>, guarded: number[]): number {
  const { x, y } = troop;
  const team = s.players[troop.o].team;
  let upset = 0;
  const wall = wallUnderAttackBy(s, troop, wallById);
  if (wall) upset |= 1 << teamOf(s, wall.o);
  for (let i = 0; i < guarded.length; i += 4) {
    const dx = guarded[i] - x;
    const dy = guarded[i + 1] - y;
    if (dx * dx + dy * dy < guarded[i + 2] && guarded[i + 3] !== team) upset |= 1 << guarded[i + 3];
  }
  const rival = nearestRival(s, troop, RULES.troop.contact * 1.5);
  if (rival) upset |= 1 << s.players[rival.o].team;
  return upset;
}

/** The wall that this troop is breaking: the one that stops it, the one it pulls down once it is there, or the one in its wagon's way. */
function wallUnderAttackBy(s: State, troop: Troop, wallById: Map<WallId, Wall>): Wall | null {
  const barring = wallBarringWagon(s, troop);
  const wall =
    (troop.wall && wallById.get(troop.wall)) ||
    (!troop.moving && troop.raze && wallById.get(troop.raze)) ||
    barring;
  if (!wall) return null;
  const isAtIt =
    troop.wall || wall === barring || segDist(troop.x, troop.y, wall.x1, wall.y1, wall.x2, wall.y2) < AT_WALL;
  return isAtIt ? wall : null;
}

// ---- who does what -----------------------------------------------------------------

/**
 * Gives the idle troops of one player something to do. Those in one of `busyPlaces` stay there. Of the others the nearest go to `troublemakers`, and
 * whoever is left pulls down rival walls near their post.
 */
function sendIdle(
  s: State,
  player: Player,
  idle: Troop[],
  busyPlaces: FlatCircles | null,
  troublemakers: Troop[],
) {
  const rivalWalls = s.walls.filter((wall) => !ally(s, wall.o, player.id));
  if (!troublemakers.length && !rivalWalls.length) {
    for (const troop of idle) troop.raze = 0;
    return;
  }
  const free = busyPlaces ? idle.filter((troop) => !staysAt(troop, busyPlaces)) : idle;
  if (troublemakers.length && free.length) sendHelp(s, free, troublemakers);
  if (rivalWalls.length) listWallEnds(rivalWalls);
  const wallById = wallGridOf(s).byId;
  for (const troop of free) {
    if (troop.aid) troop.raze = 0;
    else if (!(troop.raze && wallById.has(troop.raze))) {
      troop.raze = rivalWalls.length ? wallToRaze(s, troop, rivalWalls) : 0;
    }
  }
}

/** Is this troop in one of these places? Then it stays, and leaves the walls alone. */
function staysAt(troop: Troop, busyPlaces: FlatCircles) {
  for (let i = 0; i < busyPlaces.length; i += 3) {
    if (lengthOf(busyPlaces[i] - troop.x, busyPlaces[i + 1] - troop.y) < busyPlaces[i + 2]) {
      troop.raze = 0;
      return true;
    }
  }
  return false;
}

/**
 * Sends the free troops nearest to each of `troublemakers`, `RULES.troop.helpers` at most, by setting their `aid`. In the order of `troublemakers`:
 * of two as near the first goes.
 */
function sendHelp(s: State, free: Troop[], troublemakers: Troop[]) {
  let left = free.length;
  listIdlePlaces(free);
  for (const rival of troublemakers) {
    if (!left) return;
    const { x, y } = rival;
    const isCrossing = inWater(s, x, y) && (rival.moving || lengthOf(rival.tx - x, rival.ty - y) > OFF_POST);
    for (let i = 0; i < RULES.troop.helpers; i++) {
      const helper = nearestHelper(s, free.length, x, y);
      if (helper < 0) break;
      free[helper].aid = [x, y, +isCrossing];
      idlePlaces[helper * 4] = 1e12; // out of anyone's reach
      left--;
    }
  }
}

/** Fills `idlePlaces`. */
function listIdlePlaces(idle: Troop[]) {
  if (idlePlaces.length < idle.length * 4) idlePlaces = new Float64Array(idle.length * 8);
  for (let i = 0; i < idle.length; i++) {
    const troop = idle[i];
    idlePlaces[i * 4] = troop.x;
    idlePlaces[i * 4 + 1] = troop.y;
    idlePlaces[i * 4 + 2] = troop.tx;
    idlePlaces[i * 4 + 3] = troop.ty;
  }
}

/**
 * Which of the first `count` of `idlePlaces` is nearest to a rival at (x, y), as long as that is near its post and it can walk there straight, or -1.
 * Of two as near the first.
 */
function nearestHelper(s: State, count: number, x: number, y: number): number {
  const places = idlePlaces;
  const help = RULES.troop.help * RULES.troop.help;
  let nearest = -1;
  let nearestSquared = 1e18;
  for (let i = 0; i < count * 4; i += 4) {
    const dx = places[i] - x;
    const dy = places[i + 1] - y;
    const squared = dx * dx + dy * dy;
    if (!(squared < nearestSquared)) continue;
    const postX = places[i + 2] - x;
    const postY = places[i + 3] - y;
    if (postX * postX + postY * postY < help && dryWay(s, places[i], places[i + 1], x, y)) {
      nearestSquared = squared;
      nearest = i >> 2;
    }
  }
  return nearest;
}

/** Fills `wallEnds`. */
function listWallEnds(walls: Wall[]) {
  if (wallEnds.length < walls.length * 2) wallEnds = new Float64Array(walls.length * 4);
  for (let i = 0; i < walls.length; i++) {
    wallEnds[i * 2] = walls[i].x1;
    wallEnds[i * 2 + 1] = walls[i].y1;
  }
}

/** The wall nearest to where somebody stands, as long as it is near their post. 0 when there is none. `listWallEnds` has been called for `walls`. */
function wallToRaze(s: State, troop: Troop, walls: Wall[]): WallId {
  const raze = RULES.troop.raze;
  const ends = wallEnds;
  const postX = troop.tx;
  const postY = troop.ty;
  const far = raze + WALL_SPAN;
  let nearest: WallId = 0;
  let nearestDistance = raze;
  for (let i = 0; i < walls.length; i++) {
    const dx = ends[i * 2] - postX;
    const dy = ends[i * 2 + 1] - postY;
    if (dx >= far || dx <= -far || dy >= far || dy <= -far) continue;
    const wall = walls[i];
    if (segDist(postX, postY, wall.x1, wall.y1, wall.x2, wall.y2) >= raze) continue;
    const distance = segDist(troop.x, troop.y, wall.x1, wall.y1, wall.x2, wall.y2);
    if (
      distance < nearestDistance &&
      dryWay(s, troop.x, troop.y, (wall.x1 + wall.x2) / 2, (wall.y1 + wall.y2) / 2)
    ) {
      nearestDistance = distance;
      nearest = wall.id;
    }
  }
  return nearest;
}
