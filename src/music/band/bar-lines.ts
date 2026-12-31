// Counting: where in a piece a step falls, and which chord and which note of the tune belong there. Nothing here makes a sound.
import type { Song } from '../../songs.ts';
import { OCTAVE } from '../pitch.ts';
import type { ChordNote } from '../types.ts';

/** A tune is so many bars long, and the murmur is written anew as often. */
export const PHRASE_BARS = 8;

/** Where in the piece a step falls. */
export interface Place {
  /** Which bar, 0 the first. */
  bar: number;
  /** Which step of the bar, of two bars, and of a phrase. */
  inBar: number;
  inTwoBars: number;
  inPhrase: number;
}
/** A note of a tune: how high, as it is written, and how many sixteenths it lasts. */
export interface TuneNote {
  pitch: number;
  sixteenths: number;
}

/** Where in a piece one is, so many steps after it began. */
export const placeIn = ({ len }: Song, steps: number): Place => ({
  bar: Math.floor(steps / len),
  inBar: steps % len,
  inTwoBars: steps % (len * 2),
  inPhrase: steps % (len * PHRASE_BARS),
});

/** The pitches of the chord in this bar, as written, the bass note first. */
export const chordIn = ({ chords, hold }: Song, bar: number): number[] =>
  chords[Math.floor(bar / hold) % chords.length];

/** Whether a chord begins with this step. */
export const isNewChord = ({ hold }: Song, { inBar, bar }: Place): boolean => inBar === 0 && bar % hold === 0;

/** The notes of a chord, moved to a key, counted from the bass up and on from octave to octave. */
export const notesOf =
  (chord: number[], key: number): ChordNote =>
  (i) =>
    chord[i % 5] + OCTAVE * Math.floor(i / 5) + key;

/** The tune of a piece, by the step of the phrase at which each note begins. */
export const tuneByStep = ({ tune }: Song): Map<number, TuneNote> =>
  new Map(tune.map(([at, pitch, sixteenths]) => [at, { pitch, sixteenths }]));
