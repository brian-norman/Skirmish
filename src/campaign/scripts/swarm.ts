// How the Beekeeper's troops move: all at once by day, and not at all at night.
import * as Sim from '../../sim.ts';
import { ally, RULES } from '../../sim.ts';
import type { MissionWar, PlayerId, Point, State, Struct } from '../../sim/types.ts';
import { lengthOf } from '../geometry.ts';
import { baseOf } from '../holdings.ts';
import { notesOf } from '../notes.ts';
import { hourOf } from '../time.ts';

/** Steps between two looks round: a second. */
const STEPS_BETWEEN_LOOKS = 30;
/** Rivals this near to a spot bring the bees out. */
const DISTURBED_WITHIN = 200;
/** Idle troops this near to the hive are at home, and can join. */
const AT_HOME = 170;
/** They only set out if more than this many do. */
const TOO_FEW = 5;

/** Are the bees awake? They sleep for as long as the map is dark. */
export const beesAwake = (s: State) => hourOf(s) < RULES.evening;

/**
 * The Beekeeper's troops come out by day, all at once, to whichever of `spots` needs them most, and go home to bed at night. `keep` of them
 * never leave.
 */
export function swarm(s: MissionWar, owner: PlayerId, spots: Point[], keep: number) {
  if (s.n % STEPS_BETWEEN_LOOKS) return;
  const notes = notesOf(s, owner);
  const hive = baseOf(s, owner);
  if (!hive) return;
  const goal = beesAwake(s) ? spotInNeed(s, owner, spots, hive) : undefined;
  const troops = s.troops.filter((troop) => troop.o === owner);
  const sentOut = notes.out ?? [];
  const out = troops.filter((troop) => sentOut.includes(troop.id));
  if (!goal) {
    if (out.length) Sim.order(s, owner, sentOut, hive.x, hive.y);
    notes.out = [];
    notes.to = null;
    return;
  }
  const joining = troops
    .filter(
      (troop) =>
        !troop.moving && !out.includes(troop) && lengthOf(troop.x - hive.x, troop.y - hive.y) < AT_HOME,
    )
    .sort((a, b) => a.id - b.id)
    .slice(keep);
  const everyone = [...out, ...joining];
  // Those who are out already are only sent again when it is somewhere else.
  const leaving = notes.to === goal.join() ? joining : everyone;
  if (leaving.length <= TOO_FEW) return;
  Sim.order(
    s,
    owner,
    leaving.map((troop) => troop.id),
    ...goal,
  );
  notes.out = everyone.map((troop) => troop.id);
  notes.to = goal.join();
}

/** The nearest to the hive of the spots that have rivals about, or are no longer theirs. */
function spotInNeed(s: State, owner: PlayerId, spots: Point[], hive: Struct): Point | undefined {
  const isDisturbed = ([x, y]: Point) =>
    s.troops.some(
      (troop) =>
        !ally(s, troop.o, owner) &&
        lengthOf(troop.x - x, troop.y - y) < DISTURBED_WITHIN &&
        !Sim.hidden(s, troop, owner),
    );
  const isLost = ([x, y]: Point) =>
    s.structs.some((struct) => struct.x === x && struct.y === y && !ally(s, struct.o, owner));
  const fromHive = ([x, y]: Point) => lengthOf(x - hive.x, y - hive.y);
  return spots
    .filter((spot) => isDisturbed(spot) || isLost(spot))
    .sort((a, b) => fromHive(a) - fromHive(b))[0];
}
