// The wars that were left behind: saving the one on the screen, and finding those that can be gone on with.
import * as Campaign from '../campaign.ts';
import type { CharacterId } from '../campaign/state.ts';
import { Net } from '../net.ts';
import { RULES } from '../sim.ts';
import * as Lesson from '../tutorial.ts';
import { learning, session } from './state.ts';
import {
  FIRST_WAR_KEY,
  HOST_KEY,
  LESSON_KEY,
  MISSION_KEY,
  ROOM_KEY,
  SINGLE_WAR_KEY,
  CAMPAIGN_KEY,
  store,
} from './storage.ts';
import type { SavedMission, SavedWar, Won } from './types.ts';

const warToSave = (): SavedWar => ({
  s: { ...session.state, ev: [] },
  level: session.level,
  war: session.warStats,
});
// An online war is kept too: the way back into the room, and the war itself in case nobody is left there.
export const roomToRejoin = () => {
  const o = store.get(ROOM_KEY);
  return o?.go && o.code && Date.now() - o.saved < 6 * 36e5 ? o : null;
};
// And so is a room whose war has not begun, for its host.
export const roomToReopen = () => {
  const o = store.get(HOST_KEY);
  return o?.code && o.key && Date.now() - o.saved < 3 * 36e5 ? o : null;
};
export function saveOnlineWar() {
  if (session.online!.cut) return;
  if (session.state.over !== null || (!session.state.players[session.mySeat].alive && !session.state.teams)) {
    return store.set(ROOM_KEY, null);
  }
  const t = Net.ticket;
  if (t) store.set(ROOM_KEY, { ...t, war: session.warStats, saved: Date.now() });
}
export const saveKey = () =>
  learning.lesson
    ? LESSON_KEY
    : session.state.mission
      ? MISSION_KEY
      : session.state.coach
        ? FIRST_WAR_KEY
        : SINGLE_WAR_KEY;
export function saveWar() {
  if (learning.lesson) saveLesson();
  else if (session.online) saveOnlineWar();
  else if (!session.demo) {
    store.set(
      saveKey(),
      session.state.over === null && session.state.players[session.mySeat].alive ? warToSave() : null,
    );
  }
}
// A lesson left halfway is kept, map and all, until it is finished or started over.
function saveLesson() {
  const st = Lesson.STEPS[learning.lesson!.i];
  const begun = learning.lesson!.i > 0;
  store.set(LESSON_KEY, begun && session.state.over === null ? { ...warToSave(), step: st.id } : null);
}
export function lessonToResume() {
  const o = store.get(LESSON_KEY);
  return o?.s && Lesson.STEPS.some((q) => q.id === o.step) ? o : null;
} // an update may have dropped the step
export const missionsWon = (): Won => store.get(CAMPAIGN_KEY) || {};
export const missionToResume = (): SavedMission | null => {
  const o = store.get(MISSION_KEY);
  return o?.s?.mission &&
    Campaign.find(o.s.mission.id) &&
    o.s.structs.every((b) => RULES[b.k]) &&
    o.s.players.every((p) => !p.mind || Campaign.CAST[p.mind as CharacterId]) // none, if it is no more
    ? (o as SavedMission) // its mission is there
    : null;
}; // an update may have dropped the mission, or somebody or a building in it
