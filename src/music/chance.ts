// Chance that comes out the same again. Everything about the music that is left to chance is drawn from one such source, so the same seed
// plays the same music.

/** Gives the next random number, from 0 to just under 1. */
export type Random = () => number;

/** Random numbers, the same ones for the same seed. */
export function seededRandom(seed: number): Random {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Any one of these. */
export const pick = <Item>(random: Random, list: readonly Item[]): Item =>
  list[Math.floor(random() * list.length)];

/** Shuffles the first `count` of a list, and leaves the rest where it is. */
export function shuffle(random: Random, list: unknown[], count: number): void {
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
}

/** Whether something that repeats goes on after so many times: at least `least`, and up to `more` on top. Drawn anew each time it is asked. */
export const goesOn = (random: Random, times: number, least: number, more: number): boolean =>
  times < least + random() * more;

/** A bar of `length` steps with this many hits in it, as evenly as they can be spread: true where one falls. */
export const evenHits = (hits: number, length: number): boolean[] =>
  Array.from({ length }, (_, i) => (i * hits) % length < hits);
