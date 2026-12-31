// Ways to send troops out: a march that keeps hours, a column that never looks round, and a quick grab.
import * as Sim from '../../sim.ts';
import type { MissionWar, PlayerId, ScriptNotes, State, Troop, TroopId } from '../../sim/types.ts';
import { lengthOf } from '../geometry.ts';
import { baseOf } from '../holdings.ts';
import { addCrowd } from '../maps/settlements.ts';
import { notesOf } from '../notes.ts';
import { FOE } from '../seats.ts';
import { DAY, hourOf } from '../time.ts';
import type { March, RaidOptions } from '../types.ts';

/** Troops this near to where a march is going stay where they are. */
const THERE_ALREADY = 170;
/** How many stay at home when a march does not say. */
const KEPT_AT_HOME = 6;
/** The share of a march that goes to the first of two places. */
const FIRST_PART = 0.6;
/** How long before it sets off a column forms up, in days. */
const FORMS_UP_BEFORE = 2 / 24;

/**
 * A march that keeps hours: gather at `at`, set off at `go`. `where` says how many, where to and where to meet, or nothing today. `M` is
 * where it keeps its notes.
 */
export function raid(
  s: MissionWar,
  where: () => March | false | undefined,
  { o: owner = FOE, at = 9, go = 12, M: notes = notesOf(s, owner) }: RaidOptions = {},
) {
  const hour = hourOf(s);
  if (hour >= at && hour < go && notes.muster !== s.day) {
    notes.muster = s.day;
    const march = where();
    notes.band = [];
    if (march) gather(s, owner, march, notes);
  }
  if (hour >= go && notes.muster === s.day) setOff(s, owner, notes);
}

/** Calls the band of a march together, and notes down where it is going. */
function gather(s: State, owner: PlayerId, march: March, notes: ScriptNotes) {
  const base = baseOf(s, owner);
  if (!base) return;
  const isToStay = (troop: Troop) =>
    (march.keep || []).some(([x, y, radius]) => lengthOf(troop.x - x, troop.y - y) < radius);
  const idle = idleFromHome(s, owner, base).filter(
    (troop) => lengthOf(troop.x - march.x, troop.y - march.y) > THERE_ALREADY && !isToStay(troop),
  );
  // someone always stays at home
  const free = idle.length - (march.home || KEPT_AT_HOME);
  const band = idle.slice(0, Math.max(0, Math.min(Math.round(march.n), free))).map((troop) => troop.id);
  notes.band = band;
  if (!band.length) return;
  Sim.order(s, owner, band, ...march.meet);
  notes.off = [march.x, march.y, march.x2 ?? march.x, march.y2 ?? march.y];
}

/** Sends off the band that has gathered, to one place or in two parts to two. */
function setOff(s: State, owner: PlayerId, notes: ScriptNotes) {
  const { band, off } = notes;
  if (!band?.length || !off) return;
  const [x, y, x2, y2] = off;
  const first = x2 === x && y2 === y ? band.length : Math.ceil(band.length * FIRST_PART);
  Sim.order(s, owner, band.slice(0, first), x, y);
  Sim.order(s, owner, band.slice(first), x2, y2);
  notes.band = [];
}

/**
 * The Major never counts and never looks round: a fresh column forms up, and two hours later goes straight at its goal. `times` has the
 * times in days, and `form` says how many come and where. Returns the ids that have just set off, for the mission to send.
 */
export function column(
  s: MissionWar,
  times: number[],
  form: (i: number) => [n: number, x: number, y: number],
): TroopId[] | null {
  const notes = s.mission;
  const i = notes.sent || 0;
  if (i >= times.length) return null;
  const daysLeft = times[i] - s.t / DAY;
  if (!notes.band?.length && daysLeft < FORMS_UP_BEFORE) {
    const [count, x, y] = form(i);
    const firstId = s.next;
    addCrowd(s, FOE, count, x, y);
    notes.band = s.troops.filter((troop) => troop.id >= firstId && troop.o === FOE).map((troop) => troop.id);
  }
  if (daysLeft > 0 || !notes.band) return null;
  const ids = notes.band;
  notes.band = [];
  notes.sent = i + 1;
  return ids;
}

/** A quick grab: whoever is free and nearest home goes straight for a spot, `count` at most, leaving `keep` behind. */
export function pounce(s: State, owner: PlayerId, count: number, x: number, y: number, keep = 6) {
  const base = baseOf(s, owner);
  if (!base) return;
  const free = idleFromHome(s, owner, base).slice(keep);
  const ids = free.slice(0, Math.round(count)).map((troop) => troop.id);
  Sim.order(s, owner, ids, x, y);
}

/** All of somebody's idle troops, the nearest to their base first. */
function idleFromHome(s: State, owner: PlayerId, base: { x: number; y: number }): Troop[] {
  const fromHome = (troop: Troop) => lengthOf(troop.x - base.x, troop.y - base.y);
  return s.troops
    .filter((troop) => troop.o === owner && !troop.moving)
    .sort((a, b) => fromHome(a) - fromHome(b) || a.id - b.id);
}
