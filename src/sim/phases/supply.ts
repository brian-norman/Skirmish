// Crates and wagons: when and where they come down, and who opens them.
import { rnd } from '../chance.ts';
import { emit } from '../events.ts';
import { lengthOf } from '../exact-math.ts';
import { inAnyCircle, segDist } from '../geometry.ts';
import { deep, shoreDist, shoresOf } from '../ground/deep-water.ts';
import { riverDist } from '../ground/river.ts';
import { ally, strength } from '../players.ts';
import { NOBODY, RULES, tale } from '../rules.ts';
import type { CrateKind, Drop, DropKind, Player, PlayerId, Point, State } from '../types.ts';
import { openCrate, ringOf } from './crates.ts';
import { haul } from './wagons.ts';

/** The crates that come round in turn, in every war. */
const CRATE_KINDS: CrateKind[] = ['reinforce', 'strike', 'rush', 'turncoat'];

/** Seconds until the next try when nothing can come down now. */
const RETRY_AFTER = 2;

// Where crates come down. Distances in map units.
/** How many places are tried. */
const TRIES = 60;
/** How far they are from the edge of the map. */
const FROM_EDGE = 90;
const FROM_RIVER = 30;
const FROM_WOODS = 30;
const FROM_SHORE = 70;
/** From the ring of walls round a base. */
const FROM_GATE = 80;
/** From any other building. */
const FROM_BUILDING = 105;
const FROM_WALL = 45;
const FROM_OTHER_DROP = 400;

/**
 * Drops the next crate or wagon when it is due, and sees who has each one on the ground to themselves: they open the crate, or walk the wagon home.
 * What nobody wants goes away after a while. `dt` is in seconds. Emits `drop`, and what `openCrate` and `haul` do.
 */
export function runSupply(s: State, dt: number) {
  if (!RULES.supply.on) return;
  if (s.t >= s.nextDrop) dropNext(s);
  for (const drop of s.drops) if (s.t >= drop.at) tendDrop(s, drop, dt);
  s.drops = s.drops.filter((drop) => !drop.gone);
}

// ---- coming down -----------------------------------------------------------------

/** Announces the next crate or wagon, if there are not too many already and there is a place for it, and sets when to do so again. */
function dropNext(s: State) {
  const supply = RULES.supply;
  const alive = s.players.filter((player) => player.alive);
  const most = Math.max(1, Math.round(alive.length / 3));
  const spot = s.drops.length < most ? findDropSpot(s, alive) : null;
  if (!spot) {
    s.nextDrop = s.t + RETRY_AFTER;
    return;
  }
  const drop: Drop = {
    id: s.next++,
    k: nextKind(s),
    x: spot[0],
    y: spot[1],
    at: s.t + supply.fall,
    capBy: NOBODY,
    cap: 0,
  };
  s.drops.push(drop);
  emit(s, 'drop', { x: drop.x, y: drop.y, kind: drop.k });
  s.nextDrop = s.t + supply.every * Math.max(0.6, Math.min(1.3, 4 / alive.length)) * (0.8 + rnd(s) * 0.4);
}

/** What comes down next, taken off `s.crates`. The kinds come round in turn, shuffled again when all have been. */
function nextKind(s: State): DropKind {
  if (!s.crates?.length) {
    s.crates = [...CRATE_KINDS];
    if (RULES.wagon.on && s.players.length >= RULES.wagon.from && !tale(s) && !s.coach) {
      s.crates.push('wagon');
    }
    for (let i = s.crates.length - 1; i > 0; i--) {
      const j = Math.floor(rnd(s) * (i + 1));
      [s.crates[i], s.crates[j]] = [s.crates[j], s.crates[i]];
    }
  }
  return s.crates.pop()!; // filled just above if it was empty
}

/** Somewhere two players can reach about equally well, leaning away from whoever is winning. Null when no place will do. */
function findDropSpot(s: State, alive: Player[]): Point | null {
  const strengths = alive.map((player) => strength(s, player.id));
  const strongest = alive[strengths.indexOf(Math.max(...strengths))].id;
  const weakest = alive[strengths.indexOf(Math.min(...strengths))].id;
  let best: Point | null = null;
  let bestUnfairness = 1e9;
  for (let i = 0; i < TRIES; i++) {
    const x = FROM_EDGE + rnd(s) * (s.w - 2 * FROM_EDGE);
    const y = FROM_EDGE + rnd(s) * (s.h - 2 * FROM_EDGE);
    const luck = rnd(s) * 0.15;
    if (!isOpenGround(s, x, y)) continue;
    const unfairness = unfairnessAt(s, alive, x, y, luck, strongest, weakest);
    if (unfairness < bestUnfairness) {
      bestUnfairness = unfairness;
      best = [Math.round(x), Math.round(y)];
    }
  }
  return best;
}

/** Can a crate come down here: on dry ground, out in the open, and away from buildings, walls and other crates? */
const isOpenGround = (s: State, x: number, y: number) =>
  !(s.river.length && riverDist(s, x, y) < RULES.river.width / 2 + FROM_RIVER) &&
  !inAnyCircle(s.woods, x, y, FROM_WOODS) &&
  !deep(s, x, y) &&
  !(shoresOf(s).length && shoreDist(s, x, y) < FROM_SHORE) &&
  !s.structs.some(
    (struct) =>
      lengthOf(struct.x - x, struct.y - y) <
      (struct.k === 'base' ? RULES.gate.radius + FROM_GATE : FROM_BUILDING),
  ) &&
  !s.walls.some((wall) => segDist(x, y, wall.x1, wall.y1, wall.x2, wall.y2) < FROM_WALL) &&
  !s.drops.some((drop) => lengthOf(drop.x - x, drop.y - y) < FROM_OTHER_DROP);

/**
 * How little a place suits a crate, less being better: how much further the second nearest rival has to go than the nearest player, as a share, and
 * `luck`. A place near the strongest player counts as worse, and one near the weakest as better.
 */
function unfairnessAt(
  s: State,
  alive: Player[],
  x: number,
  y: number,
  luck: number,
  strongest: PlayerId,
  weakest: PlayerId,
) {
  const byDistance = alive
    .map((player): [distance: number, id: PlayerId] => [distanceToBase(s, player.id, x, y), player.id])
    .sort((a, b) => a[0] - b[0]);
  const [nearestDistance, nearest] = byDistance[0];
  // The nearest two who are rivals.
  const second = s.teams ? byDistance.findIndex((entry) => !ally(s, entry[1], nearest)) : 1;
  const [secondDistance, secondNearest] = byDistance[second];
  return (
    (secondDistance - nearestDistance) / secondDistance +
    luck +
    (nearest === strongest ? 0.3 : 0) -
    helpForWeakest(weakest, nearest, secondNearest)
  );
}

/** How much better a place counts for being near the weakest player. */
function helpForWeakest(weakest: PlayerId, nearest: PlayerId, secondNearest: PlayerId) {
  if (nearest === weakest) return 0.25;
  return secondNearest === weakest ? 0.1 : 0;
}

/** How far it is from (x, y) to the nearest base of a player. */
const distanceToBase = (s: State, owner: PlayerId, x: number, y: number) =>
  Math.min(
    ...s.structs
      .filter((struct) => struct.o === owner && struct.k === 'base')
      .map((struct) => lengthOf(struct.x - x, struct.y - y)),
  );

// ---- on the ground -----------------------------------------------------------------

/** What happens in `dt` seconds to a crate or wagon that has landed: it rots away, or whoever has its ring to themselves gets on with it. */
function tendDrop(s: State, drop: Drop, dt: number) {
  if (isRotten(s, drop)) {
    drop.gone = true;
    return;
  }
  const holder = holderOf(s, drop);
  drop.mixed = holder === null;
  if (holder === null) return; // a fight stops the clock
  const taker = holder === drop.own ? NOBODY : holder; // somebody's hoard: they guard it, and leave it shut
  if (drop.k === 'wagon') haul(s, drop, taker, dt);
  else workOpen(s, drop, taker, dt);
}

/** Has this lain there for too long with nobody at it? A siege crate stays, and so does a hoard. */
const isRotten = (s: State, drop: Drop) =>
  drop.k !== 'siege' &&
  s.t > (drop.left || drop.at) + (drop.k === 'wagon' ? RULES.wagon.life : RULES.supply.life) &&
  drop.capBy < 0 &&
  !(drop.own! >= 0); // without an owner this compares undefined, which is false

/**
 * Who has the ring round a crate or wagon to themselves, `NOBODY` when it is empty, or null when rivals share it. Teammates share a ring: whoever began
 * opens it, and the other carries on if they go.
 */
function holderOf(s: State, drop: Drop): PlayerId | null {
  const troops = s.troops;
  const ring = ringOf(drop);
  const { x, y } = drop;
  let first: PlayerId = NOBODY;
  let isOpenerThere = false;
  for (let i = 0; i < troops.length; i++) {
    const troop = troops[i];
    const dx = troop.x - x;
    const dy = troop.y - y;
    if (!(dx < ring && dx > -ring && lengthOf(dx, dy) < ring)) continue;
    if (first < 0) first = troop.o;
    else if (!ally(s, first, troop.o)) return null;
    if (troop.o === drop.capBy) isOpenerThere = true;
  }
  return isOpenerThere ? drop.capBy : first;
}

/** Gets on with opening a crate for `dt` seconds. `taker` has it to themselves, or is `NOBODY`. Whoever takes over from a rival starts afresh. */
function workOpen(s: State, drop: Drop, taker: PlayerId, dt: number) {
  if (taker !== drop.capBy) {
    if (taker < 0 || !ally(s, taker, drop.capBy)) drop.cap = 0;
    drop.capBy = taker;
  }
  if (taker < 0) return;
  const seconds = drop.k === 'siege' ? RULES.final.open : RULES.supply.open;
  drop.cap += (dt / seconds) * (s.players[taker].quick ? RULES.supply.quick : 1);
  if (drop.cap < 1) return;
  drop.gone = true;
  openCrate(s, drop, taker);
}
