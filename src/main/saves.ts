// The wars that were left behind: saving the one on the screen, and finding those that can be gone on with.
import { Net } from '../net.ts';
import * as Lesson from '../tutorial.ts';
import {
  saveKeyOf,
  savedWarOf,
  usableLesson,
  usableLodge,
  usableMission,
  usableTicket,
} from './save-format.ts';
import { learning, session } from './state.ts';
import { CAMPAIGN_KEY, HOST_KEY, LESSON_KEY, MISSION_KEY, ROOM_KEY, store } from './storage.ts';
import type { LessonOnScreen, OnlineView, SavedMission, Won } from './types.ts';

// ---- finding them --------------------------------------------------------------------

/** The way back into an online war that has not gone cold, or null. The save has the war itself too, in case nobody is left there. */
export const roomToRejoin = () => usableTicket(store.get(ROOM_KEY), Date.now());

/** The way back to our own room whose war has not begun, or null. For its host. */
export const roomToReopen = () => usableLodge(store.get(HOST_KEY), Date.now());

/** The practice map as it was left, or null. */
export const lessonToResume = () => usableLesson(store.get(LESSON_KEY));

/** The missions that are won. */
export const missionsWon = (): Won => store.get(CAMPAIGN_KEY) || {};

/** The mission as it was left, or null. */
export const missionToResume = (): SavedMission | null => usableMission(store.get(MISSION_KEY));

// ---- saving --------------------------------------------------------------------------

/** Under which key the war on the screen is saved. */
export const saveKey = () => saveKeyOf(session.state, !!learning.lesson);

/** Saves the war on the screen, or drops its save when it is over for us. */
export function saveWar() {
  if (learning.lesson) saveLesson(learning.lesson);
  else if (session.online) saveOnline(session.online);
  else if (!session.demo) {
    const goesOn = session.state.over === null && session.state.players[session.mySeat].alive;
    store.set(saveKey(), goesOn ? savedWarOf(session) : null);
  }
}

/** A lesson left halfway is kept, map and all, until it is finished or started over. */
function saveLesson(lesson: LessonOnScreen) {
  const goesOn = lesson.i > 0 && session.state.over === null;
  store.set(LESSON_KEY, goesOn ? { ...savedWarOf(session), step: Lesson.STEPS[lesson.i].id } : null);
}

/** Keeps the way back into the online war on the screen, or drops it when there is nothing left to come back to. */
export const saveOnlineWar = () => saveOnline(session.online!); // only called while there is one

function saveOnline(online: OnlineView) {
  if (online.cut) return;
  const { state, mySeat, warStats } = session;
  // Whoever has fallen may still win with their team.
  const goesOn = state.over === null && (state.players[mySeat].alive || state.teams);
  if (!goesOn) {
    store.set(ROOM_KEY, null);
    return;
  }
  const { ticket } = Net;
  if (ticket) store.set(ROOM_KEY, { ...ticket, war: warStats, saved: Date.now() });
}
