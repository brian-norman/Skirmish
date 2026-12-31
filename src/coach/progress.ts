// Which card is up, and how far the learner has come.
import { BASICS } from './basics.ts';
import { CUES } from './cues.ts';
import { FOE, baseOf, ME } from './finding.ts';
import type { CoachedWar, State } from '../sim/types.ts';
import type { Basic, Card, CoachView, Cue, Screen } from './types.ts';

const REST_SECONDS = 10;
const AGAIN_AFTER = 30; // seconds of quiet between prompts, and before the same one may come back
const PACE_OF_EARLY_DAYS = [0.7, 0.7, 0.85]; // how fast the first days go by

/** Whether the learner is still at the basics. No in any war without a coach. */
export const learning = (s: State): boolean => !!s.coach && s.coach.i < BASICS.length;
const beQuiet = (s: CoachedWar) => {
  s.coach.rest = s.t + REST_SECONDS;
};
const moveOn = (s: CoachedWar) => {
  const q = s.coach;
  q.i++;
  q.well = false;
  if (!learning(s)) beQuiet(s);
}; // on to the next of the basics, or to the war
const praiseFor = (b: Basic): Card => ({
  id: b.id + 'Well',
  next: true,
  say: b.well!, // `next` has seen that there is one
  view: b.show,
  mark: b.show && b.mark,
});
/** What to say now, if anything. Called every frame, and moves on when you have done it. */
export function next(s: CoachedWar, e: CoachView): Card | null {
  const q = s.coach;
  if (learning(s)) {
    if (!q.well && !e.unread && BASICS[q.i].done(e)) {
      if (BASICS[q.i].well) q.well = true;
      else moveOn(s);
    }
    const b = BASICS[q.i];
    return q.well ? praiseFor(b) : b || null;
  }
  if (!baseOf(s, ME) || !baseOf(s, FOE)) return null;
  const cue = CUES.find((c) => c.id === q.now);
  const end = () => {
    q.told[q.now!] = s.t; // called only with a cue up
    q.now = null;
    beQuiet(s);
  };
  const fresh = (c: Cue) => q.told[c.id] === undefined || (c.again && s.t > q.told[c.id] + AGAIN_AFTER);
  if (cue && !e.unread && (cue.done(e) || s.t - q.from > (cue.most || 20))) {
    end();
    return null;
  }
  const c = !cue?.now && CUES.find((c) => (c.now || (!cue && s.t >= q.rest)) && fresh(c) && c.when(s));
  if (c) {
    q.now = c.id;
    q.from = s.t;
    q.n = { ...s.players[ME].inv };
    q.at = c.find ? c.find(s) : null;
    return c;
  } // one that is cut short may come back
  return cue || null;
}
/** The button on the card: read that, enough of the basics, or away with this prompt. */
export function skip(s: CoachedWar): void {
  const q = s.coach;
  if (learning(s)) {
    if (!q.well) q.i = BASICS.length - 1;
    moveOn(s);
  } else if (q.now) {
    q.told[q.now] = s.t;
    q.now = null;
    beQuiet(s);
  }
}
/** The screen fills up as things are needed. */
export function screen(s: CoachedWar): Screen {
  const q = s.coach;
  const i = learning(s) ? q.i : BASICS.length;
  const more = i === BASICS.length && (s.day > 0 || q.now === 'raid' || q.told.raid !== undefined);
  return { all: i > 0, barracks: i > 2, powers: i > 3, date: i > 4, castle: more, wall: more };
}
/** How fast the war goes now: times. */
export const pace = (s: CoachedWar): number =>
  learning(s)
    ? 1
    : Math.min(PACE_OF_EARLY_DAYS[s.day] || 1, CUES.find((c) => c.id === s.coach.now)?.pace || 1);
