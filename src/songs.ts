// The pieces of music, as plain data. music.ts plays them.
// songs/sheets.ts has them as they are written down, and songs/notation.ts reads them.
import type { CharacterId } from './campaign/state.ts';
import { readChords, readTune } from './songs/notation.ts';
import type { Chord, Melody } from './songs/notation.ts';
import { SHEETS } from './songs/sheets.ts';
import type { Arrangement, SongName } from './songs/sheets.ts';

export type { SongName } from './songs/sheets.ts';

/** A piece, ready to be played. */
export interface Song extends Arrangement {
  name: string;
  chords: Chord[];
  tune: Melody;
}
/** Which pieces take turns: in an ordinary war, in its endgame, in a last stand, and for each character of the campaign. */
export type SetName = 'war' | 'last' | 'stand' | CharacterId;

/** The piece of this name, with its chords and its tune read from its sheet. */
function song(name: SongName): Song {
  const sheet = SHEETS[name];
  return { ...sheet, chords: readChords(sheet.chords), tune: readTune(sheet.tune), name };
}

/** Every piece there is. */
export const SONGS: Record<SongName, Song> = {
  march: song('march'),
  ride: song('ride'),
  road: song('road'),
  ford: song('ford'),
  watch: song('watch'),
  drums: song('drums'),
  mason: song('mason'),
  mail: song('mail'),
  waltz: song('waltz'),
  stand: song('stand'),
  last: song('last'),
};

// Which pieces take turns, and when. The first is always heard first; the rest come round shuffled. In the campaign the foe's `mind` picks, unless the mission names another (`tune`).
export const SETS: Record<SetName, SongName[]> = {
  war: ['march', 'ride', 'road', 'ford', 'watch', 'drums'],
  last: ['last', 'ride', 'march'],
  stand: ['stand'],
  post: ['mail', 'road', 'ride'],
  mason: ['mason', 'watch', 'ford', 'drums'],
  magpie: ['ford', 'ride', 'watch', 'road'],
  bees: ['road', 'ford', 'watch'],
  major: ['march', 'drums', 'ride'],
  duchess: ['waltz', 'last', 'watch', 'march'],
};
