// What the campaign is made of: characters, what they say, and missions. Types only: nothing here runs.
// What a mission keeps while it is played is part of the state of the war, so that is in state.ts.
import type { Circle, Drop, MissionWar, Player, PlayerId, Point, ScriptNotes, Struct } from '../sim/types.ts';
import type { CharacterId, MissionId, Speech } from './state.ts';

// ---- characters ----------------------------------------------------------------------

/** The tricks a character has, or teaches the player once they are friends. `Player` says what each does. */
export type Tricks = Pick<Player, 'mends' | 'quick' | 'hauls' | 'drill' | 'pace'>;
/** Where a character stands towards the player. */
export type Standing = 'friend' | 'foe' | 'neighbour';
/** What is said of a character once a mission is won, or from the start when that is ''. The last one that applies counts. */
export type Lore = [after: MissionId | '', side: Standing, text: string];
/** Somebody in the story. */
export interface Character {
  /** Their name in full, with its "The". */
  name: string;
  /** Their name where there is little room. */
  short: string;
  /** The colour they wear, a place in the list `LINES` of render.ts, unless the player has taken it (`hue`). */
  color: number;
  /** What they can do that others cannot. */
  trait: Tricks;
  /** How they play when a mission is `real`, a key of `TEMPERS` in ai.ts. */
  temper: string;
  /** What is said of them as the story goes on, in the order of the missions. */
  lore: Lore[];
}
/** A character as the player knows them by now. */
export interface Acquaintance extends Character {
  id: CharacterId;
  side: Standing;
  /** What is said of them now. */
  text: string;
}
/** Two characters meet: what one says, and the other's answer. */
export type Exchange = [Speech, Speech];

// ---- what a mission shows ------------------------------------------------------------

/** The campaign's own pieces: how a building or a crate looks that a mission has given a name. Each is an entry in `PIECES` of render.ts. */
export type Costume =
  | 'post'
  | 'trolley'
  | 'tower'
  | 'quarry'
  | 'hive'
  | 'cart'
  | 'jar'
  | 'tent'
  | 'coach'
  | 'manor'
  | 'gate'
  | 'palace';
/** What may wear a costume. Either a building, which is in nobody's hoard, or a crate or wagon, which has no owner. */
export type Wearer = (Struct & { own?: undefined }) | (Drop & { o?: undefined });
/** Something pointed out on the map: a ring round a place, or a name on its roof. */
export interface Mark {
  at: Point;
  /** The radius of the ring. Missing for a name. */
  r?: number;
  /** The name. Missing for a ring. */
  tag?: string;
  /** How far above the middle of the place the name goes. */
  roof?: number;
}
/** A tower that is going up. */
export interface Site {
  at: Point;
  /** Whose it is. */
  o: PlayerId;
  /** How far along it is: a share. */
  k: number;
}
/** How a mission is going, for the panel at the top. */
export interface Goal {
  /** What is asked, and how much of it is done. */
  text: string;
  /** How far the player is: a share. It can go a little past either end. */
  k: number;
  /** How near the war is to being lost: a share, like `k`. */
  foe: number;
  /** What that second bar is about. */
  foeText: string;
}

// ---- a mission -----------------------------------------------------------------------

/**
 * One mission of the story, `Id`. Its functions get the war with the notes of that very mission. They are methods, so that `find`, which goes by
 * the id in the war, can hand out any of them as a `MissionDefinition`.
 */
export interface MissionDefinition<Id extends MissionId = MissionId> {
  id: Id;
  /** How hard the foe is: how many it has, how fast it trains and how sharp it is. Around 1, and set for each map by itself. */
  push: number;
  /** Who asks for it. */
  from: CharacterId;
  /** Who it is against, player 1. */
  foe: CharacterId;
  /** Friends, players 2 and up, on the player's team. */
  pals?: CharacterId[];
  /** Others who are out for themselves, players 2 and up. A mission has these or `pals`. */
  rivals?: CharacterId[];
  /** Whose face stands for it on the line of missions, if not the foe's. */
  star?: CharacterId;
  /** Whose music plays, if not the foe's. */
  tune?: CharacterId;
  /** It is played by the rules of an ordinary war. */
  real?: boolean;
  name: string;
  /** What to do, in one line. */
  task: string;
  /** The place or thing it is about, as a picture beside the task and the goal: an entry in `PIECES` of render.ts. */
  piece?: Costume | 'wagon' | 'crown';
  /** What whoever asks says beforehand. */
  quote: string;
  /** The one or two rules it turns on. */
  how: string;
  /** How to play it better, shown after a loss. */
  tip: string;
  /** Who speaks when it is won. */
  won: Speech;
  /** What winning it brings, or a last word on it. */
  prize?: string;
  /** The map, with everyone in place. `color` is the player's. */
  build(color: number, seed: number, push: number): MissionWar<Id>;
  /** Everything that happens by the script, `dt` seconds of it. It ends the war with `end`. */
  step(s: MissionWar<Id>, dt: number, push: number): void;
  goal(s: MissionWar<Id>): Goal;
  /** What to point out on the map now. */
  marks(s: MissionWar<Id>): Mark[];
  /** What a building or crate looks like, if not like itself. */
  look?(s: MissionWar<Id>, b: Wearer): Costume | false | undefined;
  /** The tower that is going up. */
  site?(s: MissionWar<Id>): Site;
}
/** Any one mission, knowing its own notes by its id. */
export type AnyMission = { [Id in MissionId]: MissionDefinition<Id> }[MissionId];

/** The missions that are won, by id. Anything that is not false, 0 or missing counts: main.ts saves the day on which each was. */
export type Wins = Record<string, unknown>;
/** How to set up a mission. */
export interface BuildOptions {
  /** The player's colour. */
  color?: number;
  seed?: number;
  /** What is won so far, which decides what friends have taught the player. */
  done?: Wins;
  /** How the player has been doing (`form`), 0 at first. */
  form?: number;
  /** Instead of the mission's own `push` and `form`. */
  push?: number;
}

// ---- what scripts are told ------------------------------------------------------------

/** A place given by its first two numbers, whatever follows them: a point, a circle, or a camp with the direction it faces. */
export type Spot = readonly [x: number, y: number, ...rest: number[]];
/** A march for `raid`. */
export interface March {
  /** How many go, if there are that many. */
  n: number;
  /** Where to. */
  x: number;
  y: number;
  /** Where the last two fifths go instead. Missing when they all go to the same place. */
  x2?: number;
  y2?: number;
  /** Where they gather first. */
  meet: Point;
  /** How many stay at home, 6 if missing. */
  home?: number;
  /** Whoever stands in one of these stays there. */
  keep?: Circle[];
}
/** Who marches in a `raid`, and at which hours. */
export interface RaidOptions {
  /** Who. The foe if missing. */
  o?: PlayerId;
  /** The hour at which they gather, 9 if missing. */
  at?: number;
  /** The hour at which they set off, 12 if missing. */
  go?: number;
  /** Where it keeps its notes, for a second march a day. */
  M?: ScriptNotes;
}
/** How somebody goes after wagons in a `heist`. */
export interface HeistOptions {
  /** How many stay at home. */
  keep?: number;
  /** The most who go, before `push`. */
  cap?: number;
  /** How many times the troops they can see there they want to be. */
  edge?: number;
}
/** How somebody works in small bands, for `flock`. */
export interface FlockOptions extends HeistOptions {
  /** Who. The foe if missing. */
  o?: PlayerId;
  /** From which day on they go for buildings. */
  from?: number;
  /** How many bands can be after buildings at once. */
  most?: number;
  /** They also go for bases. */
  bold?: boolean;
}
