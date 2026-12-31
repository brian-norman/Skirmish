// Everything left to chance in a war. The numbers come from the state, so every player draws the same ones.
import type { State } from './types.ts';

/** How far the state of chance moves on with each number. It is odd, so that all 2^32 states come up before one comes back. */
const STRIDE = 0x6d2b79f5;
/** How many different numbers 32 bits can hold. */
const TWO_TO_THE_32 = 4294967296;

/** The next random number, from 0 to just under 1. Everything left to chance in a war comes from here. */
export function rnd(s: State): number {
  s.rng = (s.rng + STRIDE) | 0;
  // Stir the bits until neighbouring states have nothing in common (the generator known as mulberry32).
  let bits = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  bits = (bits + Math.imul(bits ^ (bits >>> 7), 61 | bits)) ^ bits;
  return ((bits ^ (bits >>> 14)) >>> 0) / TWO_TO_THE_32;
}

/** One roll of a die, from 1 to 6. */
export const rollDie = (s: State) => 1 + Math.floor(rnd(s) * 6);
