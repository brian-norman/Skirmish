// What pages and the server say to each other. Types only: nothing here runs, and nothing here needs a page or a Worker, as both use it.
//
// Two ways lead to the server:
//   /relay/<code>   a WebSocket into one room: from src/relay-client.ts and src/net.ts to worker/relay.ts and back
//   /stat           a POST with one anonymous report about a war: from src/stats.ts to worker/stats.ts
//
// A message has no field that names its kind. What it is shows in which of its fields is there, so each kind below has one that no other has.
// Pages stay open for days, so an old page may talk to a new server and to new pages: see "Changing the messages" in .claude/rules/online.md.
//
// These types say what is sent, which is not what may arrive: anybody can send anything. The server takes every field as `unknown`
// (`Unchecked`) and looks before it uses one. It vouches to the pages for what it writes itself, but not for what it only passes on, and that has
// types of its own here: `Opaque`, `HeardPresence` and `HeardCommand`, and `Unchecked` for the settings of a war.
import type { LevelName } from './ai/types.ts';
import type { Command, PlayerId, SavedState, TeamId } from './sim/types.ts';

// ---- helpers -------------------------------------------------------------------

/** Every field that any member of a union has. */
type FieldOf<Union> = Union extends unknown ? keyof Union : never;
/** A union of messages in which each also says which fields it lacks, so that looking at a field is enough to know the message. */
export type OneOf<Union, Every extends PropertyKey = FieldOf<Union>> = Union extends unknown
  ? Union & { [Missing in Exclude<Every, keyof Union>]?: undefined }
  : never;
/** Something that arrived and claims to be `Claim`, or one of that union. Nobody has looked at it yet, so each field can be anything. */
export type Unchecked<Claim> = { [Field in FieldOf<Claim>]?: unknown };
/** An object of which nothing is known but that it is one. */
export type Opaque = Record<string, unknown>;
/** Something is so. Otherwise the field is left out. */
export type Flag = 1;

// ---- who, and what is agreed on ------------------------------------------------

/** A person in a room: 16 hexadecimal digits, which the relay works out from the secret in their `hello`. The same secret is the same person. */
export type PersonId = string;
/** A war: the first 16 letters of the ids of those in it, one after the other, and then its seed (`warIdOf` in net/settings.ts). */
export type WarId = string;
/** The place in `WarSettings.seats` of a person in a war. In the simulation it is their `PlayerId`: people come first, then the computers. */
export type Seat = PlayerId;
/** A turn of a war. The first is 1, and 0 is before it. There are ten a second, each three steps of the simulation. */
export type Turn = number;
/** How well the computers play, a key of `LEVELS` in ai.ts. */
export type Level = LevelName;
/** Who fights whom. free: everyone for themselves. sides: two teams, which people choose. coop: the people against the computers. */
export type Mode = 'free' | 'sides' | 'coop';

/** Somebody's seat in a room or a war. `side`: their team, which only counts in the mode `sides`. */
export type SeatRow = [id: PersonId, color: number, name: string, side: TeamId];

/** What the host has set up, for everyone in the lobby to see. */
export interface LobbySettings {
  /** Who is in, the host first. Also in the order of their seats. */
  seats: SeatRow[];
  /** How many computers play. */
  bots: number;
  level: Level;
  mode: Mode;
}
/** All that a browser needs to begin a war exactly as every other does. The relay hands it on without a look. */
export interface WarSettings extends LobbySettings {
  /** The number that the map is made from. */
  seed: number;
}

// ---- presence: what people in a room show each other -----------------------------

/** What a page shows of itself to everyone in the room, 4 KB at most. The relay keeps the latest and hands it on without a look, `bye` apart. */
export interface Presence {
  /** `VERSION` of net/limits.ts. Pages with different ones cannot play together. */
  v?: number;
  /** What the person calls themselves. */
  name?: string;
  /** The colour they would like. The host settles who gets which. */
  color?: number;
  /** The team they chose, for the mode `sides`. Missing until they do, and then the host puts them in the smaller one. */
  side?: TeamId;
  /** They want a seat. After a war, only whoever says so is in the next one. */
  again?: Flag;
  /** They are the host of the room. */
  lead?: Flag;
  /** From a host: the room as it is set up, or that the war has begun and nobody can come in any more. */
  set?: LobbySettings | { closed: Flag };
  /** They are leaving on purpose. In a war the relay takes this as a word to it: the computer plays for them at once. */
  bye?: Flag;
}
/** A change to one's own presence. What is not named stays, and null takes a field away. */
export type PresencePatch = { [Field in keyof Presence]: Presence[Field] | null };

/**
 * Somebody else's presence as it arrives. `unknown` is what src/net/ looks at before it uses it. The rest is taken at their word: that `set` is an
 * object, and that its `seats` are a list of lists.
 */
export type HeardPresence = Unchecked<Omit<Presence, 'set'>> & { set?: HeardSettings };
/** `Presence.set` as it arrives. */
export interface HeardSettings {
  seats?: unknown[][];
  bots?: unknown;
  level?: unknown;
  mode?: unknown;
  closed?: unknown;
}

// ---- the turns of a war ----------------------------------------------------------

/** What the relay itself puts into a turn: `ai` when the computer takes over a seat, `me` when its person has it back. Nobody can send these. */
export type TakeOver = [k: 'ai'] | [k: 'me'];
/** A command as it comes back in a turn, a `Command` or a `TakeOver`. The relay only makes sure that it is a list: `Sim.apply` looks at the rest. */
export type HeardCommand = unknown[];
/** A command that has its turn. */
export type LoggedCommand = [turn: Turn, seat: Seat, command: HeardCommand];
/**
 * A stretch of a war during which the relay did not forget it, by a random name, and the turn it began. When a war is opened again a new one
 * begins, and whoever has turns that the opener lacked cannot go on from them.
 */
export type Era = [name: string, from: Turn];
/** The fingerprint (`Sim.mark`) of somebody's copy of the war before they played the commands of the turn after `turn`. */
export type Mark = [turn: Turn, mark: number];

// ---- from a page to the relay -------------------------------------------------------

/** The first message on a connection, and only once. The answer is `Welcome`, or the connection is closed. */
export interface Hello {
  /** The secret that makes you who you are, 20 to 40 small letters and digits. Nobody else ever sees it. */
  hello: string;
  /** A random name for this page, to tell its calls from those of another tab of the same person. */
  tab: string;
  /** How many calls this page has made, this one included. An earlier one that arrives later is turned away. */
  n: number;
  /** Your presence, so that nobody sees you without a name for a moment. */
  p: Presence;
}
/** Your whole presence, whenever it has changed. Everyone else gets it as `PresenceNews`. */
export interface ShowPresence {
  p: Presence;
}
/** A letter for one person in the room. They get it as `LetterFrom`. If they are not there it is lost. */
export interface LetterTo {
  to: PersonId;
  /** What it says, opaque to the relay. Pages write a `Letter`. */
  m: string;
}
/** Begin a war, or go on with one that the relay forgot. It must come first in the text of the message, which may then be longer than others. */
export interface OpenOrder {
  open: OpenWar;
}
/** A war as the page that opens it has it. All fields with a `?` are for one that is opened again, and missing means 0 or none. */
export interface OpenWar<Settings extends object = WarSettings> {
  w: WarId;
  /** What everyone needs to begin. The relay only looks whether it is an object. */
  go: Settings;
  /** The person on each seat. The sender must be one of them. */
  seats: PersonId[];
  /** The last turn the sender received. */
  turn?: Turn;
  /** The log has every command after this turn. */
  low?: Turn;
  /** Those commands, in order. */
  log?: LoggedCommand[];
  /** For each seat, how many of its own commands have had their turn. */
  done?: number[];
  /** The seats that the computer plays. */
  gone?: Seat[];
  eras?: Era[];
}
/** Send me everything after a turn, and from now on every turn as it comes. The answer is `sync`, `old`, `no` or `need`. */
export interface SyncOrder {
  sync: SyncRequest;
}
/** What somebody has of a war, so that the relay can say what is missing. */
export interface SyncRequest {
  /** Which war. Always sent. The relay leaves it out when it brings the opener of a war up to date by itself. */
  w?: WarId;
  /** The last era the sender knows of, or '' for none. */
  era: string;
  /** The last turn they have. */
  at: Turn;
  /** How many people should be around. If the relay forgot the war, it waits for that many to ask before it picks one to open it again. */
  n?: number;
}
/** I am here, about once a second in a war. After ten seconds without a word the computer plays for them. */
export interface CheckIn {
  /** The last turn they have played. The relay only looks whether there is one. */
  a: Turn;
  /** For me the war has ended. A check-in without it takes that back. */
  over?: Flag;
  k?: Mark;
  /** Give me my seat back from the computer. */
  me?: Flag;
}
/** Something to do in the war. */
export interface CommandOrder {
  /** `number`: 1 for the sender's first command in this war, and one more for each. The relay takes each once and in order, however often it is sent. */
  c: [number: number, command: Command];
}
/** What is sent to the clock of a war (`takeWarOrder` in worker/room.ts), not to people. */
export type WarOrder = OneOf<OpenOrder | SyncOrder | CheckIn | CommandOrder>;
/** Any message from a page. Besides these a page sends the bare text `ping`, and gets `pong` without the room noticing. */
export type PageMessage = OneOf<
  Hello | ShowPresence | LetterTo | OpenOrder | SyncOrder | CheckIn | CommandOrder
>;

// ---- from the relay to a page ----------------------------------------------------------

/** The answer to `Hello`. */
export interface Welcome {
  /** Who you are. */
  you: PersonId;
  /** Everyone else in the room, with their presence. */
  here: [id: PersonId, presence: Opaque][];
  /** The war that is on here. Missing without one, and when it is over or was forgotten. */
  war?: WarNews;
}
/** Somebody came, or shows something new. */
export interface PresenceNews {
  id: PersonId;
  /** Their presence: an object of 4 KB at most, and that is all the relay knows. */
  p: Opaque;
}
/** Somebody's connection is gone. They may be back. */
export interface LeftNews {
  left: PersonId;
}
/** A letter from somebody in the room. */
export interface LetterFrom {
  /** Who wrote it, which the relay vouches for. */
  from: PersonId;
  /** What it says: any text at all. Pages write a `Letter`. */
  m: string;
}
/** A war has begun. */
export interface WarBegins {
  war: WarNews;
}
/** The war that is on in a room. */
export interface WarNews {
  w: WarId;
  /** Who opened it. */
  by: PersonId;
  /** What its opener sent as `WarSettings`: some object, and that is all the relay knows. Null for somebody who has no seat in it. */
  go: Unchecked<WarSettings> | null;
}
/** One turn, to everyone who follows the war. */
export interface TurnNews {
  t: Turn;
  /** The commands of this turn, in the order in which all must play them. Missing without any. */
  l?: [seat: Seat, command: HeardCommand][];
}
/** The answer to `SyncOrder`: from here on you get every turn. */
export interface SyncNews {
  sync: CatchUp;
}
/** All that somebody missed. */
export interface CatchUp {
  w: WarId;
  /** Who opened it. */
  by: PersonId;
  /** The turn they asked from. */
  from: Turn;
  /** The turn the war is at. */
  turn: Turn;
  /** Every command after `from`. */
  log: LoggedCommand[];
  /** For each seat, how many of its commands have had their turn. */
  done: number[];
  /** The seats that the computer plays. */
  gone: Seat[];
  eras: Era[];
}
/** Your copy of the war does not lead to this one, or is so old that somebody else's gets you there sooner. */
export interface OldNews {
  old: Flag;
}
/** The relay forgot the war, and of those who asked you have the most of it. Open it again, with every command after this turn. */
export interface NeedNews {
  need: Turn;
}
/** Your fingerprint differs from that of most. Get a copy from this person, whose does not. */
export interface OffNews {
  off: PersonId;
}
/** You are not following a war here: ask for it with `SyncOrder`. */
export interface NoneNews {
  none: Flag;
}
/** It cannot be: another war is still on here, or you have no seat in this one. */
export interface NoNews {
  no: Flag;
}
/** What the relay says about a war. */
export type WarMessage = OneOf<
  WarBegins | TurnNews | SyncNews | OldNews | NeedNews | OffNews | NoneNews | NoNews
>;
/** Any message from the relay. */
export type RelayMessage = OneOf<
  | Welcome
  | PresenceNews
  | LeftNews
  | LetterFrom
  | WarBegins
  | TurnNews
  | SyncNews
  | OldNews
  | NeedNews
  | OffNews
  | NoneNews
  | NoNews
>;

/**
 * Why the relay closes a connection. 1000: the page closed it. 1011: it failed. 4001: the room is full. 4008: too many messages. 4009: nothing heard
 * for too long. 4010: the same person has a newer connection. 4011: this call is older than another from the same page.
 */
export type CloseCode = 1000 | 1011 | 4001 | 4008 | 4009 | 4010 | 4011;

// ---- from page to page, as letters -------------------------------------------------------

/** Send me your copy of the war. `request` numbers the parts of the answer. `zip`: 1 if this browser can unzip. */
export type WantLetter = `want.${number}.${0 | 1}`;
/** One part of a copy, counted from 0, of so many. `zip`: 1 if it is zipped. All `data` in order is a `Shot` as JSON, in base 64. */
export type PartLetter = `${number}.${number}.${number}.${0 | 1}.${string}`;
/** What pages write to each other: `readLetter` in net/rescue.ts reads it. */
export type Letter = WantLetter | PartLetter;

/** Somebody's copy of a war, with all it takes to go on from it. It goes to others in `PartLetter`s, and is kept in the browser. */
export interface Shot {
  /** The war itself. */
  s: SavedState;
  /** The last turn played. */
  at: Turn;
  /** How many of its three steps are done. 0 when the next is the first of a new turn. */
  sub: number;
  /** The last turn received. */
  recv: Turn;
  /** The commands of the turns received and not yet played. */
  hist: LoggedCommand[];
  eras: Era[];
  /** For each seat, how many of its commands have had their turn. */
  done: number[];
  /** The seats that the computer plays. */
  gone: Seat[];
}

// ---- statistics ----------------------------------------------------------------------------

/** The body of a POST to /stat: one person's war, when it starts, on the way, or when it ends. .claude/rules/stats.md says what may be in it. */
export interface StatReport {
  /** A random number for the war. For an online war its `WarId`, the same for everyone in it. */
  war: string;
  /** A random number for the browser. */
  player: string;
  /** Missing from pages older than this field. */
  device?: 'phone' | 'tablet' | 'desktop' | null;
  mode: 'first' | 'solo' | 'campaign' | 'online' | 'teams';
  /** How many people play. */
  people: number;
  /** How many players there are besides this person. */
  rivals: number;
  /** Null where there is none to choose. */
  level?: Level | null;
  /** Which mission of the campaign, or null. */
  mission?: string | null;
  /**
   * How they left it before its end: they looked away from the page, went to the menu, or started another war in its place, so that it can never
   * be finished. Missing at the start and at the end.
   */
  quit?: 'hidden' | 'menu' | 'new' | null;
  /** How far it got. Missing at the start. */
  so?: StatProgress | null;
  /** How it ended. Missing until it has. */
  end?: StatEnd | null;
}
/** How a war has gone so far for one person. */
export interface StatProgress {
  /** How long the war has run, on its own clock. */
  seconds: number;
  /** Real seconds spent on it. */
  played: number;
  /** Seconds in lulls, when nothing happened to them for a while. */
  quiet: number;
  /** Rival sides still standing. */
  foes: number;
  /** The kind of country, as "shape,climate". */
  map?: string | null;
  /** The morning cards, in pairs of letters: the one taken and the one left. */
  picks: string;
  /** Who each rival is, in the order of the story, with commas. Missing from pages older than this field, as are the next two. */
  tempers?: string | null;
  /** Which kind of rival took their last base. */
  beat?: string | null;
  /** When the war came down to two: "seconds.own troops.troops of the rival". */
  two?: string | null;
  /** Orders they gave. Missing from pages older than this field, as is the next. */
  acts?: number | null;
  /** "own troops.troops of the strongest rival", now. */
  stand?: string | null;
  /** What everyone had at each dawn. `MORE` in worker/stat-table.ts says how it is written. */
  story: string;
}
/** How a war ended for one person. */
export interface StatEnd {
  won: boolean;
  /** Days it lasted, the first included. */
  days: number;
  /** Rivals they killed. */
  kills: number;
  /** Buildings they took. */
  taken: number;
  /** They conceded. Missing from pages older than this field. */
  gave?: boolean | null;
}
