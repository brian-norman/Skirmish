// What to say when something else happened than the learner meant.
import type { Card, LearnerView, SlipKind } from './types.ts';

/**
 * What to say when something else happened than the learner meant. Nothing means carry on as before. The practice map uses it too, so `st` is a
 * card of either. `why`: what keeps a piece from standing there, for a `spot`.
 */
function slip(
  k: SlipKind,
  e: Pick<LearnerView, 'sel' | 'touch'>,
  st: Pick<Card, 'id' | 'tray' | 'all'>,
  why?: string,
): string {
  if (k === 'spot') {
    return `${why}. ${st.tray === 'barracks' || st.tray === 'castle' ? 'Try the dotted ring.' : 'Try another place.'}`;
  }
  if (k === 'off') return 'That is off the map. Tap somewhere on it.';
  if (e.sel || !(st.all || st.id === 'gather')) return '';
  if (k === 'free') return 'You let your troops go. Pick them up again, then click where they should go.';
  if (k === 'tap') {
    return `Nearly! ${e.touch ? 'Keep your finger down' : 'Keep the button down'} beside your troops. A circle grows and picks up everyone inside it.`;
  }
  if (k === 'drag' && st.id === 'gather') {
    return 'Dragging moves the map. To pick up troops, hold still beside them until the circle covers them.';
  }
  return '';
}

export { slip };
