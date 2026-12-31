// What a computer player goes by, and what it knows when it gives orders. Types only: nothing here runs.
//
// A computer is made of up to three layers, each over the one before: its level (`Level`), the mind of a character (`Mind`), and in an ordinary
// war a temper (`Temper`). `brainOf` lays them together into one `Brain` each time a player thinks, and everything after
// that reads only the `Brain`.
//
// Units are those of sim/types.ts: map units, seconds of war, and shares from 0 to 1. A day is `RULES.daySeconds`.
import type { CharacterId } from '../campaign/state.ts';
import type {
  Drop,
  Inventory,
  Player,
  PlayerId,
  State,
  Struct,
  StructKind,
  Troop,
  TroopId,
} from '../sim/types.ts';

/** The levels a player can choose. The level of a war is any key of `LEVELS`, which the instruments may add to. */
export type LevelName = 'easy' | 'normal' | 'hard';
/** Who has a mind of their own: the characters of the campaign, and the rival of the first war (coach.ts). */
export type MindName = CharacterId | 'novice';
/** The ways a rival in an ordinary war can play. */
export type TemperName = 'raider' | 'warlord' | 'builder' | 'warden' | 'prowler' | 'engineer' | 'looter';

/**
 * How much more than usual somebody fancies each piece in the morning, below 0 for less. The usual is from about 1 to 3 (`chooseMorningPiece`), and chance
 * adds up to 1.
 */
export type Taste = Partial<Inventory>;

/** What a level decides. */
export interface LevelSettings {
  /** Seconds between two decisions, give or take a fifth. */
  think: number;
  /** How many times as many troops as the defenders have it wants before it attacks. */
  nerve: number;
  /** How many troops stay at each base. */
  guard: number;
  /** How many days pass before it goes for anything a rival has. */
  firstRaid: number;
  /** The share of its free troops that it sends at a rival, or more if fewer would not do. At 0 it sends no more than it takes. */
  share: number;
  /** It builds no more barracks once it has this many, so that whoever swallows a neighbour does not also outgrow everyone left. Undefined means no limit. */
  posts?: number | undefined;
  /** How likely it is, each time it thinks, to go for a crate that lies there: a share. */
  loot: number;
  /** How likely it is, each time it thinks, to use an airstrike it has: a share. */
  aim: number;
  /** How many rivals must stand together to be worth an airstrike. Each of its own there counts as two fewer. */
  crowd: number;
  /** How often it slips a squad into a forest, each time it thinks: a share. Missing means never. */
  lurk?: number;
  /** The share of a big attack that goes round and comes in from the side. 0 for none. */
  wing: number;
  /** It breaks off an attack when outnumbered this many times. 0 for never. */
  flee: number;
  /** How many attacks it may start each time it thinks. */
  fronts: number;
  /** How many times as much it fancies whoever last took something from it. */
  grudge: number;
  /**
   * It counts who is on the way, and not only who has arrived: its own people running to a building in trouble, and rivals making for a crate.
   * Without it, thinking often means sending too many again and again. It also goes for a siege crate only with enough to take it: when everyone
   * feeds in whoever they have, nobody ever opens it and the war never ends. Missing means it does not.
   */
  tally?: boolean;
  /** How many it sends for each attacker at one of its buildings. Missing means 1.4. */
  alarm?: number;
  /** How far it goes for a crate. Missing means 900. */
  reach?: number;
  /** It is somebody: it plays by a temper. */
  temper: boolean;
  /** How many stay at every outpost while there are three sides or more. Missing means none. */
  keep?: number;
  /** It builds around its castles, with judgement (`buildAroundCastles`). */
  fort?: boolean;
  /** What it fancies more of in the morning. */
  want?: Taste;
  /** How full its houses must be before it marches on a rival, with three sides or more: a share. Missing means it does not wait. */
  mass?: number;
}

/** A difficulty, an entry of `LEVELS`. */
export interface Level extends LevelSettings {
  /** Laid over the level in the campaign and the first war, whose characters have their own ways. */
  mission: Partial<LevelSettings>;
  /** The same for missions in which everyone plays by their temper (`Mission.real`). Missing means the level as it is. */
  real?: Partial<LevelSettings>;
}

/** The mind of a character, an entry of `MINDS`: whatever it says replaces what the level says. */
export interface Mind extends Partial<LevelSettings> {
  /** Never sets out by itself: campaign.ts or coach.ts decides when it marches. */
  stay?: boolean;
  /** Gives up anything but its base. */
  shy?: boolean;
}

/**
 * A way to play that a person can recognise, an entry of `TEMPERS`. Most numbers multiply what the level says, so that tempers are as strong as
 * the level is.
 */
export interface Temper {
  /** What the player reads about them: who they are, as in "a raider". */
  is: string;
  /** What the player reads about them: how they play. */
  way: string;

  // Laid over the level.
  /** Times `LevelSettings.firstRaid`. */
  early?: number;
  /** Days added to `LevelSettings.firstRaid`, after `early`. */
  from?: number;
  /** Times `LevelSettings.guard`. It frees six at most, or a warlord would run wild among easy rivals. */
  guard?: number;
  /** Times `LevelSettings.nerve`. */
  nerve?: number;
  /** Times `LevelSettings.share`, which stays below all of them. */
  share?: number;
  /** Times `LevelSettings.fronts`. */
  fronts?: number;
  /** Times `LevelSettings.lurk`. */
  lurk?: number;
  /** Times `LevelSettings.loot`. */
  loot?: number;
  /** Added to `LevelSettings.want`. */
  want?: Taste;
  /** Instead of `LevelSettings.mass`. */
  mass?: number;

  // Its own.
  /** How many times as much it likes to attack each kind of building. `grey` is one that nobody owns, whatever its kind. */
  likes?: Partial<Record<StructKind | 'grey', number>>;
  /** How many times as much as others a guard puts it off. */
  sly?: number;
  /** Only defends its base. */
  shy?: boolean;
  /** How many small squads it has out at a time after badly guarded outposts. */
  raids?: number;
  /** How far from a rival's base its camp is. */
  near?: number;
  /** How many times as keen it is on a wagon nobody has. */
  haul?: number;
  /** How many times as keen it is on a wagon that a rival walks home. */
  rob?: number;
  /** The pieces that `lay` places, and not the usual builder. */
  saves?: ('barracks' | 'castle' | 'wall')[];
  /** Builds, before the usual builder does. */
  lay?: (s: State, player: Player, brain: Brain, mine: Struct[]) => void;
  /** Gives orders before anything but the defence of its buildings: before the crates and the guards. */
  first?: (s: State, player: Player, brain: Brain, view: CrateView) => void;
  /** Gives orders before the usual attacks. */
  act?: (s: State, player: Player, brain: Brain, known: Knowledge) => void;
}

/** How one computer plays right now: its level, with its mind and its temper laid over it. */
export interface Brain
  extends
    LevelSettings,
    Omit<Mind, keyof LevelSettings>,
    Pick<Temper, 'likes' | 'sly' | 'raids' | 'near' | 'haul' | 'rob' | 'saves' | 'lay' | 'first' | 'act'> {}

/** Whatever stands at one place, or is going to. */
export interface Place {
  x: number;
  y: number;
}

/** Its free hands, and who they are up against. */
export interface Hands {
  /**
   * Its troops with nothing better to do. The list gets shorter as they are given orders, and may be another one afterwards: ask for it each time,
   * and never keep it.
   */
  readonly free: Troop[];
  /** Whether this troop, building or wall is a rival's or nobody's: not its own, nor a teammate's. */
  isRival: (thing: { o: PlayerId }) => boolean;
  /** Takes the `count` nearest to a place out of `free`, or as many as there are, for an order. */
  takeClosest: (place: Place, count: number) => TroopId[];
}
/** What it knows when it looks at the crates. */
export interface CrateView extends Hands {
  /** How many rivals it sees within `radius` of a crate, and on the way there if it counts those (`LevelSettings.tally`). */
  rivalsAfter: (drop: Drop, radius: number) => number;
}
/** What it knows when it attacks. */
export interface Knowledge extends Hands {
  /** Its own buildings. */
  mine: Struct[];
  /** Everything it could take: buildings of rivals, and grey ones. */
  others: Struct[];
  /** How many rivals it sees within `radius` of a place. */
  rivalsNear: (place: Place, radius: number) => number;
  /** How many troops it wants before it goes for this building, walls aside. `defenders`: how many rivals it sees there, if that is known already. */
  wantedFor: (goal: Struct, defenders?: number) => number;
}
/** Everything it knows while it gives orders. `lookAround` makes it each time it thinks. */
export interface Outlook extends CrateView, Knowledge {
  /** The same as in `Hands`. Whoever decides that some of them have to stay puts a shorter list here. */
  free: Troop[];
  /** Everyone it sees, its own side too. */
  seen: Troop[];
  /** It has siege power: a day in which walls hardly matter is a day to go for a base. */
  sieging: boolean;
}
