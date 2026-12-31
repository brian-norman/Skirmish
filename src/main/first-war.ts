// The first war (coach.ts) on the screen: a real one, with a coach.
import * as Coach from '../coach.ts';
import { Music } from '../music.ts';
import { LINES } from '../render.ts';
import type { Mark } from '../render/types.ts';
import type { CoachedWar, Point } from '../sim/types.ts';
import * as Lesson from '../tutorial.ts';
import { cardRoomAtSide, glideToShow } from './camera.ts';
import { playerColours } from './colours.ts';
import { $ } from './elements.ts';
import { PAUSED_TEXT, nudgeButtons, countReadingTime, setCard, usesTouch, isUnread } from './lesson-card.ts';
import { showNews } from './news.ts';
import { nextStep, updateLesson } from './practice.ts';
import { camera, cameraMotion, hand, learning, session, view, viewport } from './state.ts';
import { FIRST_WAR_KEY, PREFS_KEY, prefs, store } from './storage.ts';
import { markNoteSeen, showHint } from './tips.ts';
import { beginWar, countWar, resumeWar, randomSeed } from './war.ts';

/** Begins the first war. again: after a loss, straight to the war, as they know how to move troops by now. */
export function beginFirstWar(again = false) {
  // after a loss, straight to the war: they know how to move troops by now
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

/** Is this mark off the screen, or behind the card and the buttons? */
const isOutOfSight = (q: Mark) => {
  const pts = q.at ? [q.at] : q.line;
  const left = cardRoomAtSide();
  const foot = left ? viewport.height - 172 : $('lesson').getBoundingClientRect().top - 12;
  return pts.some(([x, y]) => {
    const X = (x - camera.x) * camera.z + viewport.width / 2;
    const Y = (y - camera.y) * camera.z + viewport.height / 2;
    return X < left + 20 || X > viewport.width - 20 || Y < (left ? 20 : 90) || Y > foot;
  });
};

/**
 * Shows what the coach has to say now, and points at it. Called every frame of the first war, so there is a `coach`, and `state.coach` with
 * it. jump: the war has just come on the screen, so without a sound, and the camera is there at once.
 */
export function updateCoach(jump?: boolean) {
  if (!$('dawn').hidden || !$('rules').hidden || session.endShown) return;
  countReadingTime(learning.coach!);
  const foe = LINES[session.state.players[1].color].name;
  const e: Coach.CoachView = {
    s: session.state as CoachedWar,
    sel: view.sel.size,
    unread: isUnread(learning.coach!),
    busy: !!hand.press || !!view.ghost,
    looked: learning.coach!.looked!, // set below, as soon as there is a card
    touch: usesTouch(),
    foe,
    wait: view.now - learning.coach!.since!, // likewise
  };
  const st = Coach.next(session.state as CoachedWar, e);
  const basic = Coach.learning(session.state);
  if (st?.id !== learning.coach!.on) {
    // something new to say, or nothing any more
    learning.coach!.on = st?.id;
    learning.coach!.said = '';
    learning.coach!.plain = learning.coach!.asked = learning.coach!.waits = false;
    learning.coach!.since = view.now;
    learning.coach!.looked = false;
    learning.coach!.way = 0;
    learning.coach!.slip = learning.coach!.shown = null;
    $('lesson').hidden = !st;
    $('route').dataset.step = st?.id || '';
    if (st) {
      if (!jump) Music.accent('learn');
      if (st.note) markNoteSeen(st.note);
      $('route').innerHTML = basic
        ? Coach.BASICS.map(
            (_, i) =>
              `<i class="${i < session.state.coach!.i ? 'on' : i === session.state.coach!.i ? 'now' : ''}"></i>`,
          ).join('')
        : '';
      $('route').hidden = !basic;
      if (basic) {
        $('route').setAttribute('role', 'img');
        $('route').setAttribute(
          'aria-label',
          `Basics, step ${session.state.coach!.i + 1} of ${Coach.BASICS.length}`,
        );
      }
      if (st.view) {
        glideToShow(st.view(session.state as CoachedWar));
        if (jump) {
          Object.assign(camera, cameraMotion.glideTo);
          cameraMotion.glideTo = null;
        }
      }
    }
    showHint();
  }
  if (!st) {
    view.marks = [];
    $('finger').hidden = true;
    nudgeButtons();
    return;
  }
  const oops =
    learning.coach!.slip &&
    view.now < learning.coach!.slip.till &&
    Coach.slip(learning.coach!.slip.k, e, st, learning.coach!.slip.why);
  if (!session.speed || oops || !isUnread(learning.coach!)) {
    view.marks = st.mark ? st.mark(e) : [];
    const asks = view.marks!.length > 0 || !!st.tray || !!st.still || !!st.next;
    setCard(
      learning.coach!,
      session.speed ? oops || st.say(e) : PAUSED_TEXT,
      session.speed && !oops && !asks && !st.now,
      session.speed && !oops ? asks : undefined,
    );
  }
  learning.coach!.far = !basic && !st.next && view.marks!.length > 0 && isOutOfSight(view.marks![0]);
  if (learning.coach!.far && st.look && !learning.coach!.shown && !hand.press && !view.sel.size) {
    learning.coach!.shown = true;
    showMarks();
  }
  const b = st.next ? 'Next' : basic ? 'Skip the basics' : learning.coach!.far ? 'Show me' : 'Got it';
  if ($('lessonSkip').textContent !== b) $('lessonSkip').textContent = b;
  $('lessonSkip').classList.toggle('next', !!st.next);
  nudgeButtons(
    st.tray && !hand.tool && !view.ghost && $(`t-${st.tray}`),
    st.all && !view.sel.size && !view.goal && view.marks!.length && $('allBtn'),
    st.next && $('lessonSkip'),
  );
  pointFinger(st, basic);
}

/**
 * A finger shows the next move, over and over, until the learner makes one of their own: at once in the basics, afterwards only to somebody
 * who has not moved for a while.
 */
function pointFinger(st: Coach.Card, basic: boolean) {
  const f = $('finger');
  const since = view.now - Math.max(learning.coach!.since!, learning.coach!.touched || 0);
  const m = view.marks![0];
  const mid = (el: Element): Point => {
    const r = el.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  const on = ([x, y]: Point): Point => [
    (x - camera.x) * camera.z + viewport.width / 2,
    (y - camera.y) * camera.z + viewport.height / 2,
  ];
  if (hand.press || view.ghost || cameraMotion.glideTo || !session.speed) learning.coach!.touched = view.now;
  let from: Point | null = null;
  let to: Point | null = null;
  if (!st.next && !learning.coach!.far && since > (basic ? 1 : 5)) {
    if (st.hand === 'pan') {
      from = [viewport.width * 0.65, viewport.height * 0.35];
      to = [viewport.width * 0.35, viewport.height * 0.42];
    } else if (st.tray && hand.tool !== st.tray) {
      from = mid($(`t-${st.tray}`));
      to = m?.at ? on(m.at) : from;
    } else if (m?.line) [from, to] = m.line.map(on);
    else if (m) {
      from = to = st.all && !view.sel.size && !view.goal ? mid($('allBtn')) : view.goal ? null : on(m.at);
    }
  }
  f.hidden = !from || !to;
  if (f.hidden) return;
  const u = view.calm ? 0.2 : (view.now * 0.4) % 1;
  const k = Math.max(0, Math.min(1, (u - 0.25) / 0.5));
  const q = k * k * (3 - 2 * k);
  const down = u > 0.12 && u < (st.hand === 'hold' || from !== to ? 0.82 : 0.4);
  const up = down ? 0 : 10;
  f.classList.toggle('down', down);
  f.style.transform = `translate(${from![0] + (to![0] - from![0]) * q}px,${from![1] + (to![1] - from![1]) * q + up}px)`; // hidden without either
}

/** Moves the camera to what the coach points at. */
const showMarks = () => {
  cameraMotion.fling = null;
  glideToShow(
    view.marks!.flatMap((m) =>
      (m.line || [m.at]).flatMap(([x, y]): Point[] => [
        [x - 160, y - 160],
        [x + 160, y + 160],
      ]),
    ),
  );
};

/** Enough to play with: from here on it is a war like any other. told: the last card said how to win. */
function finishBasics(told: boolean) {
  // enough to play with: from here on it is a war like any other. told: the last card said how to win
  prefs.learnt = Math.max(prefs.learnt, 1);
  prefs.tips = Math.max(prefs.tips, 4);
  store.set(PREFS_KEY, prefs);
  glideToShow(Coach.BASICS[0].view!(session.state as CoachedWar));
  if (!told) {
    showNews(
      `Build an army, then take ${LINES[session.state.players[1].color].name}'s base to win`,
      -1,
      true,
    );
    Music.accent('win');
  }
}

/** Connects its button in the menu, and the one on the card, which the practice map shares. */
export function wireFirstWar() {
  $('firstBtn').onclick = () => {
    const o = store.get(FIRST_WAR_KEY);
    if (o) {
      resumeWar(o);
      updateCoach(true);
    } else beginFirstWar();
  };
  $('lessonSkip').onclick = () => {
    if (learning.lesson) {
      if (!learning.lesson.done) Lesson.STEPS[learning.lesson.i].skip?.(session.state);
      nextStep();
      updateLesson();
    } else if (learning.coach!.far) showMarks();
    else {
      const was = Coach.learning(session.state);
      const told = session.state.coach!.well;
      Coach.skip(session.state as CoachedWar);
      if (was && !Coach.learning(session.state)) finishBasics(told);
    }
  };
}
