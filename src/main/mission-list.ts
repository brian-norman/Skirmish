// What the campaign screen shows after which wins: the line of missions, the briefing and the people met. Nothing here touches the page.
import * as Campaign from '../campaign.ts';
import type { CharacterId, Mood } from '../campaign/state.ts';
import type { SavedMission, Won } from './types.ts';

/** The mission to open the campaign at: the one that is asked for, or was left, or comes next. After the last it begins again. */
export function missionToShow(asked: string | undefined, leftBehind: SavedMission | null, won: Won): string {
  const next = Campaign.MISSIONS.find(({ id }) => !won[id]) || Campaign.MISSIONS[0];
  return asked || leftBehind?.s.mission.id || next.id;
}

/** One of the line of missions. */
export interface MissionEntry {
  id: string;
  /** Its place in the story, from 1. */
  number: number;
  /** What it is called where it cannot be seen. A locked one does not give its name away. */
  label: string;
  isOpen: boolean;
  isWon: boolean;
  /** Whoever it is about, and their colour, a place in `LINES`. */
  face: CharacterId;
  colour: number;
}

/** The line of missions. ownColour: what the player wears, so nobody else does. */
export const missionLine = (won: Won, ownColour: number): MissionEntry[] =>
  Campaign.MISSIONS.map(({ id, name, star, foe }, i) => {
    const isOpen = Campaign.open(id, won);
    const isWon = !!won[id];
    const face = star || foe;
    const about = isOpen ? `${name}${isWon ? ', won' : ''}` : 'locked';
    return {
      id,
      number: i + 1,
      label: `Mission ${i + 1}, ${about}`,
      isOpen,
      isWon,
      face,
      colour: Campaign.hue(face, ownColour),
    };
  });

/** Where in the story a mission is, in words. */
export const placeInStory = (id: string): string =>
  `${Campaign.chapter(id)}, ${Campaign.index(id) + 1} of ${Campaign.MISSIONS.length}`;

/** What the button below the briefing says. leftBehind: this mission, if it was left halfway. */
export function startLabel(leftBehind: SavedMission | null, isWon: boolean): string {
  if (leftBehind) return `Continue day ${leftBehind.s.day + 1}`;
  return isWon ? 'Play again' : 'Start';
}

/** The face that people make, by where they stand. */
export const MOOD_OF: Record<Campaign.Standing, Mood> = { foe: 'cross', friend: 'glad', neighbour: 'calm' };
