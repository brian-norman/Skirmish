// What the page remembers: the player's settings, what it keeps in the browser, and what is going on on the screen. Types only: nothing here runs.
//
// Moments are seconds on the page's clock (`View.now`), and places on the screen are in CSS pixels, unless a field says otherwise.
import type { NoteId, SlipKind } from '../coach/types.ts';
import type { Lodge, Ticket } from '../net.ts';
import type { Level } from '../protocol.ts';
import type { Camera } from '../render/types.ts';
import type { Mission, MissionId } from '../campaign/state.ts';
import type { Piece, PlayerId, Point, SavedState, State, TroopId, Wall } from '../sim/types.ts';
import type { War } from '../stats.ts';
import type { StepId } from '../tutorial/types.ts';

// ---- what is kept in the browser -----------------------------------------------------
// Browsers still hold what older versions wrote, so none of these names can change. Whatever a version may have left out is marked `?`.

/** The player's settings, and how far they have come. */
export interface Prefs {
  /** The colour they wear, a place in `LINES`. */
  color: number;
  /** For a single war: how many rivals, and how well those play. */
  rivals: number;
  level: Level;
  /** Which of `TIPS` comes next. `NO_MORE_TIPS` in storage.ts when they want no more. */
  tips: number;
  sound: boolean;
  /** What they have learnt: 0 at first, then `LEARNT_BASICS` and `LEARNT_ALL` in menu-choices.ts. */
  learnt: number;
  /** Wars started. */
  wars: number;
  /** The lines of `NOTES` they have been shown. */
  seen: string[];
  /** What they call themselves online. Missing until they say. */
  name?: string;
  /** How they have been doing in the campaign (`form` in campaign.ts). Missing before the first mission is over. */
  form?: number;
}
/** A war as it was left. */
export interface SavedWar {
  s: SavedState;
  level: Level;
  /** What the statistics know of it. Missing from a war saved before there were any, and then it is not counted. */
  war?: War | null;
}
/** A mission as it was left. */
export interface SavedMission extends SavedWar {
  s: SavedState & { mission: Mission };
}
/** The practice map as it was left. */
export interface SavedLesson extends SavedWar {
  step: StepId;
}
/** The way back into an online war. `saved` is when it was written, by the clock of the computer in milliseconds. */
export interface SavedTicket extends Ticket {
  war: War | null;
  saved: number;
}
/** The way back to a room whose war has not begun, for its host. */
export interface SavedLodge extends Lodge {
  saved: number;
  go?: undefined;
}
/** What is kept in `localStorage`, each as JSON under its key. */
export interface Saves {
  'skirmish.prefs': Partial<Prefs>;
  /** The single war. */
  'skirmish.v1': SavedWar;
  'skirmish.first': SavedWar;
  'skirmish.mission': SavedWar;
  'skirmish.lesson': SavedLesson;
  'skirmish.room': SavedTicket;
  'skirmish.host': SavedLodge;
  /** The missions that are won, and on which day of the war each was. */
  'skirmish.campaign': Won;
}
/** The missions that are won, and when. */
export type Won = { [Id in MissionId]?: { day: number } };

// ---- what is going on ------------------------------------------------------------------
// The objects of state.ts, and what is in them.

/** The war on the screen, and our part in it. */
export interface Session {
  state: State;
  /** How well the computer plays. */
  level: Level;
  /** A menu is up, and the war is only there to look at. With a mission in it, it is the map behind a briefing, and stands still. */
  demo: boolean;
  /** How fast the player has set the war: times. 0 is a pause. */
  speed: number;
  /** Seconds that have passed on the page and not yet in the war, which only goes on in whole steps. */
  timeOwed: number;
  /** Who we are in `state.players`. */
  mySeat: PlayerId;
  /** The online war, while there is one. */
  online: OnlineView | null;
  /** What stats.ts is told about this war. Null when it is not counted. */
  warStats: War | null;
  /** The end screen has come up, for us or for everyone, or the one that says we were cut off. It may have been put away since, to watch. */
  endShown: boolean;
  /** It came up when the war was over for everyone. */
  endShownForAll: boolean;
}
/** The size of the window, and how many pixels of the canvas make one of it. */
export interface Viewport {
  width: number;
  height: number;
  pixelRatio: number;
}
/** What moves the camera besides a finger. Each is null when it does not. */
export interface CameraMotion {
  /** Where it glides to by itself. */
  glideTo: Camera | null;
  /** The map keeps some speed when it is let go of. */
  fling: Fling | null;
  /** The mouse wheel zooms in smoothly. */
  wheelZoom: WheelZoom | null;
  /** A new war opens on the whole map, then flies home. Moving the map yourself ends that; giving an order only puts it off. */
  opening: Opening | null;
}
/** What the player is doing on the map, with fingers, mouse and keys. */
export interface Hand {
  /** What is in hand to be put on the map. */
  tool: Piece | null;
  /** The finger or button that is down on the map, or the walls being dragged out of the tray. */
  press: Press | null;
  /** A piece is being dragged out of the tray. */
  fromTray: boolean;
  /** The fingers on the map, by `pointerId`. */
  fingers: Map<number, { x: number; y: number }>;
  pinch: Pinch | null;
  /** The keys that move the map, while they are down. */
  panKeysDown: Set<string>;
}
/** Who teaches, if anyone does. Never both. */
export interface Learning {
  /** The practice map, while it is played. */
  lesson: LessonOnScreen | null;
  /** The first war, while it is played. Then `state.coach` is there, and `state` a `CoachedWar`. */
  coach: CoachOnScreen | null;
}
/** What is waiting to be told. */
export interface Messages {
  /** The lines of `NOTES` to show, in turn. The first is on the screen. */
  notes: NoteId[];
  /** Big words that would cover the whole map, kept until the look at it is over. Null when there is no need to wait. */
  untilLookedOver: (() => void)[] | null;
  /** Since when the line that is up has been there. */
  hintSince: number;
}

/** An online war, as far as the screen goes. */
export interface OnlineView {
  /** What people are called, by seat. */
  names: string[];
  /** The connection is lost for good, and the screen that says so is up. */
  cut?: boolean;
}
/** The look at the whole map that a new war begins with, and the flight home. */
export interface Opening {
  /** When to leave. */
  till: number;
  /** Where the flight began, or null before it does. */
  from: Camera | null;
  /** How far it is: a share. */
  at: number;
}
/** The speed the map keeps when it is let go of, in pixels a second. */
export interface Fling {
  x: number;
  y: number;
}
/** The mouse wheel zooms in smoothly: about which place on the screen, and how much is still to come. */
export interface WheelZoom {
  x: number;
  y: number;
  k: number;
}
/** Two fingers on the map: how far apart they are, and the place between them. */
export interface Pinch {
  d: number;
  x: number;
  y: number;
}

/** Something else happened than the learner meant, and until when the card says so. */
export interface Slip {
  k: SlipKind;
  /** For a `spot`: why the piece cannot be there. */
  why: string | undefined;
  till: number;
}
/** The card on the screen, of the first war or of the practice map. */
export interface CardOnScreen {
  /** When this card came up. Missing before the first. */
  since?: number;
  /** What it says. Missing before the first. */
  said?: string;
  /** It only explains, so it stays until there was time to read it. */
  plain?: boolean;
  /** For how many seconds it could be read so far. Missing until it says something. */
  had?: number;
  /** When `had` was last added to. */
  clock?: number;
  /** It asks for something. */
  asked?: boolean;
  /** The war stands still until the player gives an order. */
  waits?: boolean;
  slip?: Slip | null;
}
/** The coach of the first war, as far as the screen goes. What has been learnt is in the state (`CoachNotes`). */
export interface CoachOnScreen extends CardOnScreen {
  /** The id of the card that is up. Null before the first, undefined while there is none. */
  on: string | null | undefined;
  /** How often the learner has moved the map since it came up, and whether that is enough to call it moved. */
  way: number;
  looked?: boolean;
  /** What it points at is off the screen. */
  far?: boolean;
  /** The camera has gone there by itself. */
  shown?: boolean | null;
  /** When the learner last did something, which sends the finger away for a while. Missing until they have. */
  touched?: number;
}
/** The practice map, as far as the screen goes. */
export interface LessonOnScreen extends CardOnScreen {
  /** Which of `STEPS` it is at. */
  i: number;
  /** That one is done, and its last words are up. */
  done?: boolean;
  /** The war waits until the first card is read. */
  halt?: boolean;
}

/** Where a line of walls joins one that stands, `w`. Without `w` it joins its own beginning. */
export type Joint = Point & { w?: Wall };
/** A line of walls being drawn. */
export interface Drawing {
  /** The ends of its pieces so far. */
  nodes: Point[];
  /** Where on the map the finger came down. */
  raw: Point;
  /** The wall it sets out from, if there is one near. */
  start: Joint | null;
  touch: boolean;
}
interface Stroke {
  /** Something has been drawn, so it is no longer a tap. */
  drew?: boolean;
  /** How long the line is: two for each piece, and one more when it ends at a wall. */
  n?: number;
}
/** A finger or button that is down on the map. */
export interface MapPress extends Stroke, Partial<Omit<Drawing, 'touch'>> {
  /** Where it is. */
  x: number;
  y: number;
  /** Where it came down, and when. */
  sx: number;
  sy: number;
  t: number;
  /** What it does: nothing yet, pick up troops, move the map, or place the piece in hand. */
  mode: 'wait' | 'gather' | 'pan' | 'build';
  touch: boolean;
  /** Moving the map: how fast, in pixels a second, and when that was last looked at. */
  vx?: number;
  vy?: number;
  at?: number;
  /** Picking up troops: the radius of the ring, who has been in it, and how many times that made a sound. */
  r?: number;
  got?: Set<TroopId>;
  count?: number;
  /** When it last caught somebody new, and when that was last heard. */
  pop?: number;
  tick?: number;
  wall?: undefined;
  tray?: undefined;
}
/** Walls being dragged out of the tray. */
export interface TrayPress extends Stroke, Drawing {
  wall: true;
  tray: true;
  /** Only when another finger moves on the map meanwhile, and nothing reads them. */
  x?: number;
  y?: number;
  sx?: undefined;
  sy?: undefined;
  mode?: undefined;
}
/** What a finger or the mouse went down on, for as long as it is down. */
export type Press = MapPress | TrayPress;
