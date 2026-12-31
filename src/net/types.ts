// What online play is made of, as the page and the files of net/ see it. What travels, and what others keep of it, is in protocol.ts.
//
// Moments are seconds on the page's clock (`seconds`), NEVER for what has not happened, unless a field says otherwise.
import type {
  Era,
  Level,
  LoggedCommand,
  Mark,
  Mode,
  PersonId,
  Seat,
  SeatRow,
  Shot,
  Turn,
  WarId,
  WarSettings,
} from '../protocol.ts';
import type { Command, State, TeamId } from '../sim/types.ts';

// ---- where we are --------------------------------------------------------------------

/** Whether there is a server. idle: nobody has asked. wait: asking. ready: there is. none: this copy of the game has none. down: no answer. */
export type Status = 'idle' | 'wait' | 'ready' | 'none' | 'down';
/** idle: in no room, or on the way into one. lobby: in a room, before the war. play: in a war, or its end screen. */
export type Phase = 'idle' | 'lobby' | 'play';
/** Why we are out of a room or did not get into one. It is the message of the error, and a key of `REASONS` in main/online-words.ts, `left` apart: that was us. */
export type Why =
  | 'left'
  | 'none'
  | 'busy'
  | 'taken'
  | 'nobody'
  | 'server'
  | 'started'
  | 'version'
  | 'full'
  | 'host'
  | 'gone'
  | 'moved'
  | 'over'
  | 'drift';

// ---- the lobby -----------------------------------------------------------------------

/** Who is playing here, as they want to be seen. */
export interface Profile {
  name: string;
  color: number;
}
/** What the host can set. */
export interface Options {
  /** How many computers. */
  bots: number;
  level: Level;
  mode: Mode;
  /** For a rematch, as many computers as in the war before, whatever it takes while people are still coming in. */
  want?: number;
}
/** The lobby as the page shows it. */
export interface LobbyView {
  seats: SeatRow[];
  bots: number;
  /** A guest's is whatever the host's page says. */
  level: string;
  mode: Mode;
  want?: number;
  /** For a host: who is waiting with an old copy of the game, or ''. */
  stale?: string;
}
/** The war before the one of this lobby, when it is one for a rematch. */
export interface PreviousWar {
  id: WarId;
  seats: PersonId[];
}

// ---- what a browser keeps ------------------------------------------------------------
// The page puts these into `localStorage` (main/saves.ts and main/lobby.ts), so their fields can only be added to.

/** What a host's browser keeps to find the way back to its room (`lodge`). */
export interface Lodge {
  code: string;
  /** The secret of `Hello`. */
  key: string;
  opts: Options;
  side: TeamId | null;
  order: PersonId[];
  sat: [id: PersonId, side: TeamId][];
  prior: PreviousWar | null;
}
/** What a browser keeps to come back to a war (`ticket`). */
export interface Ticket {
  code: string;
  /** The secret of `Hello`. */
  key: string;
  go: WarSettings;
  seat: Seat;
  shot: Shot;
}

// ---- the page ------------------------------------------------------------------------

/** Somebody in the war, to show. */
export interface Person {
  color: number;
  name: string;
}
/** What the page wants to hear about. main/lobby.ts and main/online-war.ts put their own functions in their place. */
export interface Callbacks {
  /** Something in the lobby or about the server is different. */
  change(): void;
  /** The war begins. */
  start(war: {
    /** Ours. */
    seat: Seat;
    seed: number;
    level: Level;
    bots: number;
    teams: TeamId[] | null;
    seats: Person[];
  }): void;
  /** We are at the door of a room, and its host is not there. */
  wait(): void;
  /** We are out of the room, and it was not our doing. was: what we were in. */
  lost(why: Why, was: 'lobby' | 'play'): void;
  /** The war as it stands now, after our copy was replaced. cold: after coming back to the page. */
  back(war: { state: State; seat: Seat; level: Level; seats: Person[]; cold: boolean }): void;
  /** The computer has taken over somebody else's seat (away), or they are back. */
  seat(seat: Seat, away: boolean): void;
}

// ---- the war -------------------------------------------------------------------------

/** Our own command that has no turn yet: its number, as in `CommandOrder`. */
export type Queued = [number: number, command: Command];

/** Getting a copy of the war from somebody else. */
export interface Rescue {
  /** When it began. */
  since: number;
  /** When we last asked, or heard a part. */
  askedAt: number;
  /** The number of the request. */
  request: number;
  /** Who we asked, '' before the first. */
  giver: PersonId;
  /** Whom to ask first. */
  tryFirst?: PersonId | null;
  /** The parts that came, by number. */
  parts: string[];
  /** Nobody has one: going on with our own. */
  isReopening?: boolean;
}

/** What `resume` promised, to be told how it went. */
export interface Returning {
  arrived: () => void;
  failed: (error: Error) => void;
}

/** The war we are in. The tests reach it as `Net.debug`, some of its fields by their short names. */
export interface OnlineWar {
  id: WarId;
  settings: WarSettings;
  /** Ours. */
  seat: Seat;
  /** The war itself: what the page last gave to `drive`, or a copy that was just loaded. Null before the first. */
  s: State | null;

  // How we are in touch.
  /** Turns are coming in. */
  live: boolean;
  /** When we last asked for what we missed. */
  askedAt: number;
  /** When we last gave a sign. */
  signedAt: number;
  /** When the last turn came. */
  lastTurnAt: number;
  /** After how many silent seconds the line counts as dead. */
  patience: number;
  /** Since when we have been out of touch, 0 while we are not. */
  outOfTouchSince: number;
  /** When the war ended, 0 before that. */
  endedAt: number;

  // Copies of the war.
  /** Set while our copy is no use and we need another. */
  back: Rescue | null;
  /** Set while coming back to the page, until there is a war to show. */
  returning: Returning | null;
  /** When our copy was found to be no use, in the last minute. */
  uselessAt: number[];
  /** When we last gave somebody a copy. */
  copySentAt: Record<PersonId, number>;

  // The turns.
  /** The last turn received. */
  recv: Turn;
  /** The last turn played, or being played. */
  at: Turn;
  /** How many of its steps are done, 0 when all are. */
  stepsDone: number;
  /** `log` has every command after this turn. */
  floor: Turn;
  log: LoggedCommand[];
  eras: Era[];
  /** For each seat, how many of its commands have had their turn. */
  done: number[];
  /** The seats that the computer plays. */
  gone: Set<Seat>;
  /** A fingerprint that is still to be sent. */
  mark: Mark | null;

  // Our own commands.
  /** Those that have no turn yet. */
  q: Queued[];
  /** When we last sent them. */
  queueSentAt: number;
  /** The number of our last command. */
  lastNumber: number;

  // Playing at an even pace.
  /** Turns are being played. Otherwise it stands still until there are enough in hand. */
  running: boolean;
  /** Time to play that has not been played, up to one step, in seconds. */
  unplayed: number;
  /** How many turns to stay behind the clock, more on a jittery line. */
  margin: number;
  /** When `margin` was last changed, or could have been. */
  marginCheckedAt: number;
  /** The fewest turns that were in hand since. */
  fewestInHand: number;
  /** For how many seconds there must be one to spare before `margin` may shrink. */
  secondsToEase: number;
}
