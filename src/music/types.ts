// What music.ts works with. Types only: nothing here runs.
//
// Pitches are numbers as MIDI has them: 62 is the D above middle C, and 12 more is an octave up. The music counts in steps, each a sixteenth.
// Moments are seconds on the clock of the audio context, unless a field says otherwise.
import type { SeenWar } from '../seen.ts';
import type { DropId, DropKind, Piece, StructId, StructKind } from '../sim/types.ts';

// ---- the pieces of music ------------------------------------------------------------

/** Who can play a tune, a key of `LEAD` in music.ts. */
export type LeadName = 'flute' | 'whistle' | 'glass' | 'pluck' | 'strings' | 'horn' | 'brass';
/** A piece of music as songs.ts leaves it. Drums and bass are one bar written as text, a sign for each step, and '.' is a rest. */
export interface Song {
  /** Its key in `SONGS`. */
  name: string;
  /** Beats a minute. A beat is four steps. */
  bpm: number;
  /** Steps in a bar. */
  len: number;
  /** Bars for each chord. */
  hold: number;
  /** Chords of five notes, the bass first. */
  chords: number[][];
  /** Who plays the tune while it is quiet, and who when it warms up. */
  lead: LeadName[];
  /** Eight bars of tune: at which step, which pitch, and for how many steps. */
  tune: [at: number, pitch: number, steps: number][];
  /** The low brass, over two bars: at which step, which note of the chord, and for how many steps. */
  call: [at: number, note: number, steps: number][];
  /** 1 to 9 for how hard. */
  snare: string;
  hats?: string;
  anvil?: string;
  /** Three drums from low to high, a b c. Capitals are louder, here and below. */
  toms?: string;
  /** r is the root of the chord, f its fifth and o its octave. */
  timp: string;
  bass: string;
  chug: string;
  /** It is in a major key. */
  major?: boolean;
  /** A choir sings the chords once it gets loud. */
  choir?: boolean;
  /** Its chords are a little louder. */
  dark?: boolean;
  /** The strings drive on, however quiet the war is. */
  urgent?: boolean;
  /** Something ticks. */
  clock?: boolean;
}

/** What the score is told about the war. Shares are from 0 to 1. */
export interface Mood {
  /** How big the war is, by its troops: a share. */
  size: number;
  /** How much fighting there is: a share. It rises fast and dies down slowly. */
  heat: number;
  /** Which day it is. Each weekday has its key. */
  day: number;
  /** The game waits (a menu, the morning), so only a few soft voices play. */
  calm?: boolean;
  /** What `heat` follows: it jumps with every clash. Only `feed` uses it. */
  pulse?: number;
  /** Which pieces take turns, a key of `SETS`. The usual ones if it is none of them. */
  set?: string;
  /** How dark it is: a share. */
  night?: number;
  /** How loud the open air is: a share. Missing means 1. */
  air?: number;
  /** How many troops march on the screen, how near water is and how near a forest is: shares. */
  march?: number;
  water?: number;
  wood?: number;
  /** One piece to play and no other. Only for the tests. */
  song?: string;
}

// ---- the sounds ------------------------------------------------------------------------
// Each interface lists sounds of one kind: when each is heard, and the detail it is told, where there is one.

/** Answers in tune and on the beat, played by the orchestra. */
export interface Accents {
  /** A war begins. */
  begin: undefined;
  /** You took a building, of this kind. */
  rise: StructKind;
  /** You lost one. */
  fall: undefined;
  /** Any base changed hands. */
  base: undefined;
  /** A morning, and an evening. */
  dawn: undefined;
  dusk: undefined;
  /** You built this. */
  build: StructKind | undefined;
  /** You sent this many troops, or began to walk a wagon home. */
  send: number;
  /** A crate or wagon is announced. */
  drop: undefined;
  /** You opened this crate. */
  open: DropKind;
  /** A rival got to one first, or took over your wagon. `turncoat`: you lost troops by it, or a friend. */
  robbed: 'turncoat' | '';
  /** The endgame begins. */
  final: undefined;
  /** A siege crate is announced, a rival has opened it, and siege power has run out. */
  call: undefined;
  besieged: undefined;
  spent: undefined;
  /** An airstrike lands. */
  boom: undefined;
  /** You robbed whoever wore the crown. */
  prize: undefined;
  /** Somebody is out of the war. */
  out: undefined;
  /** You wear the crown, somebody else does, and you have lost it. */
  crown: undefined;
  rival: undefined;
  uncrown: undefined;
  /** Your last stand begins, and is over with you still there. The second also greets somebody who joins you. */
  stand: undefined;
  held: undefined;
  /** In the campaign: the foe calls troops together, and sets off. */
  muster: undefined;
  march: undefined;
  /** This many walls stand again. */
  mend: number;
  /** A character speaks: who, a key of `CAST` in campaign.ts. */
  say: string;
  /** The coach is content. */
  learn: undefined;
  /** The war is won, or lost. */
  win: undefined;
  lose: undefined;
}
/** Noises from a place on the map. */
export interface Noises {
  /** Troops fight, and one falls. */
  clash: undefined;
  fallen: undefined;
  /** A wall is struck, and one gives way. */
  chip: undefined;
  crumble: undefined;
  /** One of your buildings has trained a troop. Its id picks the note. */
  recruit: StructId;
  /** A bomb is on its way down, for so many seconds, and lands. */
  falling: number;
  boom: undefined;
  /** A crate opens its parachute, touches down, and is opened. */
  chute: undefined;
  land: undefined;
  crack: undefined;
  /** A wagon rolls. */
  creak: undefined;
  /** A troop changes sides. */
  turn: undefined;
  /** Somebody else has built this. */
  raised: StructKind | undefined;
  /** Rivals are at one of your buildings. */
  alarm: undefined;
  /** You are taking a building, or opening a crate, and have come so many parts of the dial. */
  gaining: number;
  prying: number;
}
/** The player's own hand, at once and dry. */
export interface Touches {
  /** Troops picked up. Higher numbers sound higher. */
  gather: number;
  /** And let go. */
  release: undefined;
  /** This many sent. */
  send: number;
  /** This put on the map. */
  place: Exclude<Piece, 'wall'>;
  /** This many pieces of wall laid. */
  bricks: number;
  /** One of the morning's two cards taken, the first or the second. */
  card: number;
  button: undefined;
  /** That cannot be done. */
  no: undefined;
  /** The game goes faster, slower, or stops. */
  faster: undefined;
  slower: undefined;
  halt: undefined;
  /** Somebody comes into the room, or goes. */
  join: undefined;
  leave: undefined;
  /** The last seconds to choose. */
  clock: undefined;
  /** Dice roll. The number only makes them sound different. */
  dice: number;
}
export type AccentName = keyof Accents;
export type NoiseName = keyof Noises;
export type TouchName = keyof Touches;

/** How an accent is played: when (its first sixteenth), at which step, the notes of the chord that sounds, its root, and the detail. */
export type Answer<Detail = unknown> = (
  at: number,
  step: number,
  note: ChordNote,
  root: number,
  detail: Detail,
) => void;
/** The recipe of each accent. */
export type Answers = { [Name in AccentName]: Answer<Accents[Name]> };
/** How a noise is made: when, from where (-1 left, 1 right), how loud, how much of the room is in it, and the detail. */
export type NoiseMaker<Detail = unknown> = (
  at: number,
  pan: number,
  loudness: number,
  room: number,
  detail: Detail,
) => void;
/** The recipe of each noise. */
export type NoiseMakers = { [Name in NoiseName]: NoiseMaker<Noises[Name]> };
/** How a touch sounds: when, and the detail. What it returns is of no use to anybody. */
export type Tap<Detail = unknown> = (at: number, detail: Detail) => unknown;
/** The recipe of each touch. */
export type Taps = { [Name in TouchName]: Tap<Touches[Name]> };

/** How a noise reaches the ear. */
export interface Hearing<Detail = unknown> {
  /** -1 left, 1 right. Missing means the middle. */
  pan?: number;
  /** How loud, 1 at the usual zoom in the middle of the screen, which is also what missing means. */
  v?: number;
  /** How far off the screen, in halves of it. From 0.3 on it echoes more. */
  far?: number;
  /** Seconds until it is heard. */
  late?: number;
  /** The detail. */
  k?: Detail;
}
/** What the war's side adds to a noise: how it reaches the ear, instead of what follows from its place, and how many times as loud it is. */
export interface NoiseNotes<Detail = unknown> extends Hearing<Detail> {
  loud?: number;
}
/** Makes a noise at a place on the map, unless it is too far away or the same was heard a moment ago. */
export type MakeNoise = <Name extends NoiseName>(
  name: Name,
  x: number,
  y: number,
  more?: NoiseNotes<Noises[Name]>,
) => void;

// ---- the instruments ----------------------------------------------------------------------

/** The parts of the audio graph that the engine is made of, by what `create…` calls them. */
export interface Parts {
  Gain: GainNode;
  WaveShaper: WaveShaperNode;
  DynamicsCompressor: DynamicsCompressorNode;
  BiquadFilter: BiquadFilterNode;
  Convolver: ConvolverNode;
  Delay: DelayNode;
  StereoPanner: StereoPannerNode;
  Oscillator: OscillatorNode;
  BufferSource: AudioBufferSourceNode;
}
/** How to set up such a part. What can change while it sounds (an `AudioParam`) is given as the number to begin with. */
export type Settings<Part> = {
  -readonly [Name in keyof Part]?: Part[Name] extends AudioParam ? number : Part[Name];
};
/** Note `i` of the chord that sounds, from the bass up. From 5 on it goes on an octave higher. */
export type ChordNote = (i: number) => number;
/** The chord that sounds, for everything that answers it. */
export interface Sounding {
  /** When the last step began. */
  t: number;
  note: ChordNote;
  /** Its bass note. */
  root: number;
}
/** One tone that a held note is made of: its frequency, its share, and how far it is out of tune, in cents. */
export type Overtone = [type: OscillatorType, frequency: number, amount: number, detune?: number];
/** How an instrument plays one note of the tune: when, which pitch, how loud, and for how many seconds. */
export type Lead = (at: number, pitch: number, loudness: number, seconds: number) => void;

/** The score and all sounds, on one audio context. */
export interface Engine {
  /** Plays step `n`, which begins at `t`, and says how many seconds it lasts. Steps are asked for in order, a little ahead of time. */
  step(n: number, t: number, mood: Mood): number;
  /** The names of all sounds, by kind. Only the tests ask. */
  names: { accent: string[]; touch: string[]; fx: string[] };
  /** The name of the piece that plays, or undefined before the first step. Only the tests ask. */
  readonly song: string | undefined;
  /** Sounds at once. */
  touch<Name extends TouchName>(name: Name, detail?: Touches[Name]): void;
  /** Waits for the next step. With four waiting, or the same one, it is left out. */
  accent<Name extends AccentName>(name: Name, detail?: Accents[Name]): void;
  /** Sounds at once, or `late`. */
  fx<Name extends NoiseName>(name: Name, how?: Hearing<Noises[Name]>): void;
}

// ---- listening to the war --------------------------------------------------------------------

/** Where the camera is and how the war is being shown. */
export interface Listening {
  /** The game waits, or stands behind a menu. */
  calm?: boolean;
  /** Seconds since the last frame. */
  dt?: number;
  /** The middle of the screen on the map, and pixels to a map unit. Null hears everything alike. */
  cam?: { readonly x: number; readonly y: number; readonly z: number } | null;
  /** The size of the screen in pixels. */
  W?: number;
  H?: number;
  /** How many times as fast as usual the war goes, 0 when it stands still. */
  speed?: number;
}
/** What was true of the war a moment ago, to notice what changes without an event. */
export interface Ear {
  /** The war it listens to. It starts afresh with another. */
  s: SeenWar;
  /** Seconds of listening so far. Missing until the first frame. */
  now?: number;
  /** When each noise was last made, on that clock. */
  last: Partial<Record<NoiseName, number>>;
  /** How many parts of its dial you have filled, for each building and crate, and -1 where it is not you. */
  dial: Map<StructId | DropId, number>;
  /** The crates that have touched down. */
  landed: Set<DropId>;
  /** The hour of the war. */
  hour: number;
  /** The mission's foe has called troops together. */
  band: boolean;
  /** When to look round again (`survey`), on the clock `now`. */
  next: number;
  /** Nothing uses it. */
  near: Record<never, never>;
}
