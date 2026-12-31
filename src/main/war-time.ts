// Moves the war on by the time that has passed on the page.
import * as AI from '../ai.ts';
import * as Campaign from '../campaign.ts';
import * as Coach from '../coach.ts';
import { Net } from '../net.ts';
import * as Sim from '../sim.ts';
import type { CoachedWar } from '../sim/types.ts';
import * as Lesson from '../tutorial.ts';
import { isMapFrozen } from './commands.ts';
import { $ } from './elements.ts';
import { showMorning } from './morning.ts';
import { updateOnlineWar } from './online-war.ts';
import { learning, session, view } from './state.ts';
import { finishTip } from './tips.ts';
import { STEP_SECONDS } from './war.ts';

/** The place of `TIPS` that is done by taking a building. */
const TIP_TAKE = 3;

/** A war alone holds its breath at big moments: for so many seconds, at this share of its speed. */
const BREATH_SECONDS = 0.4;
const BREATH_PACE = 0.22;

/** Until when it does. */
let slowMotionUntil = 0;

/** Lets a war alone hold its breath from now on. */
export const holdBreath = () => {
  slowMotionUntil = view.now + BREATH_SECONDS;
};

/** Moves on the tip about taking buildings if we have just taken one. */
function noteTaking() {
  if (session.state.ev.some((event) => event.k === 'take' && event.o === session.mySeat)) finishTip(TIP_TAKE);
}

/** Plays what has come in of an online war, unless it is lost for good. */
function playOnlineWar(seconds: number) {
  if (session.online?.cut) return;
  view.lerp = Net.drive(session.state, seconds, noteTaking);
  if (session.online && !session.online.cut) updateOnlineWar();
}

/**
 * Whether time passes in a war alone. Not while the map is frozen, except for the war behind the menu, and for one that goes on behind the end
 * screen because only we are out of it. A mission behind its briefing stands still.
 */
const doesTimePass = () =>
  !isMapFrozen() ||
  (session.demo && !session.state.mission) ||
  (!$('end').hidden && session.state.over === null);

/** How fast the player has set the war. At the usual speed behind the menu, and behind the end screen even if it was paused. */
const speedOfWar = () => (session.demo || (session.endShown && !session.speed) ? 1 : session.speed);

/** How fast the war goes for somebody who is learning: not at all while a card waits for them, and slower when there is much to see. */
function paceOfLearning() {
  const { lesson, coach } = learning;
  if ((lesson || coach)?.waits || lesson?.halt) return 0;
  if (lesson) return Lesson.STEPS[lesson.i].pace || 1;
  return coach ? Coach.pace(session.state as CoachedWar) : 1;
}

/** One step of the war and of all who play in it. */
function stepWar() {
  const { state } = session;
  if (learning.lesson) state.players[session.mySeat].offer = null; // no mornings here
  Sim.step(state, STEP_SECONDS);
  AI.step(state, STEP_SECONDS, session.demo ? 'hard' : session.level);
  if (state.mission) Campaign.step(state, STEP_SECONDS);
  if (state.coach) Coach.step(state);
}

/** Whether the war stops here for now: a morning has come, with cards to choose from, or it is over. */
function stopsHere() {
  if (!session.demo) {
    noteTaking();
    if (session.state.players[session.mySeat].offer && !learning.lesson) {
      showMorning();
      return true;
    }
  }
  return session.state.over !== null;
}

/** Moves a war alone on, in whole steps. What is left over waits for the next frame. */
function playOwnWar(seconds: number) {
  const breath = view.now < slowMotionUntil ? BREATH_PACE : 1;
  session.timeOwed += seconds * speedOfWar() * breath * paceOfLearning();
  while (session.timeOwed >= STEP_SECONDS) {
    session.timeOwed -= STEP_SECONDS;
    stepWar();
    if (stopsHere()) session.timeOwed = 0;
  }
}

/** Moves the war on by so many seconds of the page, and says how far the picture is between two steps of it (`View.lerp`). */
export function passTime(seconds: number) {
  if (session.online) playOnlineWar(seconds);
  else if (doesTimePass()) playOwnWar(seconds);
  if (!session.online) view.lerp = Math.min(1, session.timeOwed / STEP_SECONDS);
}
