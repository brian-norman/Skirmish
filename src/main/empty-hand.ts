// Putting down what is in hand and forgetting what the fingers were doing, because something has come up in front of the map.
import { hand, view } from './state.ts';

/** Forgets the finger that is down and what it was doing. A piece stays in hand. */
export function forgetFinger() {
  hand.press = null;
  view.gather = null;
  view.ghost = null;
}

/** Puts back the piece in hand, too. */
export function emptyHand() {
  hand.tool = null;
  forgetFinger();
}

/** Forgets every finger and key that is down: where they come up, the map does not hear of it. A piece stays in hand. */
export function forgetAllThatIsDown() {
  forgetFinger();
  hand.fingers.clear();
  hand.pinch = null;
  hand.panKeysDown.clear();
}
