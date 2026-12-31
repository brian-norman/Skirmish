// Everything left to chance in a war. The numbers come from the state, so every player draws the same ones.
import type { State } from './types.ts';

/** The next random number, from 0 to just under 1. Everything left to chance in a war comes from here. */
export function rnd(s: State): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** One roll of a die, from 1 to 6. */
export const rollDie = (s: State) => 1 + Math.floor(rnd(s) * 6);
