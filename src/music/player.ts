// The orchestra of this page: starting it, keeping it ahead of the clock, and handing it what is to be heard.
import { createEngine } from './engine.ts';
import { mood } from './mood.ts';
import type { AccentName, Accents, Hearing, NoiseName, Noises, Player, TouchName, Touches } from './types.ts';

export const orchestra: Player = { context: null, engine: null, isWanted: true, step: 0, nextStepAt: 0 };
export const counts: Record<string, number> = {};
const isPlaying = () => orchestra.isWanted && orchestra.context?.state === 'running';
// Everything but the score goes through here. Counted, so tests can see what was heard.
export function playSound<Name extends AccentName>(how: 'accent', name: Name, k?: Accents[Name]): void;
export function playSound<Name extends TouchName>(how: 'touch', name: Name, k?: Touches[Name]): void;
export function playSound<Name extends NoiseName>(how: 'fx', name: Name, k: Hearing<Noises[Name]>): void;
export function playSound(how: 'accent' | 'touch' | 'fx', name: string, k?: unknown): void {
  if (!orchestra.engine || !orchestra.isWanted || (how !== 'accent' && !isPlaying())) return;
  counts[name] = (counts[name] || 0) + 1;
  (orchestra.engine as Record<typeof how, (name: string, k: unknown) => void>)[how](name, k); // the lines above have seen to it that they belong together
}
function playAhead() {
  if (!isPlaying()) return; // so there is a context, and an engine
  if (orchestra.nextStepAt < orchestra.context!.currentTime) {
    orchestra.nextStepAt = orchestra.context!.currentTime + 0.06;
  }
  while (orchestra.nextStepAt < orchestra.context!.currentTime + 0.16) {
    orchestra.nextStepAt += orchestra.engine!.step(orchestra.step++, orchestra.nextStepAt, mood);
  }
}
const resume = () => {
  try {
    orchestra.context!.resume()?.catch?.(() => {});
  } catch {}
};
export function wake(): void {
  // browsers only allow sound after a tap or key. TypeScript does not know audioSession, which only Safari has: elsewhere this throws, and is caught
  if (!orchestra.isWanted || document.hidden) return;
  try {
    (navigator as Navigator & { audioSession: { type: string } }).audioSession.type = 'playback';
  } catch {} // without this an iPhone on silent plays nothing
  if (!orchestra.context) {
    const A =
      globalThis.AudioContext ||
      (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return;
    try {
      orchestra.context = new A();
      orchestra.engine = createEngine(orchestra.context, (Math.random() * 1e9) | 0);
      setInterval(playAhead, 40);
    } catch {
      orchestra.context = null;
      return;
    }
  }
  if (orchestra.context.state !== 'running') resume();
}
export function setSound(v: boolean): void {
  orchestra.isWanted = v;
  if (orchestra.isWanted) wake();
  else {
    orchestra.context?.suspend();
    try {
      (navigator as Navigator & { audioSession: { type: string } }).audioSession.type = 'auto';
    } catch {}
  }
}
if (globalThis.document) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) orchestra.context?.suspend();
    else if (orchestra.context) wake();
  });
} // never the first start: that needs a tap
