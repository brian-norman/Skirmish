// Setting a scene in a mission by hand, for tests that look at one moment of it.
import type { MissionId } from '../../../../src/campaign/state.ts';
import { addCrowd } from '../../../../src/campaign/maps/settlements.ts';
import { DAY } from '../../../../src/campaign/time.ts';
import type { MissionDefinition } from '../../../../src/campaign/types.ts';
import type { MissionWar, PlayerId, Point, State, StructKind } from '../../../../src/sim/types.ts';

export const STEP = 1 / 30;
export const NOBODY = -1;
export const ME = 0;
export const FOE = 1;
/** The friends or rivals after the foe. */
export const THIRD = 2;
export const FOURTH = 3;

/** The mission as it starts, with everyone as strong as written in it: a `push` of 1. */
export const begin = <Id extends MissionId>(mission: MissionDefinition<Id>) => mission.build(0, 1, 1);

/** One step of the script alone: the troops stand still, and `s.ev` has only what this step brought. */
export function runScript<Id extends MissionId>(
  mission: MissionDefinition<Id>,
  s: MissionWar<Id>,
  seconds = STEP,
) {
  s.ev = [];
  mission.step(s, seconds, 1);
}

/** Moves the clock, without anything happening on the way. Day 0 is a Monday. */
export function setClock(s: State, day: number, hour = 0) {
  s.day = day;
  s.t = (day + hour / 24) * DAY;
}

/** Hands somebody the buildings at these spots. */
export function hand(s: State, owner: PlayerId, spots: Point[]) {
  for (const [x, y] of spots) s.structs.find((struct) => struct.x === x && struct.y === y)!.o = owner;
}

/** Puts `count` more troops at a spot. */
export const station = (s: State, owner: PlayerId, count: number, [x, y]: Point) =>
  addCrowd(s, owner, count, x, y);

/** How many troops somebody has. */
export const troopCount = (s: State, owner: PlayerId) => s.troops.filter((troop) => troop.o === owner).length;

/** Where somebody's buildings of a kind are. */
export const placesOf = (s: State, kind: StructKind, owner: PlayerId): Point[] =>
  s.structs.filter((struct) => struct.k === kind && struct.o === owner).map(({ x, y }) => [x, y]);

/** Everything said and announced in the last step. */
export const linesOf = (s: State) => s.ev.flatMap((event) => (event.k === 'say' ? [event.text] : []));

/** How far round a spot the crowd that is sent there spreads out, with some to spare. */
const CROWD = 100;
/** How many of the troops with these ids are on their way to a spot. */
export const countHeadedFor = (s: State, ids: number[] = [], [x, y]: Point) =>
  s.troops.filter(
    (troop) => ids.includes(troop.id) && troop.moving && Math.hypot(troop.tx - x, troop.ty - y) < CROWD,
  ).length;
