// What everybody in the band knows of the step they are about to play.
import type { Song } from '../../songs.ts';
import type { LeadName, Moment, Mood } from '../types.ts';
import type { Place, TuneNote } from './bar-lines.ts';
import type { Murmur } from './murmur.ts';
import type { Strength } from './strength.ts';

/** A step of the score as the band is about to play it. */
export interface Now extends Moment, Place, Strength {
  piece: Song;
  mood: Mood;
  /** Who plays the tune, or null while it rests. */
  lead: LeadName | null;
  /** The note of the tune that begins now. */
  tuneNote: TuneNote | undefined;
  murmur: Murmur;
}
