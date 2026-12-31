// The orchestra of this page: starting it, keeping it ahead of the clock, and handing it what is to be heard.
import { engine } from './engine.ts';
import { mood } from './mood.ts';
import type { AccentName, Accents, Hearing, NoiseName, Noises, Player, TouchName, Touches } from './types.ts';

export const player: Player = { ctx: null, eng: null, on: true, n: 0, next: 0 };
export const counts: Record<string, number> = {};
const playing = () => player.on && player.ctx?.state === 'running';
// Everything but the score goes through here. Counted, so tests can see what was heard.
export function play<Name extends AccentName>(how: 'accent', name: Name, k?: Accents[Name]): void;
export function play<Name extends TouchName>(how: 'touch', name: Name, k?: Touches[Name]): void;
export function play<Name extends NoiseName>(how: 'fx', name: Name, k: Hearing<Noises[Name]>): void;
export function play(how: 'accent' | 'touch' | 'fx', name: string, k?: unknown): void {
  if (!player.eng || !player.on || (how !== 'accent' && !playing())) return;
  counts[name] = (counts[name] || 0) + 1;
  (player.eng as Record<typeof how, (name: string, k: unknown) => void>)[how](name, k); // the lines above have seen to it that they belong together
}
function pump() {
  if (!playing()) return; // so there is a context, and an engine
  if (player.next < player.ctx!.currentTime) player.next = player.ctx!.currentTime + 0.06;
  while (player.next < player.ctx!.currentTime + 0.16) {
    player.next += player.eng!.step(player.n++, player.next, mood);
  }
}
const live = () => {
  try {
    player.ctx!.resume()?.catch?.(() => {});
  } catch {}
};
export function wake(): void {
  // browsers only allow sound after a tap or key. TypeScript does not know audioSession, which only Safari has: elsewhere this throws, and is caught
  if (!player.on || document.hidden) return;
  try {
    (navigator as Navigator & { audioSession: { type: string } }).audioSession.type = 'playback';
  } catch {} // without this an iPhone on silent plays nothing
  if (!player.ctx) {
    const A =
      globalThis.AudioContext ||
      (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return;
    try {
      player.ctx = new A();
      player.eng = engine(player.ctx, (Math.random() * 1e9) | 0);
      setInterval(pump, 40);
    } catch {
      player.ctx = null;
      return;
    }
  }
  if (player.ctx.state !== 'running') live();
}
export function set(v: boolean): void {
  player.on = v;
  if (player.on) wake();
  else {
    player.ctx?.suspend();
    try {
      (navigator as Navigator & { audioSession: { type: string } }).audioSession.type = 'auto';
    } catch {}
  }
}
if (globalThis.document) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) player.ctx?.suspend();
    else if (player.ctx) wake();
  });
} // never the first start: that needs a tap
