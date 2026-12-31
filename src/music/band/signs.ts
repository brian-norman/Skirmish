// What the signs in the drums and basses of a piece mean (src/songs/sheets.ts explains them): how hard, how high, and how loud.
import { OCTAVE } from '../pitch.ts';

/** How far above the root each letter is, in semitones: the root itself, its fifth, and its octave. */
const ABOVE_ROOT = { r: 0, f: 7, o: OCTAVE };
/** How loud a small letter is, when a capital is 1. */
const SMALL_LETTER = 0.62;
const TOMS = 'abc';

/** How hard to strike, for a sign from 1 to 9: a share. 0 for silence. */
export const hardnessOf = (sign: string): number => (sign > '0' && sign <= '9' ? Number(sign) / 9 : 0);

/** The pitch that a letter stands for. */
export const pitchOfSign = (sign: string, root: number): number =>
  ABOVE_ROOT[sign.toLowerCase() as keyof typeof ABOVE_ROOT] + root; // the sheets have no other letters

/** Whether this is a capital, which is louder than a small letter. */
export const isLoud = (sign: string): boolean => sign < 'a';

/** How loud a letter is: a share. */
export const loudnessOfSign = (sign: string): number => (isLoud(sign) ? 1 : SMALL_LETTER);

/** Which tom a letter stands for, 0 the lowest. */
export const tomOfSign = (sign: string): number => TOMS.indexOf(sign.toLowerCase());
