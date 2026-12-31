// The slow duel that shows how dice work.
import type { Point, ShowDuel, State } from '../sim/types.ts';
import type { LessonView } from './types.ts';

// Two troops walk up to each other on the map and roll, slowly and by themselves: a learner who had to tap here would think every battle needs it.
// Nothing here touches the war: render.ts draws s.duel, and `t` is the seconds into this round. Rounds are fixed, [our dice, their dice], so that each
// shows what it is meant to. On a hill, `up` says who stands at the top in each round.
export const MEET = 1.4;
export const WAIT = 8.2;
export const ROLL = 0.9;
export const SHOW = 9; // they have met, they roll, how long that takes, and how long the outcome stays: both waits leave time to read the card (toRead in main.ts)
export const startDuel = (s: State, at: Point, rounds: ShowDuel['rounds'], up: number[]) => {
  s.duel = { x: at[0], y: at[1], rounds, up, n: 0, t: 0, last: 0, over: false };
};
export const runDuel = (s: State, e: LessonView) => {
  const d = s.duel!; // `face` started it
  const was = d.t;
  if (d.last && !e.paused) d.t += Math.min(0.1, e.now - d.last);
  d.last = e.now;
  if (d.t > WAIT + ROLL + SHOW) {
    if (d.n + 1 < d.rounds.length) {
      d.n++;
      d.t = 0;
    } else d.over = true;
  }
  return was < WAIT && d.t >= WAIT ? 'roll' : false;
};

export const duelPhase = (e: LessonView) => (e.s.duel!.t < WAIT + ROLL ? 'wait' : 'shown');
