// The practice map (tutorial.ts) on the screen: its own little map, one tactic at a time.
import * as Coach from '../coach.ts';
import { Music } from '../music.ts';
import { LINES } from '../render.ts';
import * as Lesson from '../tutorial.ts';
import { glideToShow } from './camera.ts';
import { playerColours } from './colours.ts';
import { $ } from './elements.ts';
import { PAUSED_TEXT, nudgeButtons, countReadingTime, setCard, usesTouch, isUnread } from './lesson-card.ts';
import { lessonToResume } from './saves.ts';
import { camera, cameraMotion, hand, learning, session, view, viewport } from './state.ts';
import { prefs } from './storage.ts';
import { markNoteSeen } from './tips.ts';
import type { SavedLesson } from './types.ts';
import { beginWar } from './war.ts';

/** Goes on with the practice map where it was left. */
function resumeLesson(o: SavedLesson) {
  Lesson.lay(o.s.h > o.s.w);
  beginWar(o.s, o.level);
  if (session.state.duel) session.state.duel.t = session.state.duel.last = 0; // play this round again: `last` is from a clock which may have restarted
  learning.lesson = { i: Lesson.STEPS.findIndex((q) => q.id === o.step) - 1 };
  $('hint').hidden = true;
  $('lesson').hidden = false;
  nextStep(true, true);
}

/** Lays out the practice map, at its first step. */
function beginLesson() {
  beginWar(Lesson.build(viewport.height > viewport.width, playerColours(prefs.color, 2)), 'easy');
  learning.lesson = { i: -1 };
  $('hint').hidden = true;
  $('lesson').hidden = false;
  nextStep(true);
}

/**
 * On to the next step, or off to the first. As in `updateLesson`, there is a `lesson`. jump: the camera is there at once. back: this step had
 * already begun, so the map stays as it is.
 */
export function nextStep(jump?: boolean, back?: boolean) {
  // back: this step had already begun, so leave the map as it is
  const st = Lesson.STEPS[++learning.lesson!.i];
  const at = learning.lesson!.i;
  const of = Lesson.STEPS.length;
  learning.lesson!.slip = null;
  learning.lesson!.since = view.now;
  learning.lesson!.done = learning.lesson!.plain = learning.lesson!.asked = learning.lesson!.waits = false;
  learning.lesson!.halt = !!st.halt;
  if (!back) session.state.duel = null;
  view.duel = null;
  $('route').dataset.step = st.id;
  if (!jump) Music.accent('learn');
  hand.tool = null;
  hand.press = null;
  view.gather = view.ghost = null;
  learning.lesson!.said = '';
  if (st.all) view.sel = new Set();
  $('route').innerHTML = Array.from(
    { length: of },
    (_, i) => `<i class="${i < at ? 'on' : i === at ? 'now' : ''}"></i>`,
  ).join('');
  $('route').hidden = false;
  $('lessonSkip').textContent = 'Skip step';
  $('lessonSkip').hidden = at === of - 1;
  $('route').setAttribute('aria-label', `Tactics, step ${at + 1} of ${of}`);
  $('route').setAttribute('role', 'img');
  if (!back) st.enter?.(session.state);
  const from = back
    ? Lesson.STEPS.slice(0, learning.lesson!.i + 1)
        .reverse()
        .find((q) => q.view)! // the first has one
    : st; // some steps keep the view of the one before
  if (from.view) {
    glideToShow(from.view(session.state));
    if (jump) {
      Object.assign(camera, cameraMotion.glideTo);
      cameraMotion.glideTo = null;
    }
  }
}

/** Shows the step the learner is at, and sees whether it is done. Called every frame of the practice map. */
export function updateLesson() {
  if (!$('rules').hidden) return;
  const st = Lesson.STEPS[learning.lesson!.i];
  const e: Lesson.LessonView = {
    s: session.state,
    sel: view.sel.size,
    busy: !!hand.press,
    touch: usesTouch(),
    foe: LINES[session.state.players[1].color].name,
    wait: view.now - learning.lesson!.since!, // `nextStep` has set it
    now: view.now,
    paused: !session.speed,
  };
  countReadingTime(learning.lesson!);
  if (!learning.lesson!.done && st.done(e)) {
    learning.lesson!.done = true;
    [st.note].flat().forEach(markNoteSeen);
  }
  if (learning.lesson!.done) {
    // the next step waits until this one's last words are read, or for the button
    if (!isUnread(learning.lesson!)) {
      nextStep();
      return updateLesson();
    }
    if ($('lessonSkip').textContent !== 'Next') $('lessonSkip').textContent = 'Next';
    view.marks = [];
    nudgeButtons();
    Lesson.care(session.state, learning.lesson!.i);
    return;
  }
  if (st.tick?.(session.state, e) === 'roll') Music.touch('dice');
  view.duel = session.state.duel;
  Lesson.care(session.state, learning.lesson!.i);
  const oops =
    learning.lesson!.slip &&
    view.now < learning.lesson!.slip.till &&
    Coach.slip(learning.lesson!.slip.k, e, st, learning.lesson!.slip.why);
  if (!session.speed || oops || !isUnread(learning.lesson!)) {
    view.marks = st.mark ? st.mark(e) : [];
    const asks = view.marks!.length > 0;
    setCard(
      learning.lesson!,
      session.speed ? oops || st.say(e) : PAUSED_TEXT,
      session.speed && !oops && !asks,
      session.speed && !oops ? asks : undefined,
    );
  }
  if (session.speed) learning.lesson!.halt &&= isUnread(learning.lesson!);
  nudgeButtons(
    st.tray && !hand.tool && !view.ghost && $(`t-${st.tray}`),
    st.all && !view.sel.size && !view.goal && view.marks!.length && $('allBtn'),
  );
}

/** Connects its two buttons in the menu. */
export function wirePractice() {
  $('learn').onclick = () => {
    const o = lessonToResume();
    if (o) resumeLesson(o);
    else beginLesson();
  };
  $('relearn').onclick = beginLesson;
}
