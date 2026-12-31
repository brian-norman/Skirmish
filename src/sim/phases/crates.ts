// What is in a crate, and how near one must be to open it.
import { emit } from '../events.ts';
import { cos, lengthOf, sin } from '../exact-math.ts';
import { ally, strength, troopCount } from '../players.ts';
import { NOBODY, RULES } from '../rules.ts';
import { addTroop } from '../things.ts';
import type { Drop, PlayerId, State } from '../types.ts';

/** Radians from one troop of a crowd to the next, seen from the middle: so they spread out as the seeds of a sunflower do. */
const SUNFLOWER_TURN = 2.39996;

/** How near you must be to open a crate, in map units. */
export const ringOf = (drop: Pick<Drop, 'k'>): number =>
  drop.k === 'siege' ? RULES.final.r : RULES.supply.r;

/**
 * Gives a player what is in a crate, or what a wagon brings home. The caller takes it off the map. Emits `open`, and `turn` before it for every troop
 * that changes sides.
 */
export function openCrate(s: State, drop: Drop, owner: PlayerId) {
  const player = s.players[owner];
  let count = 0;
  let from: PlayerId = NOBODY;
  player.opened = (player.opened || 0) + 1;
  switch (drop.k) {
    case 'reinforce':
      count = addCrowd(s, owner, drop, reinforcementsFor(s, owner));
      break;
    case 'wagon':
      count = addCrowd(s, owner, drop, RULES.wagon.troops);
      break;
    case 'siege':
      player.siege = s.t + RULES.final.days * RULES.daySeconds;
      count = addCrowd(s, owner, drop, RULES.final.troops);
      break;
    case 'strike':
      player.inv.strike = (player.inv.strike || 0) + 1;
      break;
    case 'rush':
      player.rush = s.t + RULES.supply.rush;
      break;
    default:
      from = strongestRival(s, owner);
      count = turnSquad(s, owner, from, drop);
  }
  emit(s, 'open', { x: drop.x, y: drop.y, o: owner, kind: drop.k, n: count, from });
}

/** Puts `count` new troops round a crate or wagon, and returns how many. */
function addCrowd(s: State, owner: PlayerId, drop: Drop, count: number) {
  let added = 0;
  for (; added < count; added++) {
    const angle = added * SUNFLOWER_TURN;
    const distance = 12 + Math.sqrt(added) * 11;
    addTroop(s, owner, drop.x + cos(angle) * distance, drop.y + sin(angle) * distance);
  }
  return added;
}

/** How many troops a crate of them holds: more for whoever is further behind the player with most. */
function reinforcementsFor(s: State, owner: PlayerId) {
  const [fewest, most] = RULES.supply.reinforce;
  const largest = Math.max(...s.players.map((player) => troopCount(s, player.id)));
  return Math.max(fewest, Math.min(most, Math.round((largest - troopCount(s, owner)) / 3)));
}

/** The strongest rival of a player, of two as strong the first. */
const strongestRival = (s: State, owner: PlayerId): PlayerId =>
  s.players
    .filter((other) => other.alive && !ally(s, other.id, owner))
    .sort((a, b) => strength(s, b.id) - strength(s, a.id) || a.id - b.id)[0].id;

/** Makes a squad of the troops of `from`, those nearest to the crate, change sides where they stand. Never more than half of them. Returns how many. */
function turnSquad(s: State, owner: PlayerId, from: PlayerId, drop: Drop) {
  const byDistance = s.troops
    .filter((troop) => troop.o === from)
    .sort(
      (a, b) => lengthOf(a.x - drop.x, a.y - drop.y) - lengthOf(b.x - drop.x, b.y - drop.y) || a.id - b.id,
    );
  const squad = byDistance.slice(0, Math.min(RULES.supply.turncoat, Math.ceil(byDistance.length / 2)));
  for (const troop of squad) {
    troop.o = owner;
    troop.moving = false;
    troop.wp = null;
    troop.tx = troop.x;
    troop.ty = troop.y;
    troop.run = 0;
    emit(s, 'turn', { x: troop.x, y: troop.y, o: owner });
  }
  return squad.length;
}
