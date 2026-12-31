// The card of the first war and of the practice map: how long it takes to read, and the dots that say how far one is. Knows nothing of the page.
import type { CardOnScreen } from './types.ts';

/** What the card says while the war is paused. */
export const PAUSED_TEXT = 'Paused. Open the menu under the clock and press play to carry on.';

/** A moment to look at the map as well, in seconds. */
const SECONDS_TO_LOOK = 2;
const SECONDS_PER_WORD = 0.35;

/** How long it takes to read this, with a moment to look at the map as well. */
export const secondsToRead = (text: string): number =>
  SECONDS_TO_LOOK + SECONDS_PER_WORD * text.split(' ').length;

/**
 * An instruction goes as soon as it is followed, but words that only explain (`plain`) stay until there was time to read them. Is this one of
 * those, and still up for that? `setCard` sets all three.
 */
export const isUnread = ({ plain, had = 0, said = '' }: CardOnScreen): boolean =>
  !!plain && had < secondsToRead(said);

/** A dot for each step, as HTML: those that are done, the one that is up, and the rest. `current` counts from 0. */
export const progressDots = (current: number, steps: number): string =>
  Array.from({ length: steps }, (_, step) => `<i class="${dotOf(step, current)}"></i>`).join('');

const dotOf = (step: number, current: number) => {
  if (step < current) return 'on';
  return step === current ? 'now' : '';
};
