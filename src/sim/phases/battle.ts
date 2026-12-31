// A round of dice between rivals in contact, with what earns an extra die, and blows at walls.
import { cacheOf } from '../cache.ts';
import { rollDie } from '../chance.ts';
import { emit } from '../events.ts';
import { cos, lengthOf, sin } from '../exact-math.ts';
import { segDist } from '../geometry.ts';
import { inWater } from '../ground/river.ts';
import { ally } from '../players.ts';
import { RULES } from '../rules.ts';
import { nearestRival } from '../troop-grid.ts';
import type { State, Troop, Wall, WallId } from '../types.ts';
import { wallGridOf, wallsNear } from '../wall-grid.ts';
import { keepRubble } from '../walls.ts';
import { sieging } from './siege.ts';
import { wallBarringWagon } from './wagons.ts';

/** Steps between two rounds of dice, `RULES.battleTick` at thirty steps a second. */
const STEPS_BETWEEN_ROUNDS = 15;

/** How near a rival wall an idle troop can hit it, in map units. */
const WALL_WITHIN_REACH = 17;

/** The share of a run-up that a charge needs from a player who drills. */
const DRILLED_RUN = 0.6;

/** One of the two in a duel, and what it has going for it. */
interface Fighter {
  troop: Troop;
  /** It has run far enough. */
  isCharging: boolean;
  /** It strikes the other from the side or from behind. */
  isFlanking: boolean;
  /** How many reasons it has for an extra die. */
  reasons: number;
  /** How many extra dice it rolls for them. */
  extraDice: number;
  /** The highest of its dice. */
  best: number;
}

/**
 * Has this troop run far enough for its next blow to be a charge? `drill`, a trick from the campaign (`trait` and `GIFTS` in campaign/cast.ts), shortens
 * the run-up. Both `!` are for the oldest saves, where these can be missing: comparing with undefined is false, as it should be.
 */
export const charging = (s: State, troop: Troop): boolean =>
  troop.run! >=
  RULES.charge.run *
    (s.players[troop.o].drill ? DRILLED_RUN : 1) *
    (s.players[troop.o].rush! > s.t ? RULES.supply.rushRun : 1);

/** Is a castle of this troop's side near enough to earn it an extra die? */
const isNearCastle = (s: State, troop: Troop) =>
  s.structs.some(
    (struct) =>
      struct.k === 'castle' &&
      ally(s, struct.o, troop.o) &&
      lengthOf(struct.x - troop.x, struct.y - troop.y) < RULES.castle.aura,
  );

/** Is this troop near the only base of a player who is making a last stand? That earns an extra die. */
const isMakingLastStand = (s: State, troop: Troop) =>
  !!s.players[troop.o].stand &&
  s.structs.some(
    (struct) =>
      struct.k === 'base' &&
      struct.o === troop.o &&
      lengthOf(struct.x - troop.x, struct.y - troop.y) < RULES.stand.aura,
  );

/**
 * One round of dice. Rivals in contact fight in pairs, and the others hit the wall that stops them, or one next to them. The dead and the broken
 * walls are gone afterwards.
 */
export function battle(s: State) {
  const pairsSeen = new Set<number>();
  const wallById = wallGridOf(s).byId;
  let someoneDied = false;
  let someWallBroke = false;
  for (const troop of s.troops) {
    if (troop.dead) continue;
    const rival = nearestRival(s, troop, RULES.troop.contact);
    if (rival) {
      const pair = Math.min(troop.id, rival.id) * 1e7 + Math.max(troop.id, rival.id);
      if (pairsSeen.has(pair)) continue;
      pairsSeen.add(pair);
      if (duel(s, troop, rival)) someoneDied = true;
    } else {
      const wall = wallToStrike(s, troop, wallById);
      if (wall && strikeWall(s, troop, wall)) someWallBroke = true;
    }
  }
  if (someoneDied) s.troops = s.troops.filter((troop) => !troop.dead);
  if (someWallBroke) {
    s.walls = s.walls.filter((wall) => wall.hp > 0);
    cacheOf(s).walls = null;
  }
}

// ---- dice --------------------------------------------------------------------

/**
 * Risk dice between two rivals: high roll wins. Counts the reasons each has for an extra die, rolls, and marks whoever falls as dead. Spends the
 * run-up of both. Emits `duel`, and `die` if somebody falls, which is what it returns.
 */
function duel(s: State, troop: Troop, rival: Troop): boolean {
  const distance = lengthOf(rival.x - troop.x, rival.y - troop.y) || 1;
  const ux = (rival.x - troop.x) / distance;
  const uy = (rival.y - troop.y) / distance;
  const one = fighter(s, troop, rival, isFlanked(rival, ux, uy, -1));
  const other = fighter(s, rival, troop, isFlanked(troop, ux, uy, 1));
  one.best = bestRoll(s, one.extraDice);
  other.best = bestRoll(s, other.extraDice);
  spendRun(troop);
  spendRun(rival);

  const isTrump = decidedByReasons(one, other);
  const dead = whoFalls(one, other);
  emit(s, 'duel', {
    x: (troop.x + rival.x) / 2,
    y: (troop.y + rival.y) / 2,
    a: [troop.o, one.best, one.extraDice, troop.id],
    b: [rival.o, other.best, other.extraDice, rival.id],
    ux,
    uy,
    w: winnerCode(dead, troop),
    trump: isTrump,
  });
  if (!dead) return false;
  const winner = dead === troop ? rival : troop;
  dead.dead = true;
  s.players[winner.o].kills++;
  s.players[dead.o].lost++;
  emit(s, 'die', { x: dead.x, y: dead.y, o: dead.o });
  return true;
}

/** A troop about to roll against `rival`, before it has. */
function fighter(s: State, troop: Troop, rival: Troop, isFlanking: boolean): Fighter {
  const isCharging = charging(s, troop);
  const reasons = reasonsForExtraDie(s, troop, rival, isCharging, isFlanking);
  return {
    troop,
    isCharging,
    isFlanking,
    reasons,
    extraDice: Math.min(RULES.mostDice - 1, reasons),
    best: 0,
  };
}

/**
 * Is this troop facing elsewhere when it is struck? (ux, uy), one unit long, is the way between the two: towards whoever strikes with `sign` 1, away
 * from them with -1.
 */
const isFlanked = (troop: Troop, ux: number, uy: number, sign: 1 | -1) =>
  (cos(troop.a) * ux + sin(troop.a) * uy) * sign < RULES.flank.side;

/** How many reasons a troop has for an extra die: a charge, a flank, higher ground, a castle and a last stand each are one. In the water nothing is. */
function reasonsForExtraDie(
  s: State,
  troop: Troop,
  rival: Troop,
  isCharging: boolean,
  isFlanking: boolean,
): number {
  if (inWater(s, troop.x, troop.y)) return 0;
  const isHigher = (troop.high || 0) > (rival.high || 0);
  return +isCharging + +isFlanking + +isHigher + +isNearCastle(s, troop) + +isMakingLastStand(s, troop);
}

/** Rolls one die and the extra ones. The best one counts. */
function bestRoll(s: State, extraDice: number): number {
  let best = rollDie(s);
  for (let i = 0; i < extraDice; i++) best = Math.max(best, rollDie(s));
  return best;
}

/** Takes one charge off how far a troop has run. In the oldest saves `run` can be missing. That gives NaN, which `move` counts as 0. */
const spendRun = (troop: Troop) => {
  troop.run = Math.max(0, troop.run! - RULES.charge.run);
};

/** Is this a tie that goes to whoever has more reasons for an extra die? Only if they have two or more. */
const decidedByReasons = (one: Fighter, other: Fighter) =>
  one.best === other.best && one.reasons !== other.reasons && Math.max(one.reasons, other.reasons) > 1;

/** Who falls in a duel once both have rolled, or null when nobody does. The first rule that tells them apart decides. */
function whoFalls(one: Fighter, other: Fighter): Troop | null {
  // The higher roll wins.
  if (one.best > other.best) return other.troop;
  if (other.best > one.best) return one.troop;
  // A tie: whoever has two or more reasons for an extra die wins, if the other has fewer.
  if (decidedByReasons(one, other)) return one.reasons > other.reasons ? other.troop : one.troop;
  // Failing that, whoever strikes from the side or from behind, if the other does not. This counts in the water, too.
  if (one.isFlanking !== other.isFlanking) return one.isFlanking ? other.troop : one.troop;
  // Failing that, whoever holds their ground, unless there is a charge. If both or neither do, nothing happens.
  if (one.isCharging || other.isCharging) return null;
  if (one.troop.moving === other.troop.moving) return null;
  return one.troop.moving ? one.troop : other.troop;
}

/** Who won, as the event `duel` tells it: 0 for `first`, 1 for the other, -1 when nobody fell. */
function winnerCode(dead: Troop | null, first: Troop) {
  if (!dead) return -1;
  return dead === first ? 1 : 0;
}

// ---- walls -------------------------------------------------------------------

/** The wall that a troop with no rival in contact hits: the one that stops it or, when it is idle, a rival one next to it or in a wagon's way. */
function wallToStrike(s: State, troop: Troop, wallById: Map<WallId, Wall>): Wall | null {
  const wallAhead = troop.wall ? wallById.get(troop.wall) : undefined;
  if (wallAhead) return wallAhead;
  if (troop.moving) return null;
  return (
    wallsNear(s, troop.x, troop.y).find(
      (wall) =>
        !ally(s, wall.o, troop.o) &&
        segDist(troop.x, troop.y, wall.x1, wall.y1, wall.x2, wall.y2) < WALL_WITHIN_REACH,
    ) || wallBarringWagon(s, troop)
  );
}

/**
 * One blow at a wall, unless it broke in this same round or the troop is idle and takes it slowly (`RULES.troop.slack`). Emits `hit`, and `break` when
 * that was the last it could take, which is what it returns. The caller takes the wall away.
 */
function strikeWall(s: State, troop: Troop, wall: Wall): boolean {
  if (wall.hp <= 0) return false;
  const round = Math.floor(s.n / STEPS_BETWEEN_ROUNDS);
  if (!troop.moving && (round + troop.id) % RULES.troop.slack !== 0) return false;
  wall.hp -= sieging(s, troop.o) ? RULES.final.raze : 1;
  emit(s, 'hit', { x: troop.x, y: troop.y, o: wall.o, id: wall.id, by: troop.id });
  if (wall.hp > 0) return false;
  keepRubble(s, wall);
  emit(s, 'break', { x: (wall.x1 + wall.x2) / 2, y: (wall.y1 + wall.y2) / 2, o: wall.o });
  return true;
}
