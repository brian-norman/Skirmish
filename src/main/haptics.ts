// What the phone does in the hand.
import { session, view } from './state.ts';

// A short buzz, on phones that have one. Never more than one at a time.
let lastBuzzAt = 0;
export const buzz = (p: number | number[]) => {
  const t = performance.now();
  if (session.demo || view.calm || t - lastBuzzAt < 45) return;
  lastBuzzAt = t;
  try {
    navigator.vibrate?.(p);
  } catch {}
};
