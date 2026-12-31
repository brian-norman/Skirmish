// The wars that were left behind: saving the one on the screen, and finding those that can be gone on with.
import * as Campaign from '../campaign.ts';
import type { CharacterId } from '../campaign/state.ts';
import { Net } from '../net.ts';
import { RULES } from '../sim.ts';
import * as Lesson from '../tutorial.ts';
import { learning, session } from './state.ts';
import { FSAVE, HSAVE, LSAVE, MSAVE, RSAVE, SAVE, WON, store } from './storage.ts';
import type { SavedMission, SavedWar, Won } from './types.ts';

const packed = (): SavedWar => ({
  s: { ...session.state, ev: [] },
  level: session.level,
  war: session.warStats,
});
// An online war is kept too: the way back into the room, and the war itself in case nobody is left there.
export const away = () => {
  const o = store.get(RSAVE);
  return o?.go && o.code && Date.now() - o.saved < 6 * 36e5 ? o : null;
};
// And so is a room whose war has not begun, for its host.
export const hosted = () => {
  const o = store.get(HSAVE);
  return o?.code && o.key && Date.now() - o.saved < 3 * 36e5 ? o : null;
};
export function saveRoom() {
  if (session.online!.cut) return;
  if (session.state.over !== null || (!session.state.players[session.mySeat].alive && !session.state.teams)) {
    return store.set(RSAVE, null);
  }
  const t = Net.ticket;
  if (t) store.set(RSAVE, { ...t, war: session.warStats, saved: Date.now() });
}
export const slot = () =>
  learning.lesson ? LSAVE : session.state.mission ? MSAVE : session.state.coach ? FSAVE : SAVE;
export function save() {
  if (learning.lesson) saveLesson();
  else if (session.online) saveRoom();
  else if (!session.demo) {
    store.set(
      slot(),
      session.state.over === null && session.state.players[session.mySeat].alive ? packed() : null,
    );
  }
}
// A lesson left halfway is kept, map and all, until it is finished or started over.
function saveLesson() {
  const st = Lesson.STEPS[learning.lesson!.i];
  const begun = learning.lesson!.i > 0;
  store.set(LSAVE, begun && session.state.over === null ? { ...packed(), step: st.id } : null);
}
export function halfway() {
  const o = store.get(LSAVE);
  return o?.s && Lesson.STEPS.some((q) => q.id === o.step) ? o : null;
} // an update may have dropped the step
export const won = (): Won => store.get(WON) || {};
export const under = (): SavedMission | null => {
  const o = store.get(MSAVE);
  return o?.s?.mission &&
    Campaign.find(o.s.mission.id) &&
    o.s.structs.every((b) => RULES[b.k]) &&
    o.s.players.every((p) => !p.mind || Campaign.CAST[p.mind as CharacterId]) // none, if it is no more
    ? (o as SavedMission) // its mission is there
    : null;
}; // an update may have dropped the mission, or somebody or a building in it
