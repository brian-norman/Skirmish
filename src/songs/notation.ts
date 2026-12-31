// How a tune and its chords are written down as text, and the reader that turns them into numbers for music.ts.
//
// A tune is pairs of a note and its length, with spaces between them:
//
//   the note     a letter from C to B, then # (half a step up) or b (half a step down) if it needs one, then the octave.
//                C4 is the C in the middle of a piano, and the octave changes between B3 and C4. A dash (-) is a rest
//   the length   how many sixteenths it lasts
//
// A bar line (|) is only for the eye. For example 'D4 6 C#4 2 | - 8 A3 4' says: D for six sixteenths, C sharp for two, silence for eight, and
// a low A for four. `readTune` makes of it
//
//   [[0, 62, 6], [6, 61, 2], [16, 57, 4]], with a size of 20
//
// Chords are the names of `CHORDS`, with spaces between them: 'Dm Bb'.

/** A note of a tune: when it starts, how high it is (60 is the C in the middle of a piano) and how long it lasts. */
type Note = [at: number, pitch: number, length: number];
/** A tune, in the order it is played. `size` is how long it is, rests included. */
export type Melody = Note[] & { size: number };
/** Five pitches, the bass note first. */
export type Chord = [number, number, number, number, number];

const REST = '-';
const SEMITONES_IN_OCTAVE = 12;
/** How many semitones above the C below it each letter is. */
const ABOVE_C: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** What a sign behind the letter adds, in semitones. */
const ACCIDENTAL: Record<string, number> = { '#': 1, b: -1, '': 0 };

// Each chord starts with its bass note. The rest are what the accompaniment and the answers pick from.
const CHORDS: Record<string, Chord> = {
  Dm: [50, 57, 62, 65, 69],
  Bb: [46, 53, 58, 62, 65],
  Gm: [43, 50, 58, 62, 67],
  A: [45, 52, 57, 61, 64],
  F: [41, 53, 57, 60, 65],
  C: [48, 55, 60, 64, 67],
  G: [43, 50, 59, 62, 67],
  D: [50, 57, 62, 66, 69],
  Am: [45, 52, 57, 60, 64],
  Bm: [47, 54, 59, 62, 66],
  Eb: [51, 58, 63, 67, 70],
  Cm: [48, 55, 60, 63, 67],
  D5: [50, 57, 62, 69, 74],
  C5: [48, 55, 60, 67, 72],
};

/** How high a note is, from its name: 'C4' is 60, and each semitone up is one more. */
export function readPitch(name: string): number {
  const parts = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!parts) throw new Error(`No note is called "${name}"`);
  const [, letter, accidental, octave] = parts;
  const lowestInOctave = SEMITONES_IN_OCTAVE * (Number(octave) + 1);
  return lowestInOctave + ABOVE_C[letter] + ACCIDENTAL[accidental];
}

/** How many sixteenths a note or a rest lasts. */
function readLength(text: string | undefined): number {
  const length = Number(text);
  if (!(length > 0)) throw new Error(`"${text}" is no length`);
  return length;
}

/** The notes of a tune, each with the sixteenth at which it starts. Rests only take up time. */
export function readTune(text: string): Melody {
  const words = text.replaceAll('|', ' ').trim().split(/\s+/);
  const notes: Note[] = [];
  let at = 0;
  for (let i = 0; i < words.length; i += 2) {
    const name = words[i];
    const length = readLength(words[i + 1]);
    if (name !== REST) notes.push([at, readPitch(name), length]);
    at += length;
  }
  return Object.assign(notes, { size: at });
}

/** The chords of a piece, from their names. */
export function readChords(names: string): Chord[] {
  return names.split(' ').map((name) => {
    if (!Object.hasOwn(CHORDS, name)) throw new Error(`No chord is called "${name}"`);
    return CHORDS[name];
  });
}
