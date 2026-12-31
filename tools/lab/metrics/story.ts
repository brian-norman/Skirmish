// The story of one war: who led when, and for how long anybody could still hope.
import { DAY, STEP, type OutlinedWar } from './records.ts';
import { winChances, type Weights } from './win-chances.ts';

/** The chance at which a war counts as decided. */
export const SURE = 0.8;
/** How far ahead of the last favourite somebody must be to become the new one. */
const CLEAR_LEAD = 0.1;
/** A winner who once had less than this share of an even chance came back. */
const COMEBACK = 0.5;
/** Below this share of an even chance there is no hope left. */
const HOPELESS = 0.2;

export interface Story {
  /** How often the favourite changed. */
  leads: number;
  /** The share of the war for which the winner was not sure of it. Null if nobody won. */
  doubt: number | null;
  /** The winner had been far behind, after the first day. Null if nobody won. */
  isComeback: boolean | null;
  /** For each full day, how far somebody's chance moved from dawn to dawn at most. */
  swings: number[];
  /** For each loser, the seconds they played on without hope. */
  hopeless: number[];
}

/** How often somebody new becomes the likeliest winner, by a clear lead. */
function countLeads(chances: number[][], players: number) {
  let favourite = -1;
  let leads = 0;
  for (const now of chances) {
    const top = now.indexOf(Math.max(...now));
    const toBeat = favourite < 0 ? 1 / players : now[favourite];
    if (top === favourite || !(now[top] >= toBeat + CLEAR_LEAD)) continue;
    if (favourite >= 0) leads++;
    favourite = top;
  }
  return leads;
}

/** The biggest move of any chance in each full day. */
function swingsOf(chances: number[][], samplesPerDay: number) {
  const swings: number[] = [];
  chances.forEach((now, i) => {
    if (!i || i % samplesPerDay !== 0) return;
    const before = chances[i - samplesPerDay];
    swings.push(Math.max(...now.map((chance, player) => Math.abs(chance - before[player]))));
  });
  return swings;
}

/** Tells the story of a war. */
export function tellStory(war: OutlinedWar, weights: Weights): Story {
  const { players, winner } = war;
  const chances = winChances(war, weights);
  const end = war.minutes * 60;
  const step = war.sampledEvery || STEP;

  let doubtUntil = 0;
  let lowest = 1;
  if (winner !== null) {
    chances.forEach((now, i) => {
      if (now[winner] < SURE) doubtUntil = Math.min(end, (i + 1) * step);
      if (i * step >= DAY) lowest = Math.min(lowest, now[winner] * players);
    });
  }

  const hopeless: number[] = [];
  for (let player = 0; player < players; player++) {
    if (player === winner) continue;
    const gone = war.outAt[player] ?? end;
    let last = Math.min(chances.length - 1, Math.floor(gone / step));
    while (last > 0 && chances[last][player] < HOPELESS / players) last--;
    hopeless.push(gone - Math.min(gone, (last + 1) * step));
  }

  return {
    leads: countLeads(chances, players),
    doubt: winner === null ? null : doubtUntil / end,
    isComeback: winner === null ? null : lowest < COMEBACK,
    swings: swingsOf(chances, DAY / step),
    hopeless,
  };
}
