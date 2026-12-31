// The cards of the first war (coach.ts), and what they have in common with those of the practice map (tutorial.ts). Types only: nothing here runs.
import type { LineMark, RingMark } from '../marks.ts';
import type { CoachedWar, CoachNotes, Inventory, Piece, Point } from '../sim/types.ts';

/** Something that a card points at on the map. */
export type Mark = RingMark | LineMark;

/** The lines that explain a thing the first time somebody meets it, by what they are about: the keys of `NOTES` in main/note-list.ts. */
export type NoteId =
  | 'wood'
  | 'hill'
  | 'river'
  | 'lake'
  | 'wagon'
  | 'bar'
  | 'crate'
  | 'crown'
  | 'behind'
  | 'final'
  | 'siege'
  | 'dice'
  | 'twice'
  | 'walls'
  | 'team'
  | 'full';

/** What the page knows of the learner, for either kind of card. */
export interface LearnerView {
  /** How many troops they have picked up. */
  sel: number;
  /** They are in the middle of something: a finger or button is down, or a piece is being placed. */
  busy: boolean;
  /** They play with a finger, not a mouse. */
  touch: boolean;
  /** What the rival is called: the name of their colour. */
  foe: string;
  /** Real seconds since this card came up. */
  wait: number;
}
/** What a card of the first war goes by. The page makes a new one each frame. */
export interface CoachView extends LearnerView {
  s: CoachedWar;
  /** They have moved the map about since this card came up. */
  looked: boolean;
  /** The card explains something, and there was no time to read it yet. Missing means there was. */
  unread?: boolean;
}
/** The same while a cue is up, whose `find` gave `Spot`. */
export interface CueView<Spot> extends CoachView {
  s: CoachedWar & { coach: CoachNotes & { at: Spot; n: Inventory } };
}

/** What the page can ask of any card. `next` gives the one to show. */
export interface Card {
  id: string;
  /** What it says now. */
  say(view: CoachView): string;
  /** Points that the camera should show together when it comes up. Missing leaves the camera alone. */
  view?(s: CoachedWar): Point[];
  /** What to point at now. While there is anything, the war stands still until the learner acts. Missing means nothing. */
  mark?(view: CoachView): Mark[];
  /** The piece in the tray to point at. */
  tray?: Piece;
  /** Points at the button Select all while nobody is selected. */
  all?: boolean;
  /** What the finger on the screen shows, where the marks and buttons do not tell: hold it down, or move the map. */
  hand?: 'hold' | 'pan';
  /** It only waits for its button, Next. */
  next?: boolean;
  /** It only explains, but the war stands still for it all the same, until it is waved away or an order is given. */
  still?: boolean;
  /** Too urgent to wait its turn. */
  now?: boolean;
  /** The camera goes to what it points at by itself. */
  look?: boolean;
  /** The line in `NOTES` that it makes needless. */
  note?: NoteId;
}

/** The five basics, in the order in which they are taught. */
export type BasicId = 'gather' | 'send' | 'hold' | 'build' | 'look';
/** One of the five basics, which come first and in order. */
export interface Basic extends Card {
  id: BasicId;
  /** The learner has done it. */
  done(view: CoachView): boolean;
  /** What to say once it is done. That card has a button of its own, and nothing goes on until it is pressed, so everybody reads at their own pace. */
  well?(view: CoachView): string;
  /** Points that the camera should show meanwhile. The marks stay too. */
  show?(s: CoachedWar): Point[];
}

/** The cues that point at a place, or at nothing. */
export type PlaceCueId =
  | 'home'
  | 'win'
  | 'dice'
  | 'strike'
  | 'siege'
  | 'crate'
  | 'castle'
  | 'more'
  | 'gate'
  | 'charge'
  | 'attack'
  | 'grey'
  | 'rob'
  | 'hill';
/** The cues that point at a line. */
export type LineCueId = 'raid';
/** Every cue. */
export type CueId = PlaceCueId | LineCueId;

/** A prompt of the war itself, which comes up when there is something to use it on. */
export interface Cue extends Card {
  id: CueId;
  /** Whether this is the moment for it. Missing means that it is whenever `find` finds something: a cue has one of the two at least. */
  when?(s: CoachedWar): boolean;
  /**
   * What to use it on and point at, or null when there is nothing, and then it does not come up. Asked once `when` has said yes. It is kept in
   * `CoachNotes.at` while the cue is up. Missing for a cue that points at nothing.
   */
  find?(s: CoachedWar): NonNullable<CoachNotes['at']> | null;
  /** It has been followed, or there is nothing left to do. */
  done(view: CoachView): boolean;
  /** It may come back, as the war goes on. */
  again?: boolean;
  /** Seconds of war it stays when nothing comes of it. Missing means 20. */
  most?: number;
  /** How fast the war goes meanwhile: times. */
  pace?: number;
}
/**
 * A cue as it is written down, knowing what kind of thing its own `find` gives. `next` keeps that promise: it sets `CoachNotes.at` from `find`
 * whenever a cue comes up, and asks nobody but that cue until the next.
 */
interface WrittenCue<Id extends CueId, Spot extends NonNullable<CoachNotes['at']>> extends Cue {
  id: Id;
  find?(s: CoachedWar): Spot | null;
  mark?(view: CueView<Spot>): Mark[];
  done(view: CueView<Spot>): boolean;
  say(view: CueView<Spot>): string;
}
/** A cue about one place. */
export type PlaceCue = WrittenCue<PlaceCueId, Point>;
/** A cue about a line from one place to another. */
export type LineCue = WrittenCue<LineCueId, [Point, Point]>;

/** What `build` can be told about the first war. */
export interface FirstWarOptions {
  /** The map stands on end, for a phone. */
  portrait?: boolean;
  /** The colours of the learner and the rival. */
  colors?: number[];
  seed?: number;
  /** They have played this one before, so go straight to the war. */
  again?: boolean;
}

/** Which parts of the screen are needed by now. False is not there yet. */
export interface Screen {
  /** The button Select all. */
  all: boolean;
  /** The barracks in the tray. */
  barracks: boolean;
  /** How strong everyone is. */
  powers: boolean;
  /** The day and the clock. */
  date: boolean;
  /** The castle in the tray. */
  castle: boolean;
  /** The walls in the tray. */
  wall: boolean;
}

/**
 * What happened instead of what the learner meant: a piece does not fit there (`spot`), a tap off the map (`off`), troops let go (`free`), a tap
 * where holding was needed (`tap`), or the map moved (`drag`).
 */
export type SlipKind = 'spot' | 'off' | 'free' | 'tap' | 'drag';
