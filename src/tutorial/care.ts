// Keeping the lesson from coming to a dead end.
import * as Sim from '../sim.ts';
import type { State, Struct, Troop } from '../sim/types.ts';
import { lengthOf, ME, places, RED, rivalBase } from './places.ts';
import { gatherAtLeast, rivalsAway } from './scene.ts';
import { STEPS } from './steps.ts';

/** With fewer troops than this the learner gets more, */
const FEWEST_TROOPS = 6;
/** until there are so many in the middle. */
const TROOPS_AFTER_HELP = 10;
/** A raid that has gone on for so many seconds, */
const RAID_DRAGS_ON = 30;
/** with fewer left than this, goes home. */
const FEWEST_IN_A_RAID = 4;
/** An idle rival this near to their post has nothing to do. */
const AT_POST = 30;
/** Seconds between two orders to look for the learner. */
const HUNT_AGAIN = 4;

/** Keeps the lesson from coming to a dead end, whatever the learner does. `stepIndex`: which of `STEPS` they are at. */
export function care(s: State, stepIndex: number): void {
  const { id } = STEPS[stepIndex];
  // Taking the base would end the lesson early.
  if (id !== 'take') stopTaking(rivalBase(s));
  for (const struct of s.structs) if (struct.o === ME && struct.capBy === RED) stopTaking(struct);
  if (s.troops.filter((troop) => troop.o === ME).length < FEWEST_TROOPS) gatherAtLeast(s, TROOPS_AFTER_HELP);
  if (id === 'charge') return; // that camp is meant to sit still
  if (s.at !== stepIndex) {
    s.at = stepIndex;
    s.from = s.t;
  }
  keepRaidersBusy(s, s.t - (s.from ?? s.t));
}

function stopTaking(struct: Struct) {
  struct.capBy = Sim.NOBODY;
  struct.cap = 0;
}

/** Sends rivals who stand about to the learner, and the last few of a raid that drags on home. `since`: seconds since the step began. */
function keepRaidersBusy(s: State, since: number) {
  const raiders = rivalsAway(s);
  if (raiders.length && raiders.length < FEWEST_IN_A_RAID && since > RAID_DRAGS_ON) {
    Sim.order(s, RED, idsOf(raiders), ...places.foe);
    return;
  }
  const idle = raiders.filter(
    (troop) => !troop.moving && lengthOf(troop.x - troop.tx, troop.y - troop.ty) < AT_POST,
  );
  // At once the first time, when `hunt` is not there yet
  const mayHunt = s.hunt === undefined || s.t >= s.hunt;
  if (!idle.length || !mayHunt) return;
  s.hunt = s.t + HUNT_AGAIN;
  const prey = nearestLearnerTo(s, idle[0]);
  if (prey) Sim.order(s, RED, idsOf(idle), prey.x, prey.y);
}

const idsOf = (troops: Troop[]) => troops.map((troop) => troop.id);

/** The learner's troop nearest to a rival. */
function nearestLearnerTo(s: State, rival: Troop): Troop | null {
  let nearest: Troop | null = null;
  let least = 1e9;
  for (const troop of s.troops) {
    if (troop.o !== ME) continue;
    const away = lengthOf(troop.x - rival.x, troop.y - rival.y);
    if (away < least) {
      least = away;
      nearest = troop;
    }
  }
  return nearest;
}
