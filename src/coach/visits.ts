// The rival's part: they sleep while you learn, and come for a visit once a day after that.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { CoachedWar, CoachNotes, State } from '../sim/types.ts';
import { distance, findBase, FOE, ME, myTroops, nearestTo, rivalTroops } from './finding.ts';
import { learning } from './progress.ts';

const DAY = RULES.daySeconds;
/** While you learn it gets no later than this share of the first day, well before the morning. */
const LATEST_WHILE_LEARNING = 0.55;
/** Seconds of war before the first crate. */
const QUIET = 70;

// From this day (0 is the first) the rival comes once a day,
const FIRST_VISIT = 2;
// at this time of day, a share,
const VISIT_AT = 0.4;
// but not within so many seconds of waking up,
const TIME_TO_WAKE_UP = 20;
// with so many, and so many more each day.
const FIRST_BAND = 5;
const MORE_EACH_DAY = 3;
/** So many stay at home. */
const STAY_AT_HOME = 6;
/** With somebody of yours this near to their base, they have other things to do. */
const AT_THEIR_DOOR = 260;

/**
 * The rival's part, after Sim.step. They sleep while you learn, and the clock stops well before the first morning. Then they wake up, and come
 * for a visit.
 */
export function step(s: State): void {
  if (!isCoached(s) || s.over !== null) return;
  if (learning(s)) {
    s.t = Math.min(s.t, DAY * LATEST_WHILE_LEARNING);
    return;
  }
  const notes = s.coach;
  if (!notes.free) wakeUp(s, notes);
  if (s.day === 1 && s.players[ME].offer && !notes.card) {
    // Buildings, which the learner knows by now
    notes.card = true;
    s.players[ME].offer = ['barracks', 'castle'];
  }
  if (isVisitDue(s, notes)) visit(s, notes);
}

const isCoached = (s: State): s is CoachedWar => !!s.coach;

function wakeUp(s: State, notes: CoachNotes) {
  notes.free = s.t || 0.01; // never 0, which would wake them again
  s.players[FOE].ai = true;
  s.nextDrop = s.t + QUIET;
}

const isVisitDue = (s: State, notes: CoachNotes) =>
  s.day >= FIRST_VISIT &&
  s.day > (notes.visit || 0) &&
  s.t > Math.max((s.day + VISIT_AT) * DAY, (notes.free || 0) + TIME_TO_WAKE_UP);

/** Sends a band to your building nearest to their base, or puts it off until there are enough. */
function visit(s: State, notes: CoachNotes) {
  const base = findBase(s, FOE);
  const own = s.structs.filter((struct) => struct.o === ME);
  const goal = base && nearestTo(own, base);
  if (!goal) return;
  if (myTroops(s).some((troop) => distance(troop, base) < AT_THEIR_DOOR)) {
    notes.visit = s.day; // not today
    return;
  }
  const idle = rivalTroops(s)
    .filter((troop) => !troop.moving)
    .sort((a, b) => distance(a, goal) - distance(b, goal) || a.id - b.id);
  const count = Math.min(FIRST_BAND + MORE_EACH_DAY * (s.day - FIRST_VISIT), idle.length - STAY_AT_HOME);
  if (count < FIRST_BAND) return;
  notes.visit = s.day;
  const band = idle.slice(0, count).map((troop) => troop.id);
  Sim.order(s, FOE, band, goal.x, goal.y);
}
