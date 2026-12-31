// What to say when something else happened than the learner meant.
import type { Card, LearnerView, SlipKind } from './types.ts';

/**
 * What to say when something else happened than the learner meant. Nothing means carry on as before. The practice map uses it too, so `card` is
 * one of either. `why`: what keeps a piece from standing there, for a `spot`.
 */
export function slip(
  kind: SlipKind,
  view: Pick<LearnerView, 'sel' | 'touch'>,
  card: Pick<Card, 'id' | 'tray' | 'all'>,
  why?: string,
): string {
  if (kind === 'spot') {
    const hasRing = card.tray === 'barracks' || card.tray === 'castle';
    return `${why}. ${hasRing ? 'Try the dotted ring.' : 'Try another place.'}`;
  }
  if (kind === 'off') return 'That is off the map. Tap somewhere on it.';
  // The others only matter to somebody who should pick up troops and has not.
  if (view.sel || !(card.all || card.id === 'gather')) return '';
  if (kind === 'free') return 'You let your troops go. Pick them up again, then click where they should go.';
  if (kind === 'tap') {
    return `Nearly! ${view.touch ? 'Keep your finger down' : 'Keep the button down'} beside your troops. A circle grows and picks up everyone inside it.`;
  }
  if (kind === 'drag' && card.id === 'gather') {
    return 'Dragging moves the map. To pick up troops, hold still beside them until the circle covers them.';
  }
  return '';
}
