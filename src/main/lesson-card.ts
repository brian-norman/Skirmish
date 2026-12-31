// The card of the first war and of the practice map: what it says and for how long, and what it points out.
import type { SlipKind } from '../coach/types.ts';
import { $ } from './elements.ts';
import { learning, session, view } from './state.ts';
import type { CardOnScreen } from './types.ts';

export function endLearning() {
  learning.lesson = learning.coach = null;
  $('finger').hidden = true;
  $('lessonSkip').classList.remove('next');
  $('lesson').hidden = true;
  nudgeButtons();
}
// on: elements, or anything else to be passed over
export function nudgeButtons(...on: unknown[]) {
  for (const el of [...$('tray').children, $('allBtn')]) el.classList.toggle('nudge', on.includes(el));
}
// The card of the first war and the practice map (l: coach or lesson). An instruction goes as soon as it is followed, but words that only explain (plain) stay until there was time to read them.
export const PAUSED_TEXT = 'Paused. Open the menu under the clock and press play to carry on.';
const secondsToRead = (say: string) => 2 + 0.35 * say.split(' ').length; // seconds, with a moment to look at the map as well
export const isUnread = (l: CardOnScreen) => !!l.plain && l.had! < secondsToRead(l.said!); // `tell` sets all three
export const countReadingTime = (l: CardOnScreen) => {
  if (session.speed) l.had = (l.had || 0) + Math.min(0.1, view.now - (l.clock ?? view.now));
  l.clock = view.now;
};
// While a card asks for something the war stands still (waits), from when it is asked until the player gives an order, right or wrong. asks: undefined leaves it as it is.
export const setCard = (l: CardOnScreen, say: string, plain: boolean | number, asks: boolean | undefined) => {
  if (asks !== undefined) {
    l.waits = asks && (l.waits || !l.asked);
    l.asked = asks;
  }
  if (say !== l.said) {
    $('lessonText').textContent = l.said = say;
    l.plain = plain;
    l.had = 0;
  }
};
export const usesTouch = () => matchMedia('(pointer: coarse)').matches;
export const noteSlip = (k: SlipKind, why?: string) => {
  const l = learning.lesson || learning.coach;
  if (l) l.slip = { k, why, till: view.now + 9 };
};
