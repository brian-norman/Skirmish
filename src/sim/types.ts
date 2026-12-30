// What a war is made of. Types only: nothing here runs.
//
// The state of a war is plain JSON. The same field names are in the wars saved in the browser, in the copy handed to a player who comes back to
// an online war, and in the recorded wars of test/golden.json. That is why they are short, and why they cannot change.
//
// Units, unless a field says otherwise:
//   a place or a distance   map units. A barracks is about 40 across, a map 1100 to 3000 wide. x runs right and y down, from the top left corner
//   a moment                seconds of war, on the clock `State.t`
//   an angle                radians, 0 to the right and growing clockwise as seen on screen
//   a share                 from 0 to 1
// A field marked `?` can be missing, and its comment says when. A field that belongs to another module than sim.ts says which.

// ---- who is who --------------------------------------------------------------

// Every id is a number, and so are teams and counts. A tag keeps them apart: handing over a troop's id where a player is meant does not compile
// (comparing the two does). Any plain number, an index or a literal, fits every one of them, so no code has to convert anything.
type Tagged<Name extends string> = number & { readonly __is?: Name };

/** A player: their place in `State.players`, or -1 (`NOBODY`) for no player, as in the owner of a grey building. */
export type PlayerId = Tagged<'player'>;
/** A side. In a war without teams everyone is on a side of their own, whose number is their player id. -1 is the side of whatever nobody owns. */
export type TeamId = Tagged<'team'>;
/** A troop, `Troop.id`. All ids of things on the map come from the one counter `State.next`, so 0 is never used and can mean none. */
export type TroopId = Tagged<'troop'>;
/** A building, `Struct.id`. */
export type StructId = Tagged<'struct'>;
/** A piece of wall, `Wall.id`. */
export type WallId = Tagged<'wall'>;
/** A crate or wagon, `Drop.id`. */
export type DropId = Tagged<'drop'>;

// ---- shapes on the map ---------------------------------------------------------

/** A place on the map. */
export type Point = [x: number, y: number];
/** A round piece of forest or hill: its middle and its radius. A forest or a range of hills is several that overlap. */
export type Circle = [x: number, y: number, radius: number];
/** A bridge: its middle, and the direction (one unit long) in which one walks across. `RULES.bridge` has its size. */
export type Bridge = [x: number, y: number, ux: number, uy: number];
/** A shore: the corners of a closed line round land or water. The last corner joins up with the first, and the line never crosses itself. */
export type Outline = Point[];
/** A straight line between two ends, as a piece of wall is. */
export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
/** A turn on the way to somewhere. */
export type Waypoint = [
  x: number,
  y: number,
  /** From how near it counts as reached. Without it 5, which is what the way through a gap in a wall uses. */
  near?: number,
  /** Only in saves from when there were boats: this stretch is sailed. */
  boat?: number | boolean,
];
/** Anything that finds its own way round water: a troop, or a wagon on its way home. */
export interface Walker {
  id: TroopId | DropId;
  x: number;
  y: number;
  /** Where it is going. */
  tx: number;
  ty: number;
  /** The turns still to take before it goes straight for (tx, ty), or null when it does already. */
  wp?: Waypoint[] | null;
}

// ---- the kinds of things ---------------------------------------------------------

/** Buildings. A base trains troops and keeps its owner in the war, a barracks trains troops, a castle gives those near it an extra die. */
export type StructKind = 'base' | 'barracks' | 'castle';
/** What a player can have in their tray and put on the map. A `strike` is an airstrike. */
export type Piece = 'barracks' | 'castle' | 'wall' | 'strike';
/** What one of the crates that come down through the war holds: troops, an airstrike, a burst of speed, or rivals who change sides. */
export type CrateKind = 'reinforce' | 'strike' | 'rush' | 'turncoat';
/** Whatever can lie on the map with a ring round it: a crate, a wagon to walk home, or the siege crate of the endgame. */
export type DropKind = CrateKind | 'wagon' | 'siege';
/** The outline of a country, a key of `SHAPES`. */
export type ShapeName =
  | 'plains'
  | 'valley'
  | 'island'
  | 'bay'
  | 'narrows'
  | 'headlands'
  | 'mere'
  | 'continents'
  | 'isles'
  | 'ragged'
  | 'peak'
  | 'wildwood'
  | 'moat';
/** What grows in a country, a key of `CLIMATES`. */
export type ClimateName = 'meadow' | 'forest' | 'highland' | 'lakes' | 'ranges' | 'fens';

// ---- the state -------------------------------------------------------------------

/** A war at one moment: all there is to know to go on with it, alike in every browser. `create` or `blank` makes one, `step` moves it on. */
export interface State {
  /** The version of this layout. Always 1, and nothing reads it. */
  v: number;
  /** Steps taken so far, thirty to a second. */
  n: number;
  /** The number the map was made from. Nothing reads it once the map is there. */
  seed: number;
  /** Where the random numbers have got to. Only `rnd` touches it, but for the campaign, which sets it once at the start. */
  rng: number;
  /** The clock: seconds since the war began. */
  t: number;
  /** Mornings so far, so 0 is the first day. */
  day: number;
  /** Seconds since the last round of dice. At `RULES.battleTick` comes the next. */
  battle: number;
  /** The width of the map. */
  w: number;
  /** The height of the map. */
  h: number;
  /** The id that the next new thing on the map gets. */
  next: number;
  /** Who won, or null while the war is on. In teams it names one of the winners, so ask `ally(s, s.over, me)`. */
  over: PlayerId | null;
  /** Everyone who began the war, also those who are out. A player's id is their place in this list. */
  players: Player[];
  /** Everyone alive. The order counts: it decides who goes first. */
  troops: Troop[];
  /** Every building, grey ones too. */
  structs: Struct[];
  /** Every piece of wall that stands. Whoever changes the list replaces it, or tells `cache`. */
  walls: Wall[];
  /** The middle of the river, from one end to the other. Empty without one. Replaced and never edited, as `coast` and `lakes` are: what follows from them is remembered. */
  river: Point[];
  bridges: Bridge[];
  /** Forests, which hide whoever is inside. */
  woods: Circle[];
  /** Hills. Each circle has the steps of `RULES.hill.rings`. */
  hills: Circle[];
  /** The outline of the land, with deep sea outside it. Empty when the land fills the map. */
  coast: Outline;
  /** The outlines of the lakes, which nobody can cross. */
  lakes: Outline[];
  /** Crates and wagons, falling or on the ground. */
  drops: Drop[];
  /** Airstrikes that have been called and not landed yet. */
  bombs: Bomb[];
  /** When the next crate comes. Scripted wars set it out of reach, 1e9. */
  nextDrop: number;
  /** Who wears the crown for being much the strongest, or `NOBODY`. */
  crown: PlayerId;
  /** The two pieces everyone will be offered tomorrow morning, shown a day ahead. Null before the first morning. */
  morrow: Offer | null;
  /** When the endgame began, or null before it. */
  final: number | null;
  /** When the next siege crate lands. Only means something in the endgame. */
  siegeAt: number;
  /** What has happened since the page last looked. Whoever draws, sounds and reports reads it each frame, and then it is emptied. */
  ev: GameEvent[];
  /** The computer's (ai.ts): for each player, the seconds until it thinks again. Null before its first step, missing in the oldest saves. */
  clocks?: number[] | null;
  /** The kinds of crate still to come before they are shuffled again, the next one last. Null before the first, missing in the oldest saves. */
  crates?: (CrateKind | 'wagon')[] | null;
  /** What kind of country this is. Null on a map made by hand, missing in the oldest saves. */
  place?: Place | null;
  /** The war is played in teams. Missing when it is everyone for themselves. */
  teams?: boolean;
  /** Things happen by a script (campaign.ts, tutorial.ts): no crown, last stand or endgame comes by itself. Missing in any other war. */
  scripted?: boolean;
  /** How fast troops wade here, as a share of their usual speed, where a map of the campaign has a river unlike the usual one. */
  wade?: number;
  /** Online (net.ts): seconds the world has been holding still this morning for people to choose. */
  hold?: number;
  /** The campaign's (campaign.ts): which mission this is, and how far along. Missing in any other war. */
  mission?: Mission;
  /** The coach's (coach.ts): how far the learner has come. Only in the first war. */
  coach?: CoachNotes;
  /** The practice map's (tutorial.ts): the slow duel being shown, which render.ts draws. It is not part of the war. */
  duel?: ShowDuel | null;
  /** The practice map's: which step `from` is about. */
  at?: number;
  /** The practice map's: when that step began. */
  from?: number;
  /** The practice map's: when a rival with nothing to do may next come looking for the learner. */
  hunt?: number;
  /** The practice map's: the squad that walks into the ambush has set out. */
  lured?: boolean;
}

/** A war that is a mission. What campaign.ts works on. */
export type MissionWar = State & { mission: Mission };
/** The first war, with the coach. What coach.ts works on. */
export type CoachedWar = State & { coach: CoachNotes };

/** The two pieces to choose between on a morning. */
export type Offer = [Piece, Piece];
/** A country: its shape, and its climate or `mixed` when each region has its own. An old save may name a shape that is no more, until `fit` has seen it. */
export type Place = [shape: ShapeName, climate: ClimateName | 'mixed'];
/** How many of each piece somebody has to put on the map. */
export type Inventory = Record<Piece, number>;

/** Somebody in the war, a person or a computer. */
export interface Player {
  /** Their place in `State.players`. */
  id: PlayerId;
  /** Their side. Their own id, unless the war is played in teams. */
  team: TeamId;
  /** Which of the game's colours they wear, a place in the list `LINES` of render.ts. */
  color: number;
  /** The computer plays for them. Online it takes over from whoever is away, and hands back. */
  ai: boolean;
  /** Still in the war, with a base to their name. */
  alive: boolean;
  /** What is in their tray. */
  inv: Inventory;
  /** What they can choose from this morning, or null when they have chosen. */
  offer: Offer | null;
  /** How many times as fast their buildings train because they are behind in a duel, from 1 to `RULES.behind.most`. */
  spur: number;
  /** Rivals they have killed. */
  kills: number;
  /** Troops they have lost. */
  lost: number;
  /** Buildings they have taken. */
  taken: number;
  /** Who took their last base, or `NOBODY` while they are in the war or if they gave up. */
  by: PlayerId;
  /** Whose mind the computer has, a key of `MINDS` in ai.ts: a character of the campaign, or the rival of the first war. Null for anybody else, missing in the oldest saves. */
  mind?: string | null;
  /** They are making a last stand: down to one base and far outnumbered, they roll an extra die near it. Missing in the oldest saves. */
  stand?: boolean;
  /** When that last stand began, 0 when they are due another. Missing in the oldest saves. */
  stood?: number;
  /** When their siege power runs out, a day in which walls break fast. 0 without. Missing in the oldest saves. */
  siege?: number;
  /** When their double time from a crate runs out. 0 without. Missing in the oldest saves. */
  rush?: number;
  /** Crates and wagons they have opened. Missing in the oldest saves. */
  opened?: number;
  /** The walls they have lost, to be built again at dawn if they mend, and drawn as rubble until then. Missing until there are any. */
  rubble?: Rubble[];
  /** Where they finished: 2 is second. Missing while they are in the war. */
  place?: number;
  /** They gave up. Missing if not. */
  gave?: boolean;

  // Tricks that only characters and their pupils in the campaign have (`trait` and `GIFTS` in campaign.ts). All are missing in any other war.
  /** Has broken walls back at dawn. */
  mends?: boolean;
  /** Opens crates `RULES.supply.quick` times as fast. */
  quick?: boolean;
  /** Walks a wagon home twice as fast. */
  hauls?: boolean;
  /** Needs a shorter run-up for a charge. */
  drill?: boolean;
  /** How many times as fast their buildings train. */
  pace?: number;
  /** What a character is called, in full. */
  name?: string;
  /** What a character is called where there is little room. */
  short?: string;

  // The computer's own (ai.ts), missing until it needs them.
  /** How it plays, a key of `TEMPERS` in ai.ts. A save or another player's copy may name one that is not there. */
  temper?: string;
  /** How sharply a character plays: 1 like the level normal, 1.3 like hard, 0.7 like easy. */
  sharp?: number;
  /** The attacks it has under way. */
  plans?: AttackPlan[];
  /** Who last took something of theirs, and will hear from them. */
  grudge?: PlayerId;
  /** The buildings they had when they last thought, to notice what is missing. */
  had?: StructId[];
}
/** The two ends of a wall that is gone. */
export type Rubble = [x1: number, y1: number, x2: number, y2: number];

/** A troop: one soldier, a dot on the map. */
export interface Troop extends Walker {
  id: TroopId;
  /** Who it belongs to. Always a player, never `NOBODY`. */
  o: PlayerId;
  /** Where it stands. */
  x: number;
  y: number;
  /** Where it stood before this step, so that drawing can move it smoothly. */
  px: number;
  py: number;
  /** Where it was sent. When it has arrived this is its post, which it goes back to after helping others. */
  tx: number;
  ty: number;
  /** Which way it faces. A blow from the side or from behind earns whoever strikes an extra die. */
  a: number;
  /** It has an order and is on its way. When false it is idle: at its post, or looking after the neighbourhood. */
  moving: boolean;
  wp: Waypoint[] | null;
  /** The rival wall that stops it, and that it is breaking, or 0. */
  wall: WallId;
  /** Seconds until it looks for another gap in a wall. At or below 0 it may. */
  wait: number;
  /** The least distance to its goal so far, to notice that it is not getting any nearer. 1e9 at the start of a stretch. */
  best: number;
  /** Seconds for which it has not come nearer. After a few it gives up. */
  stuck: number;
  /** How far it has run without a stop. A long run makes the next blow a charge. Missing in the oldest saves. */
  run?: number;
  /** What it stands on: 1 (`WOOD`) in a forest, otherwise 0. Missing in the oldest saves until it is looked at. */
  land?: number;
  /** How many steps up a hill it stands, 0 on the flat. Missing in the oldest saves until it is looked at. */
  high?: number;
  /** 1 while it is idle and sees a rival, otherwise 0. Missing in the oldest saves until it is looked at. */
  alert?: number;
  /** Trouble nearby that it is going to, although idle, or null. Missing in the oldest saves until the first round of dice. */
  aid?: Aid | null;
  /** The rival wall near its post that it is pulling down, although idle, or 0. Missing in the oldest saves until the first round of dice. */
  raze?: WallId;
  /** It has just been killed, and is taken off the map before the step is over. Missing in the oldest saves. */
  dead?: boolean;
  /** Only in saves from when there were boats: it is at sea. `fit` takes it away. */
  sail?: number | boolean;
}
/** Where an idle troop is needed. `crossing` is 1 when the rival is wading, and is met on the bank and not in the water. */
export type Aid = [x: number, y: number, crossing: number];

/** A building. */
export interface Struct {
  id: StructId;
  k: StructKind;
  /** Whose it is. `NOBODY` when it is grey, for anyone to take. */
  o: PlayerId;
  x: number;
  y: number;
  /** How far along the next troop is: a share. The practice map sets it far below 0, so that a building never trains anyone. */
  spawn: number;
  /** Who is taking it, or `NOBODY`. */
  capBy: PlayerId;
  /** How far the taking is: a share. */
  cap: number;
}

/** A piece of wall. Its owner and their team walk through it, and everyone else has to break it. */
export interface Wall extends Segment {
  id: WallId;
  /** Whose it is. */
  o: PlayerId;
  /** How much it can still take, `RULES.wall.hp` when new. At 0 it is gone. */
  hp: number;
}

/**
 * Something that came down by parachute and lies on the map with a ring round it (`ringOf`). Whoever has the ring to themselves for long enough
 * gets it. Most are crates, opened on the spot. A wagon has to be walked to a base first, and a siege crate is the big one of the endgame.
 */
export interface Drop {
  id: DropId;
  k: DropKind;
  x: number;
  y: number;
  /** When it lands. Until then it is only announced. */
  at: number;
  /** Who is opening it, or walking a wagon home, or `NOBODY`. */
  capBy: PlayerId;
  /** How far the opening is, or hitching up to a wagon: a share. A wagon at 1 is on the move. */
  cap: number;
  /** Rivals are in the ring together, so nothing happens. Missing until it has landed. */
  mixed?: boolean;
  /** It is opened or has rotted away, and is taken off the map before the step is over. */
  gone?: boolean;
  /** Whose hoard it is part of, in the campaign: they guard it, and never open it. */
  own?: PlayerId;

  // Only a wagon has these, and only once somebody has been there.
  /** When it was last left alone. From then on it rots. The campaign also sets it, for things that must stay. */
  left?: number;
  /** Who walked it last. */
  had?: PlayerId;
  /** The base it is going to, or null while that is open. */
  to?: StructId | null;
  /** Where that base is, set together with `to`. */
  tx?: number;
  ty?: number;
  /** The turns on the way there, as a troop has them. */
  wp?: Waypoint[] | null;
  /** The rival wall it is standing in front of, or 0. */
  bar?: WallId;
  /** How many times the usual speed it goes at. Missing means once. */
  v?: number;

  // The campaign's (campaign.ts): part of a hoard that a band is running off with.
  /** Who carries it. */
  band?: TroopId[];
  /** Which place on their round they are going to. */
  leg?: number;
  /** When they last set out. */
  set?: number;
}

/** An airstrike on its way down. */
export interface Bomb {
  id: number;
  /** Who called it. */
  o: PlayerId;
  x: number;
  y: number;
  /** When it lands. */
  at: number;
  /** It has landed, and is taken out of the list before the step is over. */
  gone?: boolean;
}

// ---- what other modules keep in the state --------------------------------------------

/** An attack that the computer has under way (`march` and `follow` in ai.ts). */
export interface AttackPlan {
  /** The building it goes for. */
  to: StructId;
  /** Everyone who takes part. */
  ids: TroopId[];
  /** Those of them who go round to come in from the side and have yet to turn in. */
  wing: TroopId[];
  /** Where they turn in, or null without a wing. */
  at: Point | null;
  /** When they turn in at the latest. */
  by: number;
}

/** Notes that the campaign's scripts keep for one character: the foe's are on the mission, a friend's under `pals`. */
export interface ScriptNotes {
  /** The day whose march has been called together. */
  muster?: number;
  /** Who is lined up to set off. */
  band?: TroopId[];
  /** Where they are going, and where the second part of them is. */
  off?: [x: number, y: number, x2: number, y2: number];
  /** How many columns have set off. */
  sent?: number;
  /** The small bands that are out, each after one crate or building. */
  jobs?: ScriptJob[];
  /** Who has swarmed out. */
  out?: TroopId[];
  /** Where they swarmed to, as "x,y", or null when they are at home. */
  to?: string | null;
}
/** A small band and what it is after. */
export interface ScriptJob {
  k: 'crate' | 'post';
  /** The crate or building. */
  id: DropId | StructId;
  x: number;
  y: number;
  ids: TroopId[];
  /** The forest they wait in first, until they have been there. */
  via?: Point | null;
  /** When they set out. */
  at: number;
}
/** A mission of the campaign under way. */
export interface Mission extends ScriptNotes {
  /** Which one, `id` in `MISSIONS`. */
  id: string;
  /** The keys of everything that happens once and has happened. */
  said: string[];
  /** It is played by the rules of an ordinary war, endgame, wagons and tempers included. */
  real?: boolean;
  /** How hard the foe is: how many it has, how fast it trains and how sharp it is. Around 1. */
  push?: number;
  /** Why it was won or lost, in words for the player. */
  why?: string;
  /** Whose music plays, when it is not the usual. */
  tune?: string;
  /** 1 once two characters have had their talk. */
  chat?: number;
  /** The answer that is still to come in that talk. */
  reply?: { at: number; line: [who: string, line: string, mood?: string] } | null;
  /** The buildings that a foe who leaves others alone had from the start. */
  own?: StructId[];
  /** The notes of friends and other rivals, by player. */
  pals?: Record<PlayerId, ScriptNotes>;
  /** When a friend changed sides, in the mission where one does. */
  turned?: number;
  /** Whatever else a single mission counts. campaign.ts has no types yet that say which. */
  [progress: string]: unknown;
}

/** What the coach of the first war remembers. The prompts are `BASICS` and `CUES` in coach.ts. */
export interface CoachNotes {
  /** Which of the basics the learner is at. Their number once all are done. */
  i: number;
  /** The grey barracks to take, and the place to build on. */
  post: Point;
  spot: Point;
  /** This one is done, and the card that says so is still up. */
  well: boolean;
  /** When each cue was last over, by its id. */
  told: Record<string, number>;
  /** The id of the cue that is up, or null. */
  now: string | null;
  /** When it came up. */
  from: number;
  /** Until when there is quiet. */
  rest: number;
  /** What the learner had in their tray when it came up. Missing until the first cue. */
  n?: Inventory;
  /** What it points at: a place, or the two ends of a line. Missing until the first cue. */
  at?: Point | [Point, Point] | null;
  /** When the basics were done and the rival woke up. */
  free?: number;
  /** The first morning's offer has been dealt by hand. */
  card?: boolean;
  /** The day of the rival's last visit. */
  visit?: number;
}

/** Two troops who walk up to each other and roll, over and over, to show how dice work (tutorial.ts). */
export interface ShowDuel {
  x: number;
  y: number;
  /** The dice of each round, ours and then theirs. */
  rounds: [ours: number[], theirs: number[]][];
  /** Who stands higher in each round: 0 we, 1 they. */
  up?: number[];
  /** Which round it is. */
  n: number;
  /** Real seconds into this round. */
  t: number;
  /** The page's clock when it was last moved on, 0 when it starts afresh. */
  last: number;
  /** Every round has been shown. */
  over: boolean;
}

// ---- wars saved by older versions -----------------------------------------------------

type Late<Whole, Name extends keyof Whole> = Omit<Whole, Name> & Partial<Pick<Whole, Name>>;
/** A player as any version may have saved them. */
export type SavedPlayer = Late<Omit<Player, 'inv'>, 'team' | 'spur' | 'by'> & {
  inv: Late<Inventory, 'strike'>;
};
/** A war as any version may have saved it. `fit` turns it into a `State`. */
export type SavedState = Late<
  Omit<State, 'players'>,
  | 'coast'
  | 'lakes'
  | 'woods'
  | 'hills'
  | 'bridges'
  | 'drops'
  | 'bombs'
  | 'nextDrop'
  | 'crown'
  | 'morrow'
  | 'final'
  | 'siegeAt'
> & { players: SavedPlayer[] };

// ---- commands -------------------------------------------------------------------------

/**
 * What a player can do, as it travels to everyone else. `apply` takes anything at all and does nothing with what is not one of these, so this is
 * what to send and not what to expect. Places are in map units.
 */
export type Command =
  /** Send troops somewhere: those that `pack` wrote down, or '*' for all of them. */
  | [k: 'go', x: number, y: number, who: string]
  /** Put a building on the map, or call an airstrike. */
  | [k: 'put', piece: Exclude<Piece, 'wall'>, x: number, y: number]
  /** Lay pieces of wall, sixty at most, each up to `RULES.wall.length` long. */
  | [k: 'wall', walls: Rubble[]]
  /** Take the first or the second of the morning's two pieces. */
  | [k: 'pick', which: 0 | 1]
  /** Give up, which only the endgame allows. */
  | [k: 'yield'];

/** What came of `order`: where they were sent (the middle of a building, if there is one there) and how many. */
export interface OrderResult {
  x: number;
  y: number;
  n: number;
}
/** Why something cannot be put somewhere, in words for the player, or '' when it can. */
export type Obstacle =
  | ''
  | 'Off the map'
  | 'Water'
  | 'Trees are in the way'
  | 'Something is here'
  | 'Inside a rival gate'
  | 'A wall is here'
  | 'Troops are here';

// ---- events -----------------------------------------------------------------------------

/** One side of a clash: whose troop, the best of its dice, how many extra dice it had, and which troop. */
export type DuelSide = [who: PlayerId, best: number, extra: number, id: TroopId];

/**
 * Everything that can happen, and what is told about it. The simulation tells the first part, campaign.ts and tutorial.ts the second (and some of
 * the first). A new event only needs its line here. In all of them `x` and `y` are where, and `o` is who it is about.
 */
export interface EventMap {
  /** A morning. */
  day: { day: number };
  /** A building has trained a troop. `id` is the building. */
  spawn: { id: StructId };
  /** Two troops clash, `a` and `b`, with (ux, uy) the way from `a` to `b`. `w` is 0 when `a` wins, 1 when `b` does and -1 when neither. `trump`: a tie decided by having more reasons for an extra die. */
  duel: {
    x: number;
    y: number;
    a: DuelSide;
    b: DuelSide;
    ux: number;
    uy: number;
    w: -1 | 0 | 1;
    trump: boolean;
  };
  /** A troop falls. */
  die: { x: number; y: number; o: PlayerId };
  /** A troop strikes a wall. `o` owns the wall, `id` is the wall and `by` the troop. */
  hit: { x: number; y: number; o: PlayerId; id: WallId; by: TroopId };
  /** A wall is gone. `o` owned it. */
  break: { x: number; y: number; o: PlayerId };
  /** Broken walls of `o` stand again, `n` of them. */
  mend: { o: PlayerId; n: number };
  /** A player has put up a building. */
  build: { x: number; y: number; o: PlayerId };
  /** A building, `id`, of kind `b`, goes from `was` (or `NOBODY`) to `o`. `prize`: how many troops that brought at once, for robbing whoever wears the crown. */
  take: { id: StructId; x: number; y: number; o: PlayerId; was: PlayerId; b: StructKind; prize: number };
  /** `who` is out of the war. `by` took their last base, or is the strongest rival when they gave up (`gave`). */
  out: { who: PlayerId; by: PlayerId; x: number; y: number; gave: boolean };
  /** The war is over, and `who` won. */
  over: { who: PlayerId };
  /** The crown goes from `was` to `o`. Either can be `NOBODY`. */
  crown: { o: PlayerId; was: PlayerId };
  /** A last stand begins, or ends. The place is their base. */
  stand: { o: PlayerId; on: boolean; x: number; y: number };
  /** The endgame begins. */
  final: Record<never, never>;
  /** The siege power of `o` has run out. */
  spent: { o: PlayerId };
  /** A crate or wagon is announced. */
  drop: { x: number; y: number; kind: DropKind };
  /** A crate is open, or a wagon home. `n`: how many troops that gave. `from`: whose they were, if they changed sides, otherwise `NOBODY`. */
  open: { x: number; y: number; o: PlayerId; kind: DropKind; n: number; from: PlayerId };
  /** `o` begins to walk a wagon home. `was` had it before them, or `NOBODY`. */
  haul: { id: DropId; x: number; y: number; o: PlayerId; was: PlayerId };
  /** A troop has changed sides, to `o`. */
  turn: { x: number; y: number; o: PlayerId };
  /** An airstrike is called. */
  aim: { x: number; y: number; o: PlayerId };
  /** An airstrike lands. */
  boom: { x: number; y: number; o: PlayerId };

  /** Something is said, or shown in words. `who`: the character who says it, with a face in this `mood`. `big`: for a big moment. */
  say: { text: string; o: PlayerId; big?: boolean; who?: string; mood?: string };
  /** Somebody joins the player's side. The camera goes there, if there is a place. */
  join: { o: PlayerId; x?: number; y?: number };
  /** A friend turns on the player. */
  betray: { o: PlayerId; x: number; y: number };
}
export type EventKind = keyof EventMap;
/** One event: its kind `k`, and what `EventMap` says about that kind. Checking `k` is enough to know the rest. */
export type GameEvent = { [Kind in EventKind]: { k: Kind } & EventMap[Kind] }[EventKind];

// ---- rules and maps -----------------------------------------------------------------------

/** What `RULES` says about a kind of building. */
export interface BuildingRules {
  /** Its radius. */
  r: number;
  /** Hours of the war that taking it lasts. */
  captureHours: number;
  /** How near one must be to take it. */
  attackRadius: number;
  /** Hours of the war it needs to train a troop. Missing when it trains nobody. */
  spawnHours?: number;
  /** How many troops it makes room for. Missing when it makes none. */
  houses?: number;
}
/** What `RULES` says about a castle. */
export interface CastleRules extends BuildingRules {
  /** How near a castle one gets its extra die. */
  aura: number;
}

/** A kind of country, by the outline of its land. */
export interface Shape {
  /** What the player reads. */
  name: string;
  /** How often it is drawn, compared to the others. */
  odds: number;
  /** Its height as a share of its width, instead of the usual 0.74. */
  ratio?: number;
  /** How much wider than usual it is: times. */
  size?: number;
  /** It has a sea round it: 0 is an oval, 1 nearly a rectangle. */
  coast?: number;
  /** How many bays bite into it, at most one for each player. */
  bays?: number;
  /** It has one great lake in the middle. */
  mere?: boolean;
  /** It is built of parts, by the entry of this name in `LANDS`. */
  land?: LandName;
  /** The landmark in its middle. */
  heart?: 'peak' | 'wildwood' | 'moat';
  /** It never has an ordinary river. */
  dry?: boolean;
}
/** The shapes that are built of parts. */
export type LandName = 'continents' | 'isles' | 'ragged';
/** What grows in a country. */
export interface Climate {
  /** What the player reads. */
  name: string;
  /** How often it is drawn, compared to the others. Missing means 1. */
  odds?: number;
  /** How many more forests each seat gets than usual. */
  woods: number;
  /** How many more hills each seat gets than usual. */
  hills: number;
  /** How many lakes each seat gets. */
  lakes: number;
  /** How likely a river is. */
  river: number;
  /** Its forests are big. */
  big?: boolean;
  /** The form most of its hills have. */
  form?: HillForm;
  /** Its lakes are many and small. */
  ponds?: boolean;
}
/** Hills come in these forms, `HILLS`. */
export type HillForm = 'pair' | 'tor' | 'ridge' | 'horns' | 'range';
/** Forests come in these forms, `WOODS`. */
export type WoodForm = 'clump' | 'grove' | 'belt' | 'great';
/** Makes a hill, a forest or a lake as circles round (0, 0), a new one at every try. After many tries it may choose something smaller. */
export type Growth = (s: State, tries: number) => Circle[];
/** How far inside the land a place is, below 0 in the sea. */
export type Field = (x: number, y: number) => number;
/** A country built of parts: its land, and where things go on it. */
export interface Land {
  field: Field;
  /** Which region a seat belongs to. Missing when regions lie between seats, as on any other map. */
  group?: (seat: number) => number;
  /** Where the grey barracks go, one for each gap between two bases. Holes in the list, or none at all, mean the usual place. */
  posts?: Point[];
  /** In which directions from the middle the grey castles stand. Missing means one in the middle. */
  castles?: number[];
}

/** What `blank` needs to know. */
export interface BlankOptions {
  /** How many players. */
  players: number;
  w: number;
  h: number;
  seed?: number;
  /** A colour for each player, or null for the first ones in order. */
  colors?: number[] | null;
  /** The first player is a person. False makes everyone a computer. */
  human?: boolean;
}
/** What `create` can be told. The rest is up to the seed. */
export interface CreateOptions extends Partial<Omit<BlankOptions, 'w' | 'h'>> {
  /** The shape of the country, or null for any. */
  shape?: ShapeName | null;
  climate?: ClimateName | 'mixed' | null;
  /** A side for each player, or null for everyone against everyone. */
  teams?: TeamId[] | null;
}

// ---- lookup tables --------------------------------------------------------------------------
// Worked out from the state and kept outside it. All of them can be thrown away at any time and come back alike.

/** A map divided into squares. Square (i, j) is number `i * rows + j`. */
interface Squares {
  cols: number;
  rows: number;
}
/** Everything remembered about one state. Each part is made when first asked for, and again when what it is about has changed. */
export interface Cache {
  /** Null when the walls have changed. */
  walls: WallGrid | null;
  /** The list of walls that `walls` was made from. */
  list?: Wall[];
  /** Filled anew in every step, before anyone moves or fights. */
  troops: TroopGrid | null;
  ground?: GroundGrid;
  wet?: RiverGrid;
  chart?: SeaChart;
}
/** Which walls are near each square. */
export interface WallGrid extends Squares {
  cells: Wall[][];
  byId: Map<WallId, Wall>;
}
/** Where a forest or a hill may be. */
export interface GroundGrid extends Squares {
  /** What it was made from, and how long those lists were then. */
  woods: Circle[];
  hills: Circle[];
  nw: number;
  nh: number;
  /** 1 when a forest reaches into the square, plus 2 when a hill does. */
  cells: Uint8Array;
  /** The circles of forest that reach into a square, once somebody has asked. */
  inWoods: Circle[][];
  /** The same for hills. */
  onHills: Circle[][];
}
/** Where the river is. */
export interface RiverGrid extends Squares {
  /** What it was made from. */
  river: Point[];
  /** Half the width of the river. */
  half: number;
  /** 0 not looked at yet, 1 dry, 2 wet, 3 both. */
  cells: Uint8Array;
}
/** Where deep water is, and the ways round it. */
export interface SeaChart extends Squares {
  /** What it was made from, and how many lakes there were then. */
  coast: Outline;
  lakes: Outline[];
  n: number;
  /** 0 not looked at yet, 1 land, 2 water, 3 both. */
  cells: Uint8Array;
  /** How far the shore is at least from anywhere in the square, 0 until somebody asks. */
  clear: Float32Array;
  /** Null until somebody asks for a way. */
  ways: Ways | null;
  /** The shores as `dryWay` goes through them. Missing until it is asked. */
  lines?: ShoreLine[];
}
/** A shore as numbers, four to each stretch (both ends), and the box round it. */
export interface ShoreLine {
  v: Float64Array;
  box: [left: number, top: number, right: number, bottom: number];
}
/** A place where a detour can turn, the direction in which people spread out there, and from how near it counts as reached. */
export type Turn = [x: number, y: number, sideX: number, sideY: number, near: number];
/** The quickest ways between all places where a detour can turn. */
export interface Ways {
  /** Changes with the number of bridges and the speed of wading. */
  key: number;
  river: Point[];
  bridges: Bridge[];
  P: Turn[];
  /** The time from one to another, in units of dry walking. 1e9 when there is no way. */
  far: number[][];
  /** The first turn to take from one to another, as a place in `P`. */
  via: number[][];
}
/** The quickest way between two places. */
export interface Way {
  /** Its time in units of dry walking, 1e9 or more when there is no way. */
  cost: number;
  /** Its first and last turn, as places in `Ways.P`, or -1 when straight is best. */
  a: number;
  b: number;
}
/**
 * Troops by square. A troop is its place `q` in `State.troops`. Each square is a chain: `head` has its first troop and `next` the one after
 * each, -1 at the end. `close` and `link` are the same in squares half as wide.
 */
export interface TroopGrid extends Squares {
  /** How many troops it was filled with. */
  n: number;
  /** How far two troops can have been apart then, and still be in each other's way now. */
  reach: number;
  head: Int32Array;
  /** Which teams are in each square, one bit each. */
  sides: Int32Array;
  next: Int32Array;
  /** Which square each troop was in when it was filled. */
  cell: Int32Array;
  /** Where each troop stands now. */
  x: Float64Array;
  y: Float64Array;
  closeRows: number;
  closeCols: number;
  close: Int32Array;
  link: Int32Array;
  /** Which small square each troop was in. */
  spot: Int32Array;
  /** How many troops the small squares were filled with. */
  m: number;
}
