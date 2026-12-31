// The first war (coach.ts) on the screen: a real one, with a coach.
import * as Coach from '../coach.ts';
import { Music } from '../music.ts';
import { LINES } from '../render.ts';
import type { Mark } from '../render/types.ts';
import type { CoachedWar, Point } from '../sim/types.ts';
import { cardRoomAtSide, glideToShow } from './camera.ts';
import { progressDots } from './card-words.ts';
import { isCoachedWar } from './coached-war.ts';
import { playerColours } from './colours.ts';
import { $ } from './elements.ts';
import { fingerAt } from './finger.ts';
import type { FingerMove } from './finger.ts';
import {
  countReadingTime,
  isUnread,
  nudgeButtons,
  PAUSED_TEXT,
  setCard,
  showPlaces,
  slipInWords,
  usesTouch,
} from './lesson-card.ts';
import { showNews } from './news.ts';
import { pressLessonButton } from './practice.ts';
import { camera, cameraMotion, hand, learning, session, view, viewport } from './state.ts';
import { FIRST_WAR_KEY, PREFS_KEY, prefs, store } from './storage.ts';
import { markNoteSeen, showHint } from './tips.ts';
import type { CoachOnScreen } from './types.ts';
import { beginWar, countWar, resumeWar, randomSeed } from './war.ts';

// How much of the screen is taken, in pixels. Whatever is in it is out of sight.
/** At the sides. */
const EDGE = 20;
/** At the top, by the clock, unless the card is at the side. */
const CLOCK_ROOM = 90;
/** At the bottom, by the tray and the button above it, when the card is at the side. */
const TRAY_ROOM = 172;
/** Between the card and what is above it. */
const ABOVE_CARD = 12;

/** The camera shows this much of the map on every side of a place, when it is asked to show it. */
const AROUND_MARK = 160;

/** After so many seconds without a move of their own, the finger helps the learner: in the basics, and later. */
const FINGER_WAITS_IN_BASICS = 1;
const FINGER_WAITS_LATER = 5;

/** `prefs.learnt` after the basics. */
const LEARNT_BASICS = 1;
/** The basics have shown what the tips before this one say. */
const TIP_AFTER_BASICS = 4;

/** Begins the first war. again: after a loss, straight to the war, as they know how to move troops by now. */
export function beginFirstWar(again = false) {
  beginWar(
    Coach.build({
      portrait: viewport.height > viewport.width,
      colors: playerColours(prefs.color, 2),
      seed: randomSeed(),
      again,
    }),
    'easy',
  );
  countWar('first');
  updateCoach(true);
}

// ---- the card -------------------------------------------------------------------------

/**
 * Shows what the coach has to say now, and points at it. Called every frame of the first war, so there is a `coach`, and `state.coach` with
 * it. jump: the war has just come on the screen, so without a sound, and the camera is there at once.
 */
export function updateCoach(jump?: boolean) {
  const { coach } = learning;
  const { state } = session;
  if (!coach || !isCoachedWar(state)) return;
  if (!$('dawn').hidden || !$('rules').hidden || session.endShown) return;
  countReadingTime(coach);
  const learner = lookAtLearner(state, coach);
  const card = Coach.next(state, learner);
  const isBasic = Coach.learning(state);
  if (card?.id !== coach.on) bringUpCard(state, coach, card, isBasic, !!jump);
  if (!card) {
    view.marks = [];
    $('finger').hidden = true;
    nudgeButtons();
    return;
  }
  sayCard(coach, card, learner);
  const marks = view.marks ?? [];
  coach.far = !isBasic && !card.next && marks.length > 0 && isOutOfSight(marks[0]);
  if (coach.far && card.look && !coach.shown && !hand.press && !view.sel.size) {
    coach.shown = true;
    showMarks();
  }
  updateButtons(card, buttonOf(card, isBasic, coach.far));
  pointFinger(coach, card, isBasic);
}

/** What the coach goes by. What this says of the card is about the one that was up until now. */
const lookAtLearner = (s: CoachedWar, coach: CoachOnScreen): Coach.CoachView => ({
  s,
  sel: view.sel.size,
  unread: isUnread(coach),
  busy: !!hand.press || !!view.ghost,
  looked: !!coach.looked,
  touch: usesTouch(),
  foe: LINES[s.players[1].color].name,
  wait: view.now - (coach.since ?? view.now),
});

/** There is something new to say, or nothing any more: puts the card up without its words yet, or away. */
function bringUpCard(
  s: CoachedWar,
  coach: CoachOnScreen,
  card: Coach.Card | null,
  isBasic: boolean,
  jump: boolean,
) {
  Object.assign(coach, {
    on: card?.id,
    said: '',
    plain: false,
    asked: false,
    waits: false,
    since: view.now,
    looked: false,
    way: 0,
    slip: null,
    shown: null,
  } satisfies Partial<CoachOnScreen>);
  $('lesson').hidden = !card;
  $('route').dataset.step = card?.id || '';
  if (card) {
    if (!jump) Music.accent('learn');
    markNoteSeen(card.note);
    showProgress(s, isBasic);
    if (card.view) showPlaces(card.view(s), jump);
  }
  showHint();
}

/** Shows how far the basics are, and nothing after them. */
function showProgress(s: CoachedWar, isBasic: boolean) {
  const route = $('route');
  const steps = Coach.BASICS.length;
  route.innerHTML = isBasic ? progressDots(s.coach.i, steps) : '';
  route.hidden = !isBasic;
  if (!isBasic) return;
  route.setAttribute('role', 'img');
  route.setAttribute('aria-label', `Basics, step ${s.coach.i + 1} of ${steps}`);
}

/** Sets the words of the card and the marks on the map, unless what it said before is still to be read. */
function sayCard(coach: CoachOnScreen, card: Coach.Card, learner: Coach.CoachView) {
  const isRunning = session.speed > 0;
  const slip = slipInWords(coach, learner, card);
  if (isRunning && !slip && isUnread(coach)) return;
  view.marks = card.mark ? card.mark(learner) : [];
  if (!isRunning) return setCard(coach, PAUSED_TEXT, false, undefined);
  if (slip) return setCard(coach, slip, false, undefined);
  const asks = view.marks.length > 0 || !!card.tray || !!card.still || !!card.next;
  setCard(coach, card.say(learner), !asks && !card.now, asks);
}

/** What the button on the card says. isFar: what it points at is off the screen. */
function buttonOf(card: Coach.Card, isBasic: boolean, isFar: boolean) {
  if (card.next) return 'Next';
  if (isBasic) return 'Skip the basics';
  return isFar ? 'Show me' : 'Got it';
}

/** Sets the button on the card, and makes those stand out that are to be pressed now. */
function updateButtons(card: Coach.Card, label: string) {
  const button = $('lessonSkip');
  if (button.textContent !== label) button.textContent = label;
  button.classList.toggle('next', !!card.next);
  nudgeButtons(
    card.tray && !hand.tool && !view.ghost && $(`t-${card.tray}`),
    isSelectAllNext(card) && view.marks?.length && $('allBtn'),
    card.next && button,
  );
}

/** Whether to press Select all first: nobody is picked up, or on their way. */
const isSelectAllNext = (card: Coach.Card) => !!card.all && !view.sel.size && !view.goal;

// ---- what it points at --------------------------------------------------------------------

/** From a place on the map to one on the screen. */
const toScreen = ([x, y]: Point): Point => [
  (x - camera.x) * camera.z + viewport.width / 2,
  (y - camera.y) * camera.z + viewport.height / 2,
];

/** The place that a mark is about, or the two ends of a line. */
const placesOf = (mark: Mark): Point[] => (mark.at ? [mark.at] : mark.line);

/** Is this mark off the screen, or behind the card and the buttons? */
const isOutOfSight = (mark: Mark) => {
  const cardRoom = cardRoomAtSide();
  const top = cardRoom ? EDGE : CLOCK_ROOM;
  const foot = cardRoom ? viewport.height - TRAY_ROOM : $('lesson').getBoundingClientRect().top - ABOVE_CARD;
  return placesOf(mark)
    .map(toScreen)
    .some(([x, y]) => x < cardRoom + EDGE || x > viewport.width - EDGE || y < top || y > foot);
};

/** Moves the camera to what the coach points at. */
const showMarks = () => {
  cameraMotion.fling = null;
  const places = (view.marks ?? []).flatMap(placesOf);
  glideToShow(
    places.flatMap(([x, y]): Point[] => [
      [x - AROUND_MARK, y - AROUND_MARK],
      [x + AROUND_MARK, y + AROUND_MARK],
    ]),
  );
};

/**
 * A finger shows the next move, over and over, until the learner makes one of their own: at once in the basics, afterwards only to somebody
 * who has not moved for a while.
 */
function pointFinger(coach: CoachOnScreen, card: Coach.Card, isBasic: boolean) {
  const secondsStill = view.now - Math.max(coach.since ?? 0, coach.touched || 0);
  if (hand.press || view.ghost || cameraMotion.glideTo || !session.speed) coach.touched = view.now;
  const isHelpful = secondsStill > (isBasic ? FINGER_WAITS_IN_BASICS : FINGER_WAITS_LATER);
  const move = !card.next && !coach.far && isHelpful ? nextMove(card) : null;
  const finger = $('finger');
  finger.hidden = !move;
  if (!move) return;
  const { x, y, isDown } = fingerAt(move, view.now, !!view.calm);
  finger.classList.toggle('down', isDown);
  finger.style.transform = `translate(${x}px,${y}px)`;
}

/** What the finger acts out: moving the map, dragging a piece or a line, or a tap. Null when the learner has nothing to do now. */
function nextMove(card: Coach.Card): FingerMove | null {
  const { width, height } = viewport;
  const mark = view.marks?.[0];
  if (card.hand === 'pan') {
    return { from: [width * 0.65, height * 0.35], to: [width * 0.35, height * 0.42], isLong: true };
  }
  const press = (place: Point): FingerMove => ({ from: place, to: place, isLong: card.hand === 'hold' });
  if (card.tray && hand.tool !== card.tray) {
    const piece = middleOf($(`t-${card.tray}`));
    return mark?.at ? { from: piece, to: toScreen(mark.at), isLong: true } : press(piece);
  }
  if (!mark) return null;
  if (mark.line) {
    const [from, to] = mark.line.map(toScreen);
    return { from, to, isLong: true };
  }
  if (isSelectAllNext(card)) return press(middleOf($('allBtn')));
  return view.goal ? null : press(toScreen(mark.at));
}

/** The middle of an element, on the screen. */
function middleOf(element: Element): Point {
  const box = element.getBoundingClientRect();
  return [box.x + box.width / 2, box.y + box.height / 2];
}

// ---- its buttons ------------------------------------------------------------------------------

/** Enough to play with: from here on it is a war like any other. told: the last card said how to win. */
function finishBasics(s: CoachedWar, told: boolean) {
  prefs.learnt = Math.max(prefs.learnt, LEARNT_BASICS);
  prefs.tips = Math.max(prefs.tips, TIP_AFTER_BASICS);
  store.set(PREFS_KEY, prefs);
  const [first] = Coach.BASICS;
  if (first.view) glideToShow(first.view(s));
  if (told) return;
  showNews(`Build an army, then take ${LINES[s.players[1].color].name}'s base to win`, -1, true);
  Music.accent('win');
}

/** The learner has read the card, or waves it away. During the basics that may be the end of them. */
function skipCard(s: CoachedWar) {
  const wasBasic = Coach.learning(s);
  const told = s.coach.well;
  Coach.skip(s);
  if (wasBasic && !Coach.learning(s)) finishBasics(s, told);
}

/** Connects its button in the menu, and the one on the card, which the practice map shares. */
export function wireFirstWar() {
  $('firstBtn').onclick = () => {
    const saved = store.get(FIRST_WAR_KEY);
    if (!saved) return beginFirstWar();
    resumeWar(saved);
    updateCoach(true);
  };
  $('lessonSkip').onclick = () => {
    if (learning.lesson) pressLessonButton();
    else if (learning.coach?.far) showMarks();
    else if (isCoachedWar(session.state)) skipCard(session.state);
  };
}
