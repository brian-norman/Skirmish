// How hard the missions are for this player.

// There is no difficulty to choose. `push` is how many the foe starts with and sends, how fast they train more and how sharp they are.
// Each mission has its own, so that the story gets harder step by step (tools/lab/missions.ts measures it), and `form`, how the player has been
// doing, moves it a little: every loss takes a step off the next try, every win puts half a step back or on top.

/** What share of its `push` a mission gains for each step of `form`. */
export const PUSH_PER_FORM = 0.08;

/** Losses count no further than this. */
const LOWEST_FORM = -3;
/** Nor do wins further than this. */
const HIGHEST_FORM = 1.5;

/** What a win adds to `form`, and what a loss takes off. */
const PER_WIN = 0.5;
const PER_LOSS = 1;

/** How the player has been doing, after one more mission won or lost. `now` is how it was, missing before the first. */
export const form = (now: number | undefined, won: boolean): number =>
  Math.max(LOWEST_FORM, Math.min(HIGHEST_FORM, (now || 0) + (won ? PER_WIN : -PER_LOSS)));
