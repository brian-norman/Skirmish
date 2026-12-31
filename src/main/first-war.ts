// The first war (coach.ts) on the screen: a real one, with a coach.
import * as Coach from '../coach.ts';
import { Music } from '../music.ts';
import { LINES } from '../render.ts';
import type { Mark } from '../render/types.ts';
import type { CoachedWar, Point } from '../sim/types.ts';
import * as Lesson from '../tutorial.ts';
import { aside, frameOn } from './camera.ts';
import { palette } from './colours.ts';
import { $ } from './elements.ts';
import { PAUSED, nudge, reading, tell, touchy, unread } from './lesson-card.ts';
import { news } from './news.ts';
import { nextStep, teach } from './practice.ts';
import { camera, cameraMotion, hand, learning, session, view, viewport } from './state.ts';
import { FSAVE, PREF, prefs, store } from './storage.ts';
import { seen, tip } from './tips.ts';
import { begin, counted, resume, seed } from './war.ts';

export function first(again = false) {
  // after a loss, straight to the war: they know how to move troops by now
  begin(
    Coach.build({
      portrait: viewport.height > viewport.width,
      colors: palette(prefs.color, 2),
      seed: seed(),
      again,
    }),
    'easy',
  );
  counted('first');
  advise(true);
}
const out = (q: Mark) => {
  const pts = q.at ? [q.at] : q.line;
  const left = aside();
  const foot = left ? viewport.height - 172 : $('lesson').getBoundingClientRect().top - 12;
  return pts.some(([x, y]) => {
    const X = (x - camera.x) * camera.z + viewport.width / 2;
    const Y = (y - camera.y) * camera.z + viewport.height / 2;
    return X < left + 20 || X > viewport.width - 20 || Y < (left ? 20 : 90) || Y > foot;
  });
}; // is this mark off the screen, or behind the card and the buttons?
// Only in the first war, so there is a `coach`, and `s.coach` with it.
export function advise(jump?: boolean) {
  if (!$('dawn').hidden || !$('rules').hidden || session.endShown) return;
  reading(learning.coach!);
  const foe = LINES[session.state.players[1].color].name;
  const e: Coach.CoachView = {
    s: session.state as CoachedWar,
    sel: view.sel.size,
    unread: unread(learning.coach!),
    busy: !!hand.press || !!view.ghost,
    looked: learning.coach!.looked!, // set below, as soon as there is a card
    touch: touchy(),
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
      if (st.note) seen(st.note);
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
        frameOn(st.view(session.state as CoachedWar));
        if (jump) {
          Object.assign(camera, cameraMotion.glideTo);
          cameraMotion.glideTo = null;
        }
      }
    }
    tip();
  }
  if (!st) {
    view.marks = [];
    $('finger').hidden = true;
    nudge();
    return;
  }
  const oops =
    learning.coach!.slip &&
    view.now < learning.coach!.slip.till &&
    Coach.slip(learning.coach!.slip.k, e, st, learning.coach!.slip.why);
  if (!session.speed || oops || !unread(learning.coach!)) {
    view.marks = st.mark ? st.mark(e) : [];
    const asks = view.marks!.length > 0 || !!st.tray || !!st.still || !!st.next;
    tell(
      learning.coach!,
      session.speed ? oops || st.say(e) : PAUSED,
      session.speed && !oops && !asks && !st.now,
      session.speed && !oops ? asks : undefined,
    );
  }
  learning.coach!.far = !basic && !st.next && view.marks!.length > 0 && out(view.marks![0]);
  if (learning.coach!.far && st.look && !learning.coach!.shown && !hand.press && !view.sel.size) {
    learning.coach!.shown = true;
    show();
  }
  const b = st.next ? 'Next' : basic ? 'Skip the basics' : learning.coach!.far ? 'Show me' : 'Got it';
  if ($('lessonSkip').textContent !== b) $('lessonSkip').textContent = b;
  $('lessonSkip').classList.toggle('next', !!st.next);
  nudge(
    st.tray && !hand.tool && !view.ghost && $(`t-${st.tray}`),
    st.all && !view.sel.size && !view.goal && view.marks!.length && $('allBtn'),
    st.next && $('lessonSkip'),
  );
  point(st, basic);
}
// A finger shows the next move, over and over, until the learner makes one of their own: at once in the basics, afterwards only to somebody who has not moved for a while.
function point(st: Coach.Card, basic: boolean) {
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
const show = () => {
  cameraMotion.fling = null;
  frameOn(
    view.marks!.flatMap((m) =>
      (m.line || [m.at]).flatMap(([x, y]): Point[] => [
        [x - 160, y - 160],
        [x + 160, y + 160],
      ]),
    ),
  );
};
function ready(told: boolean) {
  // enough to play with: from here on it is a war like any other. told: the last card said how to win
  prefs.learnt = Math.max(prefs.learnt, 1);
  prefs.tips = Math.max(prefs.tips, 4);
  store.set(PREF, prefs);
  frameOn(Coach.BASICS[0].view!(session.state as CoachedWar));
  if (!told) {
    news(`Build an army, then take ${LINES[session.state.players[1].color].name}'s base to win`, -1, true);
    Music.accent('win');
  }
}

export function wireFirstWar() {
  $('firstBtn').onclick = () => {
    const o = store.get(FSAVE);
    if (o) {
      resume(o);
      advise(true);
    } else first();
  };
  $('lessonSkip').onclick = () => {
    if (learning.lesson) {
      if (!learning.lesson.done) Lesson.STEPS[learning.lesson.i].skip?.(session.state);
      nextStep();
      teach();
    } else if (learning.coach!.far) show();
    else {
      const was = Coach.learning(session.state);
      const told = session.state.coach!.well;
      Coach.skip(session.state as CoachedWar);
      if (was && !Coach.learning(session.state)) ready(told);
    }
  };
}
