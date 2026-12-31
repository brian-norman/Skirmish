// Wagons on their way home, and the walls that stop them.
import { emit } from '../events.ts';
import { lengthOf } from '../exact-math.ts';
import { segDist } from '../geometry.ts';
import { deep } from '../ground/deep-water.ts';
import { inWater } from '../ground/river.ts';
import { quickest, setRoute } from '../ground/ways.ts';
import { ally } from '../players.ts';
import { NOBODY, RULES } from '../rules.ts';
import type { Drop, PlayerId, Point, State, Struct, Troop, Walker, Wall } from '../types.ts';
import { wallGridOf, wallsNear } from '../wall-grid.ts';
import { openCrate, ringOf } from './crates.ts';

/** How many times the usual speed a wagon goes at with somebody who `hauls`. */
const HAULER_SPEED = 2;
/** A wagon wades this many times as fast as a troop, compared to its own speed on dry ground. */
const WADES_BETTER = 1.5;
/** How near a wagon comes to a rival wall, in map units. */
const WALL_CLEARANCE = 14;
/** A turn on the way counts as taken this near, in map units. */
const AT_TURN = 6;

/**
 * Moves a wagon by `dt` seconds. It goes home with whoever has it to themselves (`taker`, or `NOBODY`), and those standing by it walk along: their
 * posts move with it. drop.wp is its way, as a troop's. Emits `haul` when it sets off, and what `openCrate` does when it is home.
 */
export function haul(s: State, drop: Drop, taker: PlayerId, dt: number) {
  drop.bar = 0;
  if (taker !== drop.capBy) changeHands(s, drop, taker);
  if (taker < 0) return;
  if (drop.cap < 1 && !hitchUp(s, drop, taker, dt)) return;
  const home = homeOf(s, drop, taker);
  if (!home) return;

  const [towardsX, towardsY] = drop.wp ? drop.wp[0] : [home.x, home.y];
  const distance = lengthOf(towardsX - drop.x, towardsY - drop.y);
  const length = Math.min(
    distance,
    RULES.wagon.speed *
      (drop.v || 1) *
      dt *
      (inWater(s, drop.x, drop.y) ? RULES.troop.wade * WADES_BETTER : 1),
  );
  const dx = ((towardsX - drop.x) / (distance || 1)) * length;
  const dy = ((towardsY - drop.y) / (distance || 1)) * length;
  const wall = wallStopping(s, drop, taker, drop.x + dx, drop.y + dy);
  if (wall) {
    drop.bar = wall.id; // see `wallBarringWagon`
    return;
  }
  drop.x += dx;
  drop.y += dy;
  if (distance < AT_TURN) passTurn(drop);
  takeEscortAlong(s, drop, taker, dx, dy);
  if (lengthOf(home.x - drop.x, home.y - drop.y) < RULES.gate.radius) {
    drop.gone = true;
    openCrate(s, drop, taker);
  }
}

/** Somebody else has the wagon to themselves now, or nobody. Only a teammate need not hitch up again. */
function changeHands(s: State, drop: Drop, taker: PlayerId) {
  if (taker < 0 || !ally(s, taker, drop.capBy)) drop.cap = 0;
  if (taker < 0) drop.left = s.t;
  drop.capBy = taker;
  drop.to = null;
}

/**
 * Hitches up to a wagon for `dt` seconds. True when it is ready to go. `hauls`, a trick of the campaign (`trait` and `GIFTS` in campaign/cast.ts), walks it home
 * twice as fast.
 */
function hitchUp(s: State, drop: Drop, taker: PlayerId, dt: number) {
  drop.cap += dt / RULES.wagon.hitch;
  if (drop.cap < 1) return false;
  drop.cap = 1;
  if (s.players[taker].hauls) drop.v = HAULER_SPEED;
  else if (drop.v) drop.v = 1;
  emit(s, 'haul', { id: drop.id, x: drop.x, y: drop.y, o: taker, was: drop.had ?? NOBODY });
  drop.had = taker;
  return true;
}

/** The base a wagon goes to. If that is still open, or no longer theirs, it sets out for the one they reach soonest. None when they have no base. */
function homeOf(s: State, drop: Drop, taker: PlayerId): Struct | undefined {
  const chosen = s.structs.find((struct) => struct.id === drop.to && struct.o === taker);
  if (chosen) return chosen;
  const nearest = nearestBase(s, drop, taker);
  if (!nearest) return undefined;
  drop.to = nearest.id;
  drop.wp = null;
  drop.tx = nearest.x;
  drop.ty = nearest.y;
  setRoute(s, drop as Walker); // it has all of that now
  return nearest;
}

/** The base of a player that is reached soonest from a wagon, of two as near the first. */
function nearestBase(s: State, drop: Drop, owner: PlayerId): Struct | undefined {
  let nearest: Struct | undefined;
  let leastCost = 1e18;
  for (const struct of s.structs) {
    if (struct.k !== 'base' || struct.o !== owner) continue;
    const cost = quickest(s, drop.x, drop.y, struct.x, struct.y).cost;
    if (cost < leastCost) {
      leastCost = cost;
      nearest = struct;
    }
  }
  return nearest;
}

/** How far a place is from a wall. */
const distanceTo = (wall: Wall, x: number, y: number) => segDist(x, y, wall.x1, wall.y1, wall.x2, wall.y2);

/** The rival wall that keeps a wagon from going on to (x, y). One it is moving away from does not. */
const wallStopping = (s: State, drop: Drop, taker: PlayerId, x: number, y: number) =>
  wallsNear(s, x, y).find(
    (wall) =>
      !ally(s, wall.o, taker) &&
      distanceTo(wall, x, y) < Math.min(WALL_CLEARANCE, distanceTo(wall, drop.x, drop.y)),
  );

/** Crosses off the turn that a wagon has come to, if it was going to one. */
function passTurn(drop: Drop) {
  if (!drop.wp) return;
  if (drop.wp.length > 1) drop.wp.shift();
  else drop.wp = null;
}

/** Moves the posts of those who stand by a wagon by as much as it has moved, or on to the wagon itself where that would be deep water. */
function takeEscortAlong(s: State, drop: Drop, taker: PlayerId, dx: number, dy: number) {
  for (const troop of s.troops) {
    if (troop.o !== taker || troop.moving) continue;
    if (lengthOf(troop.x - drop.x, troop.y - drop.y) >= ringOf(drop)) continue;
    troop.tx += dx;
    troop.ty += dy;
    if (deep(s, troop.tx, troop.ty)) {
      troop.tx = drop.x;
      troop.ty = drop.y;
    }
  }
}

/** Where a wagon on its way will be in so many seconds. */
export function whither(drop: Drop, secs: number): { x: number; y: number } {
  if (drop.k !== 'wagon' || drop.capBy < 0 || !drop.to || drop.bar) return drop;
  let x = drop.x;
  let y = drop.y;
  let left = secs * RULES.wagon.speed * (drop.v || 1);
  for (const [turnX, turnY] of [...(drop.wp || []), [drop.tx, drop.ty] as Point]) {
    const distance = lengthOf(turnX - x, turnY - y);
    if (distance >= left) {
      return {
        x: x + ((turnX - x) / (distance || 1)) * left,
        y: y + ((turnY - y) / (distance || 1)) * left,
      };
    }
    left -= distance;
    x = turnX;
    y = turnY;
  }
  return { x, y };
}

/** The wall in the way of the wagon this troop is walking home, if there is one. */
export const wallBarringWagon = (s: State, troop: Troop) => {
  if (troop.moving) return null;
  const wagon = s.drops.find(
    (drop) =>
      drop.bar &&
      drop.capBy >= 0 &&
      ally(s, drop.capBy, troop.o) &&
      lengthOf(drop.x - troop.x, drop.y - troop.y) < ringOf(drop),
  );
  const wall = wagon && wallGridOf(s).byId.get(wagon.bar!); // it was only found if it has one
  return wall && !ally(s, wall.o, troop.o) ? wall : null;
};
