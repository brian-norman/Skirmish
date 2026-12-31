// The practice map (tutorial.ts) on the screen: its own little map, one tactic at a time.
import { Music } from '../music.ts';
import { LINES } from '../render.ts';
import type { State } from '../sim/types.ts';
import * as Lesson from '../tutorial.ts';
import { progressDots } from './card-words.ts';
import { playerColours } from './colours.ts';
import { $ } from './elements.ts';
import { emptyHand } from './empty-hand.ts';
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
import { lessonToResume } from './saves.ts';
import { hand, learning, session, view, viewport } from './state.ts';
import { prefs } from './storage.ts';
import { markNoteSeen } from './tips.ts';
import type { LessonOnScreen, SavedLesson } from './types.ts';
import { beginWar } from './war.ts';

/** Goes on with the practice map where it was left. */
function resumeLesson({ s, level, step: left }: SavedLesson) {
  Lesson.lay(s.h > s.w);
  beginWar(s, level);
  const { duel } = session.state;
  if (duel) {
    // play this round again: `last` is from a clock which may have restarted
    duel.last = 0;
    duel.t = 0;
  }
  openLesson(Lesson.STEPS.findIndex((step) => step.id === left));
  nextStep(true, true);
}

/** Lays out the practice map, at its first step. */
function beginLesson() {
  beginWar(Lesson.build(viewport.height > viewport.width, playerColours(prefs.color, 2)), 'easy');
  openLesson(0);
  nextStep(true);
}

/** Puts the card up in place of the tips. `nextStep` then goes on to this step. */
function openLesson(step: number) {
  learning.lesson = { i: step - 1 };
  $('hint').hidden = true;
  $('lesson').hidden = false;
}

/**
 * On to the next step, or off to the first. As in `updateLesson`, there is a `lesson`. jump: the camera is there at once. back: this step had
 * already begun, so the map stays as it is.
 */
export function nextStep(jump?: boolean, back?: boolean) {
  const { lesson } = learning;
  const { state } = session;
  if (!lesson) return;
  lesson.i++;
  const step = Lesson.STEPS[lesson.i];
  clearCard(lesson, step);
  if (!back) state.duel = null;
  view.duel = null;
  $('route').dataset.step = step.id;
  if (!jump) Music.accent('learn');
  emptyHand();
  if (step.all) view.sel = new Set();
  showProgress(lesson.i);
  if (!back) step.enter?.(state);
  const places = back ? placesInView(lesson.i, state) : step.view?.(state);
  if (places) showPlaces(places, jump);
}

/** The card has said nothing of this step yet. */
function clearCard(lesson: LessonOnScreen, step: Lesson.Step) {
  Object.assign(lesson, {
    slip: null,
    since: view.now,
    done: false,
    plain: false,
    asked: false,
    waits: false,
    halt: !!step.halt,
    said: '',
  } satisfies Partial<LessonOnScreen>);
}

/** Shows how far the lesson is, and the button that passes over a step. The last cannot be. */
function showProgress(at: number) {
  const steps = Lesson.STEPS.length;
  const route = $('route');
  route.innerHTML = progressDots(at, steps);
  route.hidden = false;
  $('lessonSkip').textContent = 'Skip step';
  $('lessonSkip').hidden = at === steps - 1;
  route.setAttribute('aria-label', `Tactics, step ${at + 1} of ${steps}`);
  route.setAttribute('role', 'img');
}

/** What the camera shows at this step. Some steps keep the view of the one before, and the first has one. */
const placesInView = (at: number, s: State) =>
  Lesson.STEPS.slice(0, at + 1)
    .reverse()
    .find((step) => step.view)
    ?.view?.(s);

/** Shows the step the learner is at, and sees whether it is done. Called every frame of the practice map. */
export function updateLesson(): void {
  const { lesson } = learning;
  const { state } = session;
  if (!lesson || !$('rules').hidden) return;
  const step = Lesson.STEPS[lesson.i];
  const learner = lookAtLearner(lesson);
  countReadingTime(lesson);
  if (!lesson.done && step.done(learner)) {
    lesson.done = true;
    for (const note of [step.note].flat()) markNoteSeen(note);
  }
  if (lesson.done) return finishStep(lesson);
  if (step.tick?.(state, learner) === 'roll') Music.touch('dice');
  view.duel = state.duel;
  Lesson.care(state, lesson.i);
  sayStep(lesson, step, learner);
  if (session.speed) lesson.halt &&= isUnread(lesson);
  nudgeButtons(
    step.tray && !hand.tool && !view.ghost && $(`t-${step.tray}`),
    step.all && !view.sel.size && !view.goal && view.marks?.length && $('allBtn'),
  );
}

/** What a step goes by. */
const lookAtLearner = (lesson: LessonOnScreen): Lesson.LessonView => ({
  s: session.state,
  sel: view.sel.size,
  busy: !!hand.press,
  touch: usesTouch(),
  foe: LINES[session.state.players[1].color].name,
  wait: view.now - (lesson.since ?? view.now),
  now: view.now,
  paused: !session.speed,
});

/** The step is done, but the next one waits until this one's last words are read, or for the button. */
function finishStep(lesson: LessonOnScreen): void {
  if (!isUnread(lesson)) {
    nextStep();
    return updateLesson();
  }
  if ($('lessonSkip').textContent !== 'Next') $('lessonSkip').textContent = 'Next';
  view.marks = [];
  nudgeButtons();
  Lesson.care(session.state, lesson.i);
}

/** Sets the words of the card and the marks on the map, unless what it said before is still to be read. */
function sayStep(lesson: LessonOnScreen, step: Lesson.Step, learner: Lesson.LessonView) {
  const isRunning = session.speed > 0;
  const slip = slipInWords(lesson, learner, step);
  if (isRunning && !slip && isUnread(lesson)) return;
  view.marks = step.mark ? step.mark(learner) : [];
  if (!isRunning) return setCard(lesson, PAUSED_TEXT, false, undefined);
  if (slip) return setCard(lesson, slip, false, undefined);
  const asks = view.marks.length > 0;
  setCard(lesson, step.say(learner), !asks, asks);
}

/** The button on the card: passes over the step, or goes on from one that is done. */
export function pressLessonButton() {
  const { lesson } = learning;
  if (!lesson) return;
  if (!lesson.done) Lesson.STEPS[lesson.i].skip?.(session.state);
  nextStep();
  updateLesson();
}

/** Connects its two buttons in the menu. */
export function wirePractice() {
  $('learn').onclick = () => {
    const saved = lessonToResume();
    if (saved) resumeLesson(saved);
    else beginLesson();
  };
  $('relearn').onclick = beginLesson;
}
