// The practice map (tutorial.ts): where things are on it, and its steps. Types only: nothing here runs.
import type { LearnerView, Mark, NoteId } from '../coach/types.ts';
import type { Bridge, Circle, Piece, Point, State } from '../sim/types.ts';

/** Where everything is on the practice map. There is one set for a phone and one for a screen lying down. */
export interface Places {
  w: number;
  h: number;
  /** Your base. */
  me: Point;
  /** Your barracks in the middle. */
  post: Point;
  /** The rival's base. */
  foe: Point;
  /** Your second barracks. */
  spot: Point;
  /** Your castle. */
  keep: Point;
  /** The rival camp to charge. Its barracks stands 34 above. */
  camp: Point;
  /** Where the supply crate lands. */
  crate: Point;
  /** The piece of the rival's wall for the airstrike. */
  gate: Point;
  river: Point[];
  /** The forest for the ambush. */
  wood: Point;
  /** Where the squad that walks into the ambush sets out, and where it is going. */
  bait: Point;
  lure: Point;
  /** The top of the hill. */
  hill: Point;
  /** Where the attack uphill comes from. */
  climb: Point;
  bridge: Bridge;
  /** The far side of the river, where the siege crate lands too. */
  over: Point;
  /** The lake, roughly: its shore wavers a little about this circle. */
  lake: Circle;
  /** The far side of the lake. */
  shore: Point;
}

/** What a step goes by. The page makes a new one each frame. */
export interface LessonView extends LearnerView {
  s: State;
  /** The page's clock, in seconds. */
  now: number;
  /** The learner has stopped the game. */
  paused: boolean;
}

/** The twelve steps. */
export type StepId =
  | 'charge'
  | 'crown'
  | 'crate'
  | 'strike'
  | 'wood'
  | 'slope'
  | 'hill'
  | 'uphill'
  | 'bridge'
  | 'lake'
  | 'siege'
  | 'take';

/** One tactic to try. */
export interface Step {
  /** A lesson left halfway is saved by this name. */
  id: StepId;
  /** What the card says now. */
  say: (view: LessonView) => string;
  /** The learner has done it. */
  done: (view: LessonView) => boolean;
  /** Sets the scene. Not called again for a lesson that is taken up later. */
  enter?: (s: State) => void;
  /** Keeps the scene going, each frame. `roll` when dice are thrown at this moment. */
  tick?: (s: State, view: LessonView) => 'roll' | false | void;
  /** Leaves the map as if the step had been done, so that any step can be passed over. Missing when it changes nothing. */
  skip?: (s: State) => void;
  /** Points that the camera should show together. Missing keeps the view of the step before. */
  view?: (s: State) => Point[];
  /** What to point at now. While there is anything, the war stands still until the learner acts. Missing means nothing. */
  mark?: (view: LessonView) => Mark[];
  /** The piece in the tray to point at. */
  tray?: Piece;
  /** Points at the button Select all while nobody is selected. */
  all?: boolean;
  /** The lines in `NOTES` (main/note-list.ts) that it makes needless. */
  note?: NoteId | NoteId[];
  /** Taps on the map do nothing. */
  still?: boolean;
  /** How fast the war goes: times. */
  pace?: number;
  /** The war waits until its first card is read. */
  halt?: boolean;
}
