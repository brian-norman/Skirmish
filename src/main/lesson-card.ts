// The card of the first war and of the practice map: what it says and for how long, and what it points out.
import * as Coach from '../coach.ts';
import type { Card, LearnerView, SlipKind } from '../coach/types.ts';
import type { Point } from '../sim/types.ts';
import { glideToShow } from './camera.ts';
import { $ } from './elements.ts';
import { camera, cameraMotion, learning, session, view } from './state.ts';
import type { CardOnScreen } from './types.ts';

export { isUnread, PAUSED_TEXT } from './card-words.ts';

/** The longest that one frame counts as time to read, in seconds. */
const LONGEST_FRAME = 0.1;
/** For how many seconds the card says what went wrong. */
const SLIP_SECONDS = 9;

/** Puts the card and the finger away, and forgets the coach and the lesson. */
export function endLearning() {
  learning.lesson = null;
  learning.coach = null;
  $('finger').hidden = true;
  $('lessonSkip').classList.remove('next');
  $('lesson').hidden = true;
  nudgeButtons();
}

/** Makes these buttons of the tray, or Select all, stand out, and no others. on: elements, or anything else to be passed over. */
export function nudgeButtons(...on: unknown[]) {
  for (const button of [...$('tray').children, $('allBtn')]) {
    button.classList.toggle('nudge', on.includes(button));
  }
}

/** Counts for how long the card could be read. Called every frame. A pause does not count. */
export const countReadingTime = (card: CardOnScreen) => {
  if (session.speed) {
    card.had = (card.had || 0) + Math.min(LONGEST_FRAME, view.now - (card.clock ?? view.now));
  }
  card.clock = view.now;
};

/**
 * Sets what the card says. While a card asks for something the war stands still (`waits`), from when it is asked until the player gives an
 * order, right or wrong. asks: undefined leaves it as it is.
 */
export const setCard = (
  card: CardOnScreen,
  say: string,
  plain: boolean | number,
  asks: boolean | undefined,
) => {
  if (asks !== undefined) {
    card.waits = asks && (card.waits || !card.asked);
    card.asked = asks;
  }
  if (say === card.said) return;
  card.said = say;
  $('lessonText').textContent = say;
  card.plain = plain;
  card.had = 0;
};

/** Has the camera glide to where all these places are in view. isAtOnce: it is there already, for a war that has just come on the screen. */
export function showPlaces(places: Point[], isAtOnce = false) {
  glideToShow(places);
  if (!isAtOnce) return;
  Object.assign(camera, cameraMotion.glideTo);
  cameraMotion.glideTo = null;
}

/** Whether a finger is the main way of pointing here, so the card says tap and not click. */
export const usesTouch = () => matchMedia('(pointer: coarse)').matches;

/**
 * Something else happened than the learner meant, so for a while the card says what went wrong. why: for a `spot`, why the piece cannot be
 * there.
 */
export const noteSlip = (kind: SlipKind, why?: string) => {
  const card = learning.lesson || learning.coach;
  if (card) card.slip = { k: kind, why, till: view.now + SLIP_SECONDS };
};

/** What went wrong a moment ago, in words. Empty when nothing did, or when it does not matter for what is asked. */
export const slipInWords = (
  { slip }: CardOnScreen,
  learner: LearnerView,
  asked: Pick<Card, 'id' | 'tray' | 'all'>,
): string => (slip && view.now < slip.till ? Coach.slip(slip.k, learner, asked, slip.why) : '');
