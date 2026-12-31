// The wars that were left behind: what is kept of one, under which key, and whether what was kept can still be gone on with. Nothing here
// touches the page.
//
// What was kept is taken at its word: only that is looked at which time or an update may have spoilt. So whatever else is wrong with it is
// found by whoever uses it.
import * as Campaign from '../campaign.ts';
import type { CharacterId } from '../campaign/state.ts';
import { RULES } from '../sim.ts';
import type { State } from '../sim/types.ts';
import * as Lesson from '../tutorial.ts';
import { FIRST_WAR_KEY, LESSON_KEY, MISSION_KEY, SINGLE_WAR_KEY } from './storage.ts';
import type { SavedLesson, SavedLodge, SavedMission, SavedTicket, SavedWar, Session } from './types.ts';

const HOUR = 36e5; // ms
/** For how long the way back into an online war is offered, in ms. */
const TICKET_LASTS = 6 * HOUR;
/** And the way back to a room whose war has not begun. */
const LODGE_LASTS = 3 * HOUR;

/** This war, as it is saved. Its events belong to the frame that was being drawn. */
export const savedWarOf = ({
  state,
  level,
  warStats,
}: Pick<Session, 'state' | 'level' | 'warStats'>): SavedWar => ({
  s: { ...state, ev: [] },
  level,
  war: warStats,
});

/** Under which key a war is saved: each kind has a slot of its own. isLesson: it is the practice map, which its state does not say. */
export function saveKeyOf(state: Pick<State, 'mission' | 'coach'>, isLesson: boolean) {
  if (isLesson) return LESSON_KEY;
  if (state.mission) return MISSION_KEY;
  return state.coach ? FIRST_WAR_KEY : SINGLE_WAR_KEY;
}

/** The way back into an online war, if it has not gone cold. now: by the clock of the computer, in ms. */
export const usableTicket = (ticket: SavedTicket | null, now: number): SavedTicket | null =>
  ticket?.go && ticket.code && now - ticket.saved < TICKET_LASTS ? ticket : null;

/** The way back to our own room, if somebody may still be waiting there. now: by the clock of the computer, in ms. */
export const usableLodge = (lodge: SavedLodge | null, now: number): SavedLodge | null =>
  lodge?.code && lodge.key && now - lodge.saved < LODGE_LASTS ? lodge : null;

/** The practice map as it was left, unless an update has dropped the step it was at. */
export const usableLesson = (lesson: SavedLesson | null): SavedLesson | null =>
  lesson?.s && Lesson.STEPS.some((step) => step.id === lesson.step) ? lesson : null;

/** The mission as it was left, unless an update has dropped the mission, or somebody or a building in it. */
export function usableMission(saved: SavedWar | null): SavedMission | null {
  if (!saved?.s?.mission || !Campaign.find(saved.s.mission.id)) return null;
  const { structs, players } = saved.s;
  if (!structs.every((struct) => RULES[struct.k])) return null; // there is none for a kind that is gone
  if (!players.every(({ mind }) => !mind || Campaign.CAST[mind as CharacterId])) return null; // nor for a character
  return saved as SavedMission; // its mission is there
}
