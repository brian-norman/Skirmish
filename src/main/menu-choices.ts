// What the menu offers, what it leads with, and what it says about each. Nothing here touches the page.
import * as Campaign from '../campaign.ts';
import type { Prefs, SavedLesson, SavedLodge, SavedMission, SavedTicket, SavedWar, Won } from './types.ts';

/** All that the menu may offer, by the id of its button. */
export type ChoiceId = 'rejoin' | 'resume' | 'firstBtn' | 'learn' | 'campaignBtn' | 'soloBtn' | 'friendsBtn';

/** What the player has left behind, and how far they have come. Null is what there is not. */
export interface Progress extends Pick<Prefs, 'learnt' | 'wars'> {
  /** The way back to their own room, */
  lodge: SavedLodge | null;
  /** and into a war with others. */
  ticket: SavedTicket | null;
  singleWar: SavedWar | null;
  firstWar: SavedWar | null;
  lesson: SavedLesson | null;
  mission: SavedMission | null;
  won: Won;
}

/** One way to play that the menu offers. */
export interface Choice {
  id: ChoiceId;
  name: string;
  /** A line below the name, when it leads. */
  more: string;
  /**
   * lead: large, at the top. choice: a button below that. link: small, at the foot, because it is always there for whoever looks for it.
   * absent: there is nothing to do with it.
   */
  place: 'lead' | 'choice' | 'link' | 'absent';
}

/** Somebody who has started this many wars has seen enough of them to do without the first war, even if they never finished it. */
const NOVICE_WARS = 3;
/** `Prefs.learnt` after the basics of the first war, and after the practice map. */
export const LEARNT_BASICS = 1;
export const LEARNT_ALL = 2;

/** What the menu goes by, worked out from the progress. */
interface Standing extends Progress {
  /** Nothing shows that they know how to play. */
  isNovice: boolean;
  /** They have begun the campaign. */
  hasTriedCampaign: boolean;
  nextMission: Campaign.AnyMission | undefined;
}

/** Everything the menu knows of, in its order, whether or not there is anything to do with it. One of them leads. */
export function menuChoices(progress: Progress): Choice[] {
  const { mission, won, learnt, wars } = progress;
  const hasTriedCampaign = !!mission || !!won[Campaign.MISSIONS[0].id];
  const standing: Standing = {
    ...progress,
    hasTriedCampaign,
    isNovice: !learnt && wars <= NOVICE_WARS && !hasTriedCampaign,
    nextMission: Campaign.MISSIONS.find(({ id }) => !won[id]),
  };
  const choices: Choice[] = [
    roomChoice(standing),
    singleWarLeftBehind(standing),
    firstWarChoice(standing),
    lessonChoice(standing),
    campaignChoice(standing),
    { id: 'soloBtn', name: 'Single war', more: 'Pick your rivals and go', place: 'choice' },
    { id: 'friendsBtn', name: 'Play with friends', more: '', place: 'choice' },
  ];
  const lead = leadOf(standing);
  return choices.map((choice) => (choice.id === lead ? { ...choice, place: 'lead' } : choice));
}

/** The menu leads with whatever was left behind, first of all where others are waiting. Else the first war, else the campaign. */
function leadOf(standing: Standing): ChoiceId {
  if (standing.lodge || standing.ticket) return 'rejoin';
  if (standing.singleWar) return 'resume';
  if (standing.firstWar) return 'firstBtn';
  if (standing.lesson) return 'learn';
  if (standing.isNovice) return 'firstBtn';
  return standing.mission || standing.nextMission ? 'campaignBtn' : 'soloBtn';
}

const leftOnDay = (war: SavedWar) => `You left on day ${war.s.day + 1}`;

function roomChoice({ lodge, ticket }: Standing): Choice {
  if (lodge) {
    return { id: 'rejoin', name: `Back to room ${lodge.code}`, more: 'You are the host', place: 'choice' };
  }
  if (ticket) {
    return {
      id: 'rejoin',
      name: `Rejoin room ${ticket.code}`,
      more: 'Take your colour back',
      place: 'choice',
    };
  }
  return { id: 'rejoin', name: '', more: '', place: 'absent' };
}

function singleWarLeftBehind({ singleWar }: Standing): Choice {
  if (singleWar === null) return { id: 'resume', name: '', more: '', place: 'absent' };
  return { id: 'resume', name: 'Resume war', more: leftOnDay(singleWar), place: 'choice' };
}

function firstWarChoice({ firstWar, isNovice }: Standing): Choice {
  if (firstWar) {
    return { id: 'firstBtn', name: 'Resume first war', more: leftOnDay(firstWar), place: 'choice' };
  }
  const place = isNovice ? 'choice' : 'link';
  return { id: 'firstBtn', name: 'Learn to play', more: 'A real war, with a little help', place };
}

function lessonChoice({ lesson, learnt, isNovice }: Standing): Choice {
  if (lesson) {
    return { id: 'learn', name: 'Resume practice', more: 'Pick up where you left off', place: 'choice' };
  }
  const practice = {
    id: 'learn',
    name: 'Practice tactics',
    more: 'Forests, hills, crates and more',
  } as const;
  if (learnt === LEARNT_BASICS) return { ...practice, place: 'choice' };
  return { ...practice, place: isNovice ? 'absent' : 'link' }; // the basics come first
}

function campaignChoice({ mission, nextMission, hasTriedCampaign }: Standing): Choice {
  let more = `A story in ${Campaign.MISSIONS.length} missions`;
  if (mission) more = `Continue “${Campaign.of(mission.s).name}”`;
  else if (hasTriedCampaign && nextMission) more = `Next: “${nextMission.name}”`;
  return { id: 'campaignBtn', name: 'Campaign', more, place: 'choice' };
}

/** What a new single war would cost, or else how it goes. */
export const singleWarNote = (leftBehind: SavedWar | null): string =>
  leftBehind
    ? `This replaces the war you left on day ${leftBehind.s.day + 1}.`
    : 'Every rival is out for themselves.';

/** With this many rivals the map and the war are of the next size. */
const MEDIUM_FROM = 3;
const BIG_FROM = 6;

/** More rivals mean a bigger map and a longer war. No minutes: difficulty and the player change those too much. */
export function warLength(rivals: number): string {
  if (rivals < MEDIUM_FROM) return 'Small map, quick war';
  if (rivals < BIG_FROM) return 'Medium map, longer war';
  return 'Big map, long war';
}
