// What we know about the lobby we are in, all in one place. lobby.ts works with it.
import type { PersonId } from '../protocol.ts';
import type { TeamId } from '../sim/types.ts';
import type { LobbyView, Options, PreviousWar, Profile } from './types.ts';

/** So long ago, in seconds, that a war can be opened at once. */
const LONG_AGO = -9;

interface Lobby {
  /** We are its host. */
  isHost: boolean;
  /** Who its host is. Undefined while the relay has not said who we are. */
  hostId: PersonId | null | undefined;
  /** As guest: when the host was last there. */
  hostSeenAt: number;
  /** As host: everyone who has a seat, in order. */
  order: PersonId[];
  /** As host: the side everyone is on. */
  sides: Map<PersonId, TeamId>;
  /** What is played, as the host has set it. */
  options: Options;
  /** Who we are, as we want to be seen. */
  me: Profile;
  /** The side we asked for. */
  ownSide: TeamId | null;
  /** In the lobby of a rematch: the war before it. Who was in that one has a seat only after asking for it (`again`). */
  previousWar: PreviousWar | null;
  /** As host: when somebody last pressed start. */
  startPressedAt: number;
  /** As host: when we last asked the relay to begin. */
  openedAt: number;
  /** The lobby to show, or null before there is one. It stays after the room is left. */
  view: LobbyView | null;
  /** As host: what the others were last told, as text, so as not to say it twice. */
  lastTold: string;
}

/** What we know of the lobby now. */
export const lobby: Lobby = {
  isHost: false,
  hostId: null,
  hostSeenAt: 0,
  order: [],
  sides: new Map(),
  options: { bots: 1, level: 'normal', mode: 'free' },
  me: { name: '', color: 0 },
  ownSide: null,
  previousWar: null,
  startPressedAt: -99,
  openedAt: LONG_AGO,
  view: null,
  lastTold: '',
};

/** Forgets the room, but not what we are called or what we last played. */
export function forgetLobby(): void {
  lobby.isHost = false;
  lobby.hostId = null;
  lobby.order = [];
  lobby.lastTold = '';
  lobby.ownSide = null;
  lobby.sides = new Map();
  lobby.previousWar = null;
  lobby.options.want = undefined;
}

/** The relay may be asked at once to begin a war. */
export function allowOpening(): void {
  lobby.openedAt = LONG_AGO;
}
