// What the page of a room shows: who is in, on which side, what the host may choose, and what everybody is waiting for. Nothing here touches the
// page.
import type { LobbyView } from '../net.ts';
import type { PersonId, SeatRow } from '../protocol.ts';
import type { TeamId } from '../sim/types.ts';

/** Who we are in this room. Undefined before the relay has said so. */
type Me = PersonId | undefined;

const idOf = ([id]: SeatRow) => id;
const colourOf = ([, colour]: SeatRow) => colour;

// ---- who is in -----------------------------------------------------------------------

/** Somebody in the list: their colour, a place in `LINES`, and their name with what there is to know about them. */
export interface PersonRow {
  colour: number;
  name: string;
}

/** Everyone in the room, in the order of their seats. The host has the first. */
export const personRows = (seats: SeatRow[], me: Me): PersonRow[] =>
  seats.map(([id, colour, name], i) => ({ colour, name: name + remark(id === me, i === 0) }));

/** What stands behind a name. */
function remark(isMe: boolean, isHost: boolean): string {
  if (isMe) return ' (you)';
  return isHost ? ' (host)' : '';
}

/** The line below the people when everyone is for themselves, or '' without computers. */
export function computerRivals(bots: number): string {
  if (!bots) return '';
  return `and ${bots} computer ${bots > 1 ? 'rivals' : 'rival'}`;
}

/** One of the two boxes when there are teams. */
export interface SideBox {
  title: string;
  isOurs: boolean;
  /** We may change to it. */
  isJoinable: boolean;
  people: PersonRow[];
  /** The line below them, or '' without computers. */
  computers: string;
}

const COOP_TITLES = ['Your team', 'Rivals'];

/** One side. teams: the team of every player, people first and then computers (`Net.teams`). */
export function sideBox({ seats, mode }: LobbyView, teams: TeamId[], side: 0 | 1, me: Me): SideBox {
  const isOurs = teams[seats.findIndex((seat) => idOf(seat) === me)] === side;
  const computers = teams.slice(seats.length).filter((team) => team === side).length;
  const isCoop = mode === 'coop'; // then all people are on the same side, and it is not theirs to choose
  return {
    title: isCoop ? COOP_TITLES[side] : `Team ${side + 1}`,
    isOurs,
    isJoinable: !isCoop && !isOurs,
    people: personRows(seats, me).filter((_, i) => teams[i] === side),
    computers: computers ? `${computers} computer${computers > 1 ? 's' : ''}` : '',
  };
}

// ---- what can be chosen --------------------------------------------------------------

/** Our own colour in this room, which may be another than we asked for. Undefined while we have no seat. */
export const ownColour = ({ seats }: LobbyView, me: Me): number | undefined =>
  seats.filter((seat) => idOf(seat) === me).map(colourOf)[0];

/** The colours that others wear. */
export const coloursOfOthers = ({ seats }: LobbyView, me: Me): number[] =>
  seats.filter((seat) => idOf(seat) !== me).map(colourOf);

/** Whether this many computers can play: there is a seat for each, and nobody is left alone. most: how many can play in all. */
export const canHaveComputers = ({ seats }: LobbyView, bots: number, most: number): boolean =>
  bots + seats.length <= most && (seats.length >= 2 || bots !== 0);

// ---- what we wait for ----------------------------------------------------------------

/** What the host has to know or do. isFair: there is somebody to fight. isRematch: the others are still on the end screen of the last war. */
export function lineForHost(
  { seats, mode, stale }: LobbyView,
  { isFair, isRematch }: { isFair: boolean; isRematch: boolean },
): string {
  if (stale) return `${stale} has an old copy of the game open, and has to reload the page to join.`;
  if (!isFair) {
    return mode === 'coop'
      ? 'The room is full, so there is no seat for a computer to fight.'
      : 'Everyone is on the same team. Someone has to switch, or add a computer.';
  }
  if (seats.length >= 2) return 'Start when everyone is here.';
  return isRematch ? 'The others can join from their end screen.' : 'Send this code to your friends.';
}

/** Whom a guest waits for. */
export function lineForGuest({ seats }: LobbyView, isHostAway: boolean): string {
  const host = seats[0]?.[2] || 'the host';
  return `Waiting for ${host} to ${isHostAway ? 'come back' : 'start'}.`;
}
