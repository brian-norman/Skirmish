// Nothing is in hand any more, because something has come up in front of the map.
import { hand, view } from './state.ts';

/** Puts back the piece in hand, and forgets the finger that is down and what it was doing. */
export function emptyHand() {
  hand.tool = null;
  hand.press = null;
  view.gather = null;
  view.ghost = null;
}
