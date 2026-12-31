// The finger that acts out the next move for a learner, over and over: where it is at a moment. Knows nothing of the page.
import type { Point } from '../sim/types.ts';

/** From where to where on the screen the finger moves. */
export interface FingerMove {
  from: Point;
  to: Point;
  /** It stays down for longer than a tap: to hold, or to drag. */
  isLong: boolean;
}

/** How many times a second it does its move. */
const MOVES_PER_SECOND = 0.4;
// When things happen in a move, as shares of it: it comes down, sets out, arrives, and comes up again.
const DOWN_AT = 0.12;
const LEAVES_AT = 0.25;
const TRAVELS_FOR = 0.5;
const UP_AFTER_TAP = 0.4;
const UP_AFTER_LONG = 0.82;
/** With reduced motion it stands still at this moment: down, where the move begins. */
const STILL_AT = 0.2;
/** How far above the place it is while it is up, in pixels. */
const LIFTED = 10;

/** Where the finger is, and whether it is down. now: seconds on the page's clock. */
export function fingerAt({ from, to, isLong }: FingerMove, now: number, isCalm: boolean) {
  const moment = isCalm ? STILL_AT : (now * MOVES_PER_SECOND) % 1;
  const travelled = Math.max(0, Math.min(1, (moment - LEAVES_AT) / TRAVELS_FOR));
  const eased = travelled * travelled * (3 - 2 * travelled);
  const isDown = moment > DOWN_AT && moment < (isLong ? UP_AFTER_LONG : UP_AFTER_TAP);
  return {
    isDown,
    x: from[0] + (to[0] - from[0]) * eased,
    y: from[1] + (to[1] - from[1]) * eased + (isDown ? 0 : LIFTED),
  };
}
