// Setting up a moment in a mission by hand, so that a test does not have to play until it comes. These tests call a mission's own `step`, which is
// only its script: nobody walks, fights or takes a building meanwhile.
import * as Sim from '../../../../src/sim.ts';
import type { MissionWar, PlayerId, Point, State, Struct, Troop } from '../../../../src/sim/types.ts';

export const DAY = Sim.RULES.daySeconds;
export const STEP = 1 / 30;
export const ME = 0;
export const FOE = 1;
export const NOBODY = Sim.NOBODY;

/** An hour that is worked out from the clock can come out a hair too early, so the clock stands this many seconds past it. */
const JUST_AFTER = 0.001;

/** Sets the clock, `day` being 0 on the first. The count of steps stands where whatever happens every so many steps happens now. */
export function setClock(s: State, day: number, hour = 0) {
  s.day = day;
  s.t = (day + hour / 24) * DAY + JUST_AFTER;
  s.n = 0;
}

/** So many troops close together about a place. */
export const crowd = (s: State, owner: PlayerId, count: number, [x, y]: Point): Troop[] =>
  Array.from({ length: count }, (_, i) => Sim.addTroop(s, owner, x + (i % 5) * 3, y + Math.floor(i / 5) * 3));

export const isNear = (thing: { x: number; y: number }, [x, y]: Point, within: number) =>
  Math.hypot(thing.x - x, thing.y - y) < within;

export const troopsAt = (s: State, owner: PlayerId, place: Point, within = 100) =>
  s.troops.filter((troop) => troop.o === owner && isNear(troop, place, within));

/** Everyone of a player who is on the way to a place, or to somewhere round it. */
export const marchingTo = (s: State, owner: PlayerId, [x, y]: Point, within = 100) =>
  s.troops.filter(
    (troop) => troop.o === owner && troop.moving && isNear({ x: troop.tx, y: troop.ty }, [x, y], within),
  );

/** Takes a player's troops at a place off the map. */
export function clear(s: State, owner: PlayerId, place: Point, within = 200) {
  const gone = troopsAt(s, owner, place, within);
  s.troops = s.troops.filter((troop) => !gone.includes(troop));
}

export function buildingAt(s: State, [x, y]: Point): Struct {
  const found = s.structs.find((struct) => struct.x === x && struct.y === y);
  if (!found) throw new Error(`Nothing stands at ${x}, ${y}`);
  return found;
}

/** Hands the buildings at these places to a player. */
export function handOver(s: State, owner: PlayerId, places: Point[]) {
  for (const place of places) buildingAt(s, place).o = owner;
}

/** Everything said and announced since the page last looked. */
export const heard = (s: MissionWar) => s.ev.flatMap((event) => (event.k === 'say' ? [event.text] : []));
