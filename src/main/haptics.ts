// What the phone does in the hand.
import { session, view } from './state.ts';

/** When it last buzzed, in milliseconds on the page's clock. */
let lastBuzzAt = 0;

/** A short buzz, on phones that have one, for so many milliseconds, or on and off in turn. Never more than one at a time. */
export const buzz = (p: number | number[]) => {
  const t = performance.now();
  if (session.demo || view.calm || t - lastBuzzAt < 45) return;
  lastBuzzAt = t;
  try {
    navigator.vibrate?.(p);
  } catch {}
};
