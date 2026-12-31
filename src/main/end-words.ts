// The end of a war in words, as somebody at the table reads it. Knows nothing of the page.
import * as Campaign from '../campaign.ts';
import * as Sim from '../sim.ts';
import type { PlayerId } from '../sim/types.ts';
import { nameFor, teamFor } from './player-names.ts';
import type { Viewer } from './player-names.ts';

/** A war that is over, for the viewer or for everyone. */
export interface EndedWar extends Viewer {
  /** The viewer has won, by themselves or with their team. */
  victory: boolean;
  /** It was the practice map. */
  isLesson: boolean;
  /** Wars the viewer had started before. */
  warsBefore: number;
}
/** What the end screen says. */
export interface EndWords {
  title: string;
  text: string;
  /** What was won, or how to do better. Empty when there is nothing to say. */
  prize: string;
  /** What the first button offers. */
  again: string;
}

const LAST_BASE_TAKEN = 'Your last base has been taken.';
const FIRST_WAR_ADVICE =
  'More buildings train more troops. Take the grey ones early, and go for their base once you have twice as many troops as they do.';

/** The war is over for everyone, and not only for the viewer. */
const isOverForAll = ({ s }: EndedWar) => s.over !== null;
const isOnline = ({ names }: EndedWar) => !!names;
/** The viewer gave up, and that lost it. */
const hasConceded = ({ s, seat, victory }: EndedWar) => !victory && !!s.players[seat].gave;

/** All that the end screen says. */
export const endWords = (war: EndedWar): EndWords =>
  missionWords(war) ?? {
    title: titleOf(war),
    text: textOf(war),
    prize: war.s.coach && !war.victory ? FIRST_WAR_ADVICE : '',
    again: againOf(war),
  };

/** The end of a mission, or null for any other war. */
function missionWords({ s, victory }: EndedWar): EndWords | null {
  if (!Campaign.isMissionWar(s)) return null;
  const mission = Campaign.of(s);
  if (!victory) {
    return {
      title: 'Not this time',
      text: s.mission.why || LAST_BASE_TAKEN,
      prize: mission.tip,
      again: 'Try again',
    };
  }
  const [who, line] = mission.won;
  return {
    title: mission.name,
    text: Campaign.quote(who, line),
    prize: mission.prize || '',
    again: Campaign.next(mission.id) ? 'Next mission' : 'Campaign',
  };
}

function titleOf(war: EndedWar): string {
  const { s, victory } = war;
  if (s.coach && victory) return 'You won your first war';
  if (war.isLesson) return 'You are ready';
  if (hasConceded(war)) return 'You conceded';
  if (s.teams && !isOverForAll(war)) return 'You are out';
  if (s.teams) return victory ? 'Your team wins' : 'Your team is beaten';
  return victory ? 'Last colour standing' : 'End of the line';
}

function textOf(war: EndedWar): string {
  if (war.isLesson) return 'You have used every trick in the game. Now try them on somebody who fights back.';
  if (hasConceded(war)) return textAfterConceding(war);
  return war.victory ? textOfVictory(war) : textOfDefeat(war);
}

function textAfterConceding(war: EndedWar): string {
  const { s } = war;
  if (s.over === null) {
    return s.teams ? 'Your team fights on, and can still win it for you.' : 'The others fight on.';
  }
  if (s.teams) return `${teamFor(war, s.over)} took the whole map.`;
  return `The map goes to ${nameFor(war, s.over)}.`;
}

function textOfVictory(war: EndedWar): string {
  const { s, seat } = war;
  if (s.teams) {
    return s.players[seat].alive
      ? 'Every base on the map is in your hands.'
      : 'You fell, but your team took every base on the map.';
  }
  const rivals = s.players.filter((player) => !Sim.ally(s, player.id, seat));
  const quitter = rivals.find((rival) => rival.gave); // who gave up instead of being beaten
  return quitter && rivals.every((rival) => !rival.alive)
    ? `${nameFor(war, quitter.id)} conceded. The map is yours.`
    : 'Every base on the map is yours.';
}

function textOfDefeat(war: EndedWar): string {
  const { s } = war;
  if (s.teams && s.over !== null) return `${teamFor(war, s.over)} took the whole map.`;
  if (!isOnline(war)) return LAST_BASE_TAKEN;
  if (s.over !== null) return `${nameFor(war, s.over)} took the whole map.`;
  return s.teams
    ? `${LAST_BASE_TAKEN} Your team fights on, and can still win it for you.`
    : `${LAST_BASE_TAKEN} The others fight on.`;
}

function againOf(war: EndedWar): string {
  const { s, victory, warsBefore } = war;
  if (s.coach && !victory) return 'Try again';
  if (s.coach) return warsBefore ? 'Play a single war' : 'Play two easy rivals';
  if (war.isLesson) return warsBefore ? 'Play for real' : 'Play an easy war';
  if (isOnline(war)) return isOverForAll(war) ? 'Rematch' : 'New room';
  return 'Play again';
}

/**
 * Who took the viewer's last base, and what follows their name. It replaces the plain words in `text`, and goes before what became of the
 * others. Null when there is nobody to name, or the mission says why it was lost.
 */
export function takerInWords(war: EndedWar, text: string): { taker: PlayerId; rest: string } | null {
  const { s, seat, victory } = war;
  const { alive, by: taker } = s.players[seat];
  if (victory || alive || taker < 0 || s.mission?.why) return null;
  if (s.over === taker && !s.teams && s.players.length > 2) {
    return { taker, rest: ' took your last base, and with it the whole map.' };
  }
  const others = text.replace(LAST_BASE_TAKEN, '').trim();
  return { taker, rest: ` took your last base. ${others}`.trimEnd() };
}

/** Where the viewer finished. Undefined while they are in the war. */
export const placeOf = ({ s, seat, victory }: EndedWar): number | undefined =>
  victory ? 1 : s.players[seat].place;

/** Whether that says more than won or lost. */
export const isPlaceWorthTelling = (war: EndedWar): boolean => {
  const { s, isLesson } = war;
  return !!placeOf(war) && !isLesson && !s.teams && !s.mission && s.players.length >= 3;
};

const FIRST_PLACES: Record<string, string | undefined> = { 1: '1st', 2: '2nd', 3: '3rd' };

/** First, second and so on. There are no more than eight. Nobody sees what it makes of undefined. */
export const ordinal = (place: number | undefined): string => FIRST_PLACES[`${place}`] ?? `${place}th`;
