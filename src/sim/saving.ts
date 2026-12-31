// Wars that were saved or sent: bringing old ones up to date, and telling whether two copies are alike.
import { ashore } from './ground/deep-water.ts';
import { NOBODY, RULES } from './rules.ts';
import type { SavedState, State, Troop } from './types.ts';
import { SHAPES } from './world/countries.ts';

/** The pieces by the number that `mark` counts them as. */
const PIECE_ORDER = ['barracks', 'castle', 'wall', 'strike'];

/** What stirs one more number into the fingerprint (the prime of the hash known as FNV). */
const HASH_PRIME = 16777619;
/** Numbers count in the fingerprint to this many parts of one, so that places differ when they are a thousandth of a unit apart. */
const PARTS_OF_ONE = 1000;

/** Takes one more number into the fingerprint. */
type Count = (value: number) => void;

/** A short fingerprint of a state, to notice if two players ever drift apart. */
export function mark(s: State): number {
  let hash = s.rng ^ s.n;
  const count: Count = (value) => {
    hash = Math.imul(hash ^ Math.round(value * PARTS_OF_ONE), HASH_PRIME);
  };
  countThings(s, count);
  countGround(s, count);
  count(s.crown);
  for (const piece of s.morrow || []) count(PIECE_ORDER.indexOf(piece));
  countPlayers(s, count);
  count(s.final ?? -1);
  count(s.siegeAt || 0);
  return hash >>> 0;
}

/** Takes in all that stands, walks and lies on the map. */
function countThings(s: State, count: Count) {
  for (const troop of s.troops) {
    count(troop.x);
    count(troop.y);
    count(troop.o);
  }
  for (const wall of s.walls) count(wall.hp);
  for (const struct of s.structs) {
    count(struct.o);
    count(struct.cap);
  }
  for (const drop of s.drops) {
    count(drop.x);
    count(drop.cap);
  }
}

/** Takes in forests, hills, bridges and shores. */
function countGround(s: State, count: Count) {
  for (const list of [s.woods, s.hills, s.bridges, s.coast, ...s.lakes]) {
    for (const numbers of list) for (const value of numbers) count(value);
  }
}

/** Takes in how everyone is doing, and what the computers are up to. */
function countPlayers(s: State, count: Count) {
  for (const player of s.players) {
    count(player.team);
    count(player.stand ? 1 : 0);
    count(player.rubble?.length || 0);
    count(player.siege || 0);
    count(player.spur);
    count(player.temper ? player.temper.charCodeAt(0) * 16 + player.temper.length : 0);
    count(player.grudge ?? NOBODY);
    count(player.plans?.length || 0);
  }
}

/**
 * Brings a saved war up to date, in place, and returns it: one saved before drops, forests and hills, or lakes and coasts, existed, or while
 * there were still boats.
 */
export function fit(s: SavedState): State {
  s.coast ||= [];
  s.lakes ||= [];
  s.woods ||= [];
  s.hills ||= [];
  s.bridges ||= [];
  s.drops ||= [];
  s.bombs ||= [];
  s.nextDrop ??= s.t + RULES.supply.first;
  s.crown ??= NOBODY;
  s.morrow ??= null;
  s.final ??= null;
  s.siegeAt ??= 0;
  for (const player of s.players) {
    player.team ??= player.id as number; // everyone on a side of their own
    player.inv.strike ||= 0;
    player.rubble ||= [];
    player.spur ??= 1;
    player.by ??= NOBODY;
  }
  const upToDate = s as State; // everything that can be missing from a `SavedState` is there now
  removeRetired(upToDate);
  return upToDate;
}

/** Takes out of a saved war what the game no longer has: kinds of building, shapes of country, and boats. */
function removeRetired(s: State) {
  s.structs = s.structs.filter((struct) => RULES[struct.k]);
  if (s.place && !SHAPES[s.place[0]]) s.place[0] = 'mere';
  for (const troop of s.troops) if (troop.sail !== undefined) leaveBoat(s, troop);
}

/** Takes the boat from a troop of an old save. Whoever is at sea in it, or on the way to, goes ashore and walks straight on from there. */
function leaveBoat(s: State, troop: Troop) {
  const wasToSail = troop.sail || troop.wp?.some((turn) => turn[3]);
  if (wasToSail) {
    [troop.x, troop.y] = ashore(s, troop.x, troop.y);
    troop.px = troop.x;
    troop.py = troop.y;
    troop.wp = null;
  }
  delete troop.sail;
}
