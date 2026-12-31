// What the phone does in the hand.
import { session, view } from './state.ts';

/** The least time between the beginnings of two buzzes, in milliseconds. */
const SHORTEST_GAP = 45;

/** When it last buzzed, in milliseconds on the page's clock. */
let lastBuzzAt = 0;

/** A short buzz, on phones that have one, for so many milliseconds, or on and off in turn. Never more than one at a time. */
export const buzz = (pattern: number | number[]) => {
  const now = performance.now();
  if (session.demo || view.calm || now - lastBuzzAt < SHORTEST_GAP) return;
  lastBuzzAt = now;
  try {
    navigator.vibrate?.(pattern);
  } catch {}
};
