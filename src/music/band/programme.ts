// The programme: which piece plays, and since when. A piece makes way at the end of a phrase once a new day has come, or when the war changes
// character.
import { SETS, SONGS } from '../../songs.ts';
import type { SetName, Song, SongName } from '../../songs.ts';
import { shuffle } from '../chance.ts';
import type { Random } from '../chance.ts';
import type { Mood } from '../types.ts';

/** A piece plays for at least so many bars, */
const FEWEST_BARS = 8;
/** and after so many it makes way even if no new day has come. */
const MOST_BARS_A_DAY = 40;

/** Which piece plays, since when, and what comes after it. */
export interface Programme {
  /** Null until the first step. */
  piece: Song | null;
  /** The step at which it began, and the day. */
  startedAt: number;
  startedOn: number;
  /** Which pieces take turns. */
  set: SetName | null;
  /** The pieces of the set still to come, the next one last. */
  comingUp: SongName[];
  /** Where in its round of three this piece begins: twice with its tune, once without. */
  firstRound: number;
}

/** A programme on which nothing has been played yet. */
export const emptyProgramme = (): Programme => ({
  piece: null,
  startedAt: 0,
  startedOn: 0,
  set: null,
  comingUp: [],
  firstRound: 0,
});

/** The set that suits the war. */
const setFor = ({ set }: Mood): SetName => (set !== undefined && set in SETS ? set : 'war');

/** Whether the piece goes on, for all that a new day or another set has to say about it, `bars` after it began. */
function goesOn({ set, startedOn }: Programme, bars: number, mood: Mood): boolean {
  const wanted = setFor(mood);
  if (wanted !== set) return false;
  if (bars % 2 || bars < FEWEST_BARS) return true;
  if (startedOn === mood.day && bars < MOST_BARS_A_DAY) return true;
  return SETS[wanted].length < 2;
}

/** Goes over to another set. Its first piece is heard first, and the rest come round shuffled. */
function changeSet(programme: Programme, random: Random, set: SetName): void {
  programme.set = set;
  programme.comingUp = [...SETS[set]].reverse();
  shuffle(random, programme.comingUp, programme.comingUp.length - 1);
}

/** All pieces of the set once more, in another order, and not the same one twice in a row. */
function startOver(programme: Programme, random: Random, set: SetName): void {
  const { piece } = programme;
  const comingUp = [...SETS[set]];
  shuffle(random, comingUp, comingUp.length);
  if (SONGS[comingUp[comingUp.length - 1]] === piece) comingUp.reverse();
  programme.comingUp = comingUp;
}

/** Puts on another piece if it is time for one, and gives it then. Otherwise null. */
export function nextPiece(programme: Programme, random: Random, step: number, mood: Mood): Song | null {
  const { piece } = programme;
  const only = mood.song && SONGS[mood.song];
  if (piece) {
    const bars = (step - programme.startedAt) / piece.len;
    if (mood.calm || bars % 1) return null;
    if (only ? piece === only : goesOn(programme, bars, mood)) return null;
  }
  const set = setFor(mood);
  if (set !== programme.set) changeSet(programme, random, set);
  if (!programme.comingUp.length) startOver(programme, random, set);
  const next = only || SONGS[programme.comingUp.pop()!]; // `!`: it has just been filled if it was empty
  programme.piece = next;
  programme.startedAt = step;
  programme.startedOn = mood.day;
  programme.firstRound = Math.floor(random() * 2);
  return next;
}
