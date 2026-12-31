// The murmur under the written tunes. Its phrases are written once, repeated, then rewritten: repetition is what makes it a tune.
import { evenHits } from '../chance.ts';
import type { Random } from '../chance.ts';

/** For each step, a note of the chord that sounds then, or null for a rest. */
export type Phrase = (number | null)[];

/** The phrases that are repeated until they are written anew. */
export interface Murmur {
  /** One bar for the mallets. */
  low: Phrase;
  /** The same for the glass above them, over fewer steps, so that the two drift apart. */
  high: Phrase;
}

/** The mallets wander from note to note, no further than this one. */
const HIGHEST_NOTE = 7;
/** A bar of the mallets and one of the glass are so many steps together. */
const BOTH_BARS = 28;

/** A murmur before the first phrases are written. */
export const silentMurmur = (): Murmur => ({ low: [], high: [] });

/** Writes new phrases for bars of `length` steps. The bigger the war (a share), the more notes. */
export function writeMurmur(random: Random, size: number, length: number): Murmur {
  let note = 1 + Math.floor(random() * 3);
  const hits = evenHits(Math.min(length - 2, 5 + Math.round(size * 4)), length);
  const turn = Math.floor(random() * 4);
  const low = hits.map((_, i) => {
    if (!hits[(i + turn) % length]) return null;
    note = Math.max(0, Math.min(HIGHEST_NOTE, note + Math.floor(random() * 5) - 2));
    return note;
  });
  const highHits = evenHits(2 + Math.round(size * 2), BOTH_BARS - length);
  const high = highHits.map((isHit) => (isHit ? 2 + Math.floor(random() * 3) : null));
  return { low, high };
}
