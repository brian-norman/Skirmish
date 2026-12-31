// Pitches as numbers, and how fast they swing. 62 is the D above middle C, and 12 more is an octave up.

/** The pitch that orchestras tune to, and its frequency in Hz. */
const A4 = 69;
const A4_FREQUENCY = 440;
/** An octave, in semitones. */
export const OCTAVE = 12;

/** How far everything is moved from D on each day of the week, in semitones. */
const KEY_OF_DAY = [0, 5, -2, 3, -4, 1, -5];

/** How far everything is moved from D on this day. */
export const keyOf = (day: number): number => KEY_OF_DAY[day % 7];

/** How fast a pitch swings, in Hz. */
export const frequencyOf = (pitch: number): number => A4_FREQUENCY * 2 ** ((pitch - A4) / OCTAVE);
