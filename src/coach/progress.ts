// Which card is up, and how far the learner has come.
import type { CoachedWar, CoachNotes, State } from '../sim/types.ts';
import { BASICS } from './basics.ts';
import { CUES } from './cues.ts';
import { findBase, FOE, ME } from './finding.ts';
import type { Basic, Card, CoachView, Cue, Screen } from './types.ts';

/** Seconds of quiet between prompts, */
const REST = 10;
/** and before the same one may come back. */
const REST_BEFORE_THE_SAME = 30;
/** How many seconds a cue stays that does not say (`Cue.most`). */
const USUAL_MOST = 20;
/** How fast the first days go by: times. */
const PACE_OF_THE_FIRST_DAYS = [0.7, 0.7, 0.85];

/** Whether the learner is still at the basics. No in any war without a coach. */
export const learning = (s: State): boolean => !!s.coach && s.coach.i < BASICS.length;

/** Leaves the learner in peace for a while. */
function rest(s: CoachedWar) {
  s.coach.rest = s.t + REST;
}

/** What to say now, if anything. Called every frame, and moves on when you have done it. */
export function next(s: CoachedWar, view: CoachView): Card | null {
  return learning(s) ? nextBasic(s, view) : nextCue(s, view);
}

// ---- the basics ---------------------------------------------------------------------

function nextBasic(s: CoachedWar, view: CoachView): Card | null {
  const notes = s.coach;
  const current = BASICS[notes.i];
  if (!notes.well && !view.unread && current.done(view)) {
    if (current.well) notes.well = true;
    else moveOn(s);
  }
  const basic = BASICS.at(notes.i); // none after the last
  if (!basic) return null;
  return notes.well && basic.well ? praiseFor(basic, basic.well) : basic;
}

/** The card that says well done, and why it matters. */
const praiseFor = (basic: Basic, well: NonNullable<Basic['well']>): Card => ({
  id: basic.id + 'Well',
  next: true,
  say: well,
  view: basic.show,
  mark: basic.show && basic.mark,
});

/** On to the next of the basics, or to the war. */
function moveOn(s: CoachedWar) {
  s.coach.i++;
  s.coach.well = false;
  if (!learning(s)) rest(s);
}

// ---- the war ------------------------------------------------------------------------

function nextCue(s: CoachedWar, view: CoachView): Card | null {
  if (!findBase(s, ME) || !findBase(s, FOE)) return null;
  const notes = s.coach;
  const current = CUES.find((cue) => cue.id === notes.now);
  if (current && !view.unread && isOver(s, current, view)) {
    end(s, current.id);
    return null;
  }
  if (current?.now) return current;
  // Only an urgent one cuts another short, or the quiet. The one that is cut short may come back.
  const isQuiet = !!current || s.t < notes.rest;
  for (const cue of CUES) {
    if ((isQuiet && !cue.now) || !isFresh(s, cue)) continue;
    const chance = chanceFor(s, cue);
    if (!chance) continue;
    notes.now = cue.id;
    notes.from = s.t;
    notes.n = { ...s.players[ME].inv };
    notes.at = chance.at;
    return cue;
  }
  return current || null;
}

/** Whether a cue has been followed, or was up for long enough. */
const isOver = (s: CoachedWar, cue: Cue, view: CoachView) =>
  cue.done(view) || s.t - s.coach.from > (cue.most || USUAL_MOST);

/** Takes the cue that is up away, and notes when. */
function end(s: CoachedWar, id: string) {
  s.coach.told[id] = s.t;
  s.coach.now = null;
  rest(s);
}

/** Whether a cue has not been up yet, or may come back by now. */
function isFresh(s: CoachedWar, cue: Cue) {
  const last = s.coach.told[cue.id];
  return last === undefined || (cue.again && s.t > last + REST_BEFORE_THE_SAME);
}

/** What there is to use a cue on, and null when there is nothing. `at` is null for one that points at nothing. */
function chanceFor(s: CoachedWar, cue: Cue): { at: NonNullable<CoachNotes['at']> | null } | null {
  if (cue.when && !cue.when(s)) return null;
  if (!cue.find) return { at: null };
  const at = cue.find(s);
  return at && { at };
}

// ---- for the page -------------------------------------------------------------------

/** The button on the card: read that, enough of the basics, or away with this prompt. */
export function skip(s: CoachedWar): void {
  const notes = s.coach;
  if (learning(s)) {
    if (!notes.well) notes.i = BASICS.length - 1;
    moveOn(s);
  } else if (notes.now) end(s, notes.now);
}

/** The screen fills up as things are needed. */
export function screen(s: CoachedWar): Screen {
  const { i, now, told } = s.coach;
  const isAtWar = !learning(s);
  const step = isAtWar ? BASICS.length : i;
  const more = isAtWar && (s.day > 0 || now === 'raid' || told.raid !== undefined);
  return { all: step > 0, barracks: step > 2, powers: step > 3, date: step > 4, castle: more, wall: more };
}

/** How fast the war goes now: times. */
export function pace(s: CoachedWar): number {
  if (learning(s)) return 1;
  const cue = CUES.find((candidate) => candidate.id === s.coach.now);
  return Math.min(PACE_OF_THE_FIRST_DAYS[s.day] || 1, cue?.pace || 1);
}
