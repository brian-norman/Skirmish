// The slow duel that shows how dice work.
//
// Two troops walk up to each other on the map and roll, slowly and by themselves: a learner who had to tap here would think every battle needs it.
// Nothing here touches the war: render.ts draws `s.duel`, and its `t` is the seconds into this round. Rounds are fixed, [our dice, their dice], so
// that each shows what it is meant to. On a hill, `up` says who stands at the top in each round.
import type { Point, ShowDuel, State } from '../sim/types.ts';
import type { LessonView } from './types.ts';

// In seconds of a round. Both waits, until they roll and after it, leave time to read the card (`secondsToRead` in main/card-words.ts).
/** They have met. */
export const MEET = 1.4;
/** They roll. */
export const WAIT = 8.2;
/** How long that takes. */
export const ROLL = 0.9;
/** How long the outcome stays. */
export const SHOW = 9;

/** The longest that a frame can count for, so that nothing is missed when the page has been away. */
const LONGEST_FRAME = 0.1;

/** Begins a duel in the middle of (x, y) that goes through these rounds, one after the other. `up`: for each, who stands higher, 0 we or 1 they. */
export function startDuel(s: State, [x, y]: Point, rounds: ShowDuel['rounds'], up: number[]) {
  s.duel = { x, y, rounds, up, n: 0, t: 0, last: 0, over: false };
}

/** The duel that is on: there is one from `startDuel` until the step is over. */
export const duelOf = (s: State): ShowDuel => s.duel!;

/** Whether the dice of this round have landed. */
export const haveDiceLanded = (s: State) => duelOf(s).t >= WAIT + ROLL;

/** Moves the duel on by the page's clock, each frame. Says `roll` when the dice are thrown. */
export function runDuel(s: State, view: LessonView): 'roll' | false {
  const duel = duelOf(s);
  const before = duel.t;
  if (duel.last && !view.paused) duel.t += Math.min(LONGEST_FRAME, view.now - duel.last);
  duel.last = view.now;
  if (duel.t > WAIT + ROLL + SHOW) {
    if (duel.n + 1 < duel.rounds.length) {
      duel.n++;
      duel.t = 0;
    } else {
      duel.over = true;
    }
  }
  return before < WAIT && duel.t >= WAIT ? 'roll' : false;
}
