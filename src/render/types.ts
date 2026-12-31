// What render.ts works with. Types only: nothing here runs.
//
// Places and distances are in map units, as in sim/types.ts, unless a field says that it is about the screen. Those are in CSS pixels, from the top
// left corner. Moments are seconds on the page's clock (`View.now`), and not on that of the war: what is only for show goes on while a war waits.
import type { Seen, SeenEvent } from '../seen.ts';
import type {
  Circle,
  DropKind,
  Obstacle,
  Outline,
  Piece,
  PlayerId,
  Point,
  Segment,
  ShowDuel,
  Troop,
  TroopId,
} from '../sim/types.ts';

// ---- what the page asks to be drawn ----------------------------------------------

/**
 * How the player looks at the war, and what they are doing with their hands. main.ts keeps one and is the only one to write to it, and render.ts
 * only reads it. A field marked `?` is missing until the first war begins, and most are null whenever there is nothing of the kind to show.
 */
export interface View {
  /** Which part of the map is on the screen. main.ts moves it for as long as the page is open. */
  readonly cam: Camera;
  /** Whose eyes these are, or null for somebody who only watches (the war behind the menu), who sees everything and has nothing in hand. */
  me: PlayerId | null;
  /** The page's clock at this frame. */
  now: number;
  /** How far this moment is from the last step of the war to the next: a share. Troops are drawn that far along. */
  lerp: number;
  /** Dark colours, because the device asks for them. It has nothing to do with the night in the war. */
  night: boolean;
  /** Reduced motion: no shaking, no flying about, nothing that moves only for show. */
  calm: boolean;
  /** The height in pixels of what covers the top of the screen on some phones. */
  top?: number;

  /** The troops picked up, ready for an order. A new set whenever that changes. */
  sel: Set<TroopId>;
  /** The ring that a finger held down draws round troops. */
  gather: GatherRing | null;
  /** The finger has just come down, and nothing has come of it yet. */
  touch?: Touchdown | null;
  /** What is about to be built, where it would go. */
  ghost: Ghost | null;
  /** With walls in hand: the ends of walls that a new one could join. */
  ends?: Point[] | null;

  /** Places just tapped. main.ts takes them out after 0.7 seconds. */
  pings: Ping[];
  /** The way the last order sent troops, shown for half a second. */
  trail?: Trail | null;
  /** Where the last order sent them, until most are there. */
  goal?: Goal | null;

  /** What the coach, the practice map or a mission points at. */
  marks?: Mark[];
  /** The slow duel of the practice map. The same as `State.duel`. */
  duel?: Seen<ShowDuel> | null;
  /** Online: what people are called, by seat. Empty for a computer. Null in any other war. */
  names?: readonly (string | null | undefined)[] | null;
}
/** A view with the size of the canvas, which is what `draw` takes. main.ts adds these for every frame. */
export interface Frame extends Readonly<View> {
  /** The width and height of the screen, in CSS pixels. */
  readonly W: number;
  readonly H: number;
  /** Pixels of the canvas to a CSS pixel, 2 at most. */
  readonly dpr: number;
}

/** Where the screen is on the map. */
export interface Camera {
  /** The place in the middle of the screen. */
  x: number;
  y: number;
  /** How near it is: pixels of the screen to a map unit. Around 1 while playing, and about 0.3 with the whole map in view. */
  z: number;
}
/** A place just tapped, and when. */
export interface Ping {
  x: number;
  y: number;
  t: number;
}
/** A streak from the middle of the troops that were sent (x0, y0) to where they go, and when it was. */
export interface Trail extends Ping {
  x0: number;
  y0: number;
}
/** The dashed ring round where troops were sent. */
export interface Goal extends Ping {
  /** Its radius. */
  r: number;
  /** Who was sent. Only main.ts asks, to see when they are there. */
  ids: ReadonlySet<TroopId>;
}
/** A finger on the screen: where, in pixels of the screen, and since when. */
export interface Touchdown {
  x: number;
  y: number;
  t: number;
}
/** The growing ring round a finger. All in pixels of the screen. */
export interface GatherRing {
  sx: number;
  sy: number;
  r: number;
  /** When it last caught somebody new, which makes the number above it jump. Missing until it has. */
  t?: number;
}

/** Why something cannot be put there, in words for the player, or '' when it can. */
export type Refusal = Obstacle | 'Out of walls';
/** Something about to be built or bombed. */
export type Ghost = PieceGhost | WallGhost;
/** Any piece but a wall, which goes down in one place. */
export interface PieceGhost {
  k: Exclude<Piece, 'wall'>;
  /** Where on the map. */
  x: number;
  y: number;
  /** The same place on the screen, where the words of `why` go. */
  sx: number;
  sy: number;
  why: Refusal;
}
/** A line of walls being drawn, or one loose piece under the mouse, which has no place on the screen and says nothing. */
export type WallGhost = {
  k: 'wall';
  /** The pieces it would take, each with the reason why it cannot be there. Missing, like '', means that it can. */
  plan: PlannedWall[];
  /** Where it joins walls that stand. */
  joins: Point[];
} & ({ sx: number; sy: number; why: Refusal } | { sx?: undefined; sy?: undefined; why?: undefined });
/** One piece of a line of walls that is being drawn. */
export interface PlannedWall extends Segment {
  why?: Refusal;
}

/** Something to look at. */
export type Mark = RingMark | RoofMark | LineMark;
/** A ring that beats round a place. */
export interface RingMark {
  at: Point;
  /** Its radius. */
  r: number;
  /** Words above it. */
  tag?: string;
  roof?: undefined;
  line?: undefined;
}
/** The name of a building, written over its roof. */
export interface RoofMark {
  at: Point;
  tag: string;
  /** How high its roof is above its middle. */
  roof: number;
  r?: undefined;
  line?: undefined;
}
/** A dotted line along which to build. */
export interface LineMark {
  line: [Point, Point];
  at?: undefined;
  r?: undefined;
  tag?: undefined;
  roof?: undefined;
}

// ---- colours -----------------------------------------------------------------------

/** One of the colours players wear. `Player.color` is its place in `LINES`. */
export interface PlayerColour {
  /** What the player reads. */
  name: string;
  /** The colour itself. */
  c: string;
  /** The colour of text on top of it. */
  on: string;
}
/** All other colours of the map, by day or by night (`View.night`). */
export interface Palette {
  /** Bare ground, as #rrggbb. */
  land: string;
  /** Beyond the edge of a map without a coast. */
  off: string;
  /** Deep water, and shallow water. */
  water: string;
  shoal: string;
  /** The short strokes on it. */
  foam: string;
  /** The slope down to the water, and the line along the shore. */
  bank: string;
  shore: string;
  /** The planks of a bridge, and what carries them. */
  deck: string;
  beam: string;
  /** Lines and text, and what shows through a gap in a piece. */
  ink: string;
  paper: string;
  /** A building that nobody owns. */
  none: string;
  /** Something that cannot be built there. */
  no: string;
  /** What the ground turns to near forests and ponds, and near hills: 'red,green,blue'. */
  moss: string;
  heath: string;
  /** The floor of a forest, and the line round it. */
  wood: string;
  copse: string;
  /** The lit and the shaded side of a tree, and its trunk. */
  tree: [lit: string, dim: string];
  bark: string;
  /** The flat tops of a hill and the rock face below each, from the lowest up. */
  hill: string[];
  cliff: string[];
  /** Edges and cracks in the rock. */
  crag: string;
  /** Tufts of grass on it. */
  tuft: string;
  /** How dark a shadow is: a share. */
  shade: number;
}

// ---- pieces ----------------------------------------------------------------------------

/** Everything with a look of its own, a key of `PIECES`: what one can build or call, and the places and things of the campaign. */
export type PieceName =
  | Piece
  | 'base'
  | 'post'
  | 'hive'
  | 'quarry'
  | 'tent'
  | 'palace'
  | 'tower'
  | 'manor'
  | 'gate'
  | 'coach'
  | 'crown'
  | 'wagon'
  | 'trolley'
  | 'jar'
  | 'cart';
/** How a piece looks: paths as SVG writes them, in map units round (0, 0). */
export interface PieceLook {
  /** Filled in its owner's colour, with a thick line round it. */
  body: string;
  /** Openings in it, which show paper. */
  gap?: string;
  /** More lines. */
  line?: string;
  /** A glint, only in the small pictures of the menus. */
  shine?: string;
  /** How far those pictures turn it, in degrees. */
  turn?: number;
  /** How many times as big it is on the map, for the campaign's own places. Missing for all others. */
  size?: number;
  /** Where on it the picture of its contents goes: the middle and the size. Only what holds something has one. */
  label?: [x: number, y: number, size: number];
}
/** The paths of a piece, ready to draw. */
export interface InkedPiece {
  body: Path2D;
  gap: Path2D;
  line: Path2D;
}
/** What a small picture can show: the contents of a crate, or `aim`, where an airstrike will land. */
export type Picture = DropKind | 'aim';
/** What `crate` needs to know. A wagon is a crate on wheels and a siege crate a bigger one, so it draws those by calling itself. */
export interface CrateLook {
  readonly k: DropKind;
  /** This is the crate on top of a wagon. */
  readonly box?: boolean;
  /** It has been made bigger already. */
  readonly grown?: boolean;
}

// ---- what only the campaign has ------------------------------------------------------------

/** A mission's ground to hold, `mission.zone` (campaign.ts). */
export interface Zone {
  x: number;
  y: number;
  r: number;
  /** Who stands there alone, or `NOBODY`. Missing before the first step. */
  who?: PlayerId;
  /** How far along they are: a share. Missing before the first step. */
  k?: number;
}
/** A tower going up, as `Campaign.site` tells it. */
export interface Rising {
  at: Point;
  /** Who builds it. */
  o: PlayerId;
  /** How much of it stands: a share. */
  k: number;
}

// ---- movement that is only for show ----------------------------------------------------------

/** A troop darts at its rival: when it began, and in which direction. */
export type Lunge = [since: number, ux: number, uy: number];
/** A troop on the screen in this frame. */
export interface Dot {
  t: Seen<Troop>;
  /** Where it is drawn, between two steps and in the middle of a lunge. */
  x: number;
  y: number;
  /** How many times its usual size it has. */
  r: number;
}
/** A piece that flies off when a base falls or somebody is out. */
export interface Bit {
  k: 'bit';
  /** Where it comes from. */
  x: number;
  y: number;
  /** How fast it flies, in map units a second. */
  vx: number;
  vy: number;
  /** Its radius at first. */
  r: number;
  /** Whose colour it has. */
  o: PlayerId;
}
/** The events that leave something on the map for a moment. */
export type LastingKind =
  'duel' | 'die' | 'hit' | 'take' | 'break' | 'build' | 'stand' | 'boom' | 'open' | 'turn' | 'out';
/** What every effect has. */
interface Fading {
  /** When it began, and for how many seconds it is seen. */
  t: number;
  d: number;
  /** Only a duel has the one, and only a hit or a takeover the other. They are here so that one may ask before looking at the kind. */
  trump?: boolean;
  id?: number;
}
/** Something that shows for a moment and fades: an event, or a bit that flies off. In `out`, `o` is whoever took the last base. */
export type Effect = (
  | Extract<SeenEvent, { k: Exclude<LastingKind, 'out'> }>
  | (Omit<Extract<SeenEvent, { k: 'out' }>, 'o'> & { o: PlayerId })
  | Bit
) &
  Fading;
/** An explosion that lights the ground: its place, and how far it shines. */
export type Flash = Circle;

// ---- the ground, painted ahead ------------------------------------------------------------------

/** A part of the map. */
export type Box = [left: number, top: number, right: number, bottom: number];
/** One flat top of a hill: where the rules have it, and how high the rock face below it is. */
export type Terrace = [x: number, y: number, radius: number, drop: number];
/** A crack in a rock face: where it begins, and how far from there it ends. */
export type Crack = [x: number, y: number, dx: number, dy: number];
/** Something worked out from a list of the terrain. It holds for as long as the war has this very list, and as long a one. */
interface From<List> {
  of: List;
  n: number;
}
/** What is drawn of all hills. */
export interface Relief extends From<Circle[]> {
  /** From the lowest top up, one for each of `RULES.hill.rings`. */
  steps: { rings: Terrace[]; cracks: Crack[] }[];
  /** Where grass grows on them. */
  tufts: Point[];
}
/** All trees: where each stands, and how many times its usual size it has. */
export interface Trees extends From<Circle[]> {
  all: [x: number, y: number, size: number][];
}
/** The shores of the lakes: `seam` where one lies in another lake and is no shore, `rim` everywhere else. */
export interface Shores extends From<Outline[]> {
  seam: Path2D;
  rim: Path2D;
}
/** The soft colours of the country, on a small picture. */
export interface Regions {
  /** Everything it was made from. It is made again when one of these changes. */
  of: unknown[];
  c: HTMLCanvasElement;
}
/** Where the ground takes after a forest, pond or hill: a circle, and the grid to add it to. */
export type Halo = [x: number, y: number, radius: number, grid: Float32Array];

/** Square pictures of the ground at one zoom. Tile (i, j) has the number `i * 4096 + j`. */
export interface Tiles {
  /** Pixels of the canvas to a map unit. */
  k: number;
  /** The zoom it was painted for, `Camera.z`, which says how much detail there is. */
  z: number;
  tiles: Map<number, HTMLCanvasElement>;
  /** The same tiles by night, and what lit each: `Lights.near` of then. */
  lit: Map<number, { c: HTMLCanvasElement; h: number }>;
  /** `Lights.seal` when all on the screen were last found to be right. Missing until then. */
  seal?: number;
}
/** All painted ground. */
export interface Scene {
  /** Everything it was painted from. All of it is painted afresh when one of these changes. */
  of: unknown[];
  /** The whole map in one small picture: `q` pixels to a map unit, and `far` map units of what lies round it on every side. */
  wide: { c: HTMLCanvasElement; q: number; far: number };
  /** The tiles for the zoom of now. */
  tiles: Tiles;
  /** Those of the zoom before, until the new ones cover the screen. */
  last: Tiles | null;
  /** The zoom at the last frame, and when it last changed. */
  z: number;
  moved: number;
}

// ---- light -------------------------------------------------------------------------------------------

/** The light in the sky. */
export interface Sky {
  /** How dark it is: a share. */
  night: number;
  /** Night comes within the hour, so tiles are made ready for it. */
  soon: boolean;
  /** How red the sky is: a share. */
  red: number;
}
/** Something that gives light, or the reach of a castle: that one's `castle` is its owner and 2 more, and 0 means a lamp. */
export type Lamp = [x: number, y: number, radius: number, castle: number];
/** All light on the ground. */
export interface Lights {
  all: Lamp[];
  /** A number that changes whenever any of them does. */
  seal: number;
  /** The same for what touches tile (i, j), with `k` pixels to a map unit. */
  near(i: number, j: number, k: number): number;
}
