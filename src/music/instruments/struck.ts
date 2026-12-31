// The instruments that are struck or plucked, and ring by themselves. Each plays one note: when, which pitch or frequency, how loud, and from where
// between left (-1) and right (1).
import { exit } from '../desk.ts';
import type { Desk } from '../desk.ts';
import { SILENT } from '../envelope.ts';
import { addPart, freeAfter } from '../graph.ts';
import { frequencyOf } from '../pitch.ts';
import { playNoise, playTone } from '../tones.ts';

/** What a bell is made of. The third is what makes it a bell: it is nearly a minor third above the note. */
const BELL_PARTIALS = [
  { ratio: 0.5, share: 0.5, length: 1 },
  { ratio: 1, share: 1, length: 0.8 },
  { ratio: 1.19, share: 0.4, length: 0.6 },
  { ratio: 1.5, share: 0.3, length: 0.45 },
  { ratio: 2, share: 0.45, length: 0.4 },
  { ratio: 2.76, share: 0.22, length: 0.2 },
];

/** A soft mallet on wood, like a marimba. */
export function mallet(desk: Desk, t: number, pitch: number, volume: number, pan: number): void {
  const to = exit(desk, pan, 0.35, 0.3);
  const frequency = frequencyOf(pitch);
  playTone(desk, t, { wave: 'sine', frequency, attack: 0.004, peak: volume, decay: 0.55, to });
  const knock = { frequency: frequency * 3.93, attack: 0.002, peak: volume * 0.22, decay: 0.09 };
  playTone(desk, t, { wave: 'sine', ...knock, to });
  playTone(desk, t, { wave: 'triangle', frequency, attack: 0.004, peak: volume * 0.18, decay: 0.2, to });
}

/** A glass that is struck, and rings for long. */
export function glass(desk: Desk, t: number, pitch: number, volume: number, pan: number): void {
  const to = exit(desk, pan, 0.8, 0.35);
  const frequency = frequencyOf(pitch);
  playTone(desk, t, { wave: 'sine', frequency, attack: 0.012, peak: volume, decay: 1.5, to });
  const shimmer = { frequency: frequency * 2.005, attack: 0.01, peak: volume * 0.25, decay: 0.7 };
  playTone(desk, t, { wave: 'sine', ...shimmer, to });
}

/** A bell. `seconds`: how long its deepest part rings. */
export function bell(desk: Desk, t: number, pitch: number, volume: number, pan: number, seconds = 2.4): void {
  const to = exit(desk, pan, 0.6, 0);
  const frequency = frequencyOf(pitch);
  for (const { ratio, share, length } of BELL_PARTIALS) {
    const partial = { frequency: frequency * ratio, peak: volume * share, decay: seconds * length };
    playTone(desk, t, { wave: 'sine', attack: 0.003, ...partial, to });
  }
  playNoise(desk, t, { volume: volume * 0.5, pan, frequency: 2600, decay: 0.03 });
}

/** A string that is plucked: bright at first, and dull at once. */
export function pluck(desk: Desk, t: number, pitch: number, volume: number, pan = 0): void {
  const { context } = desk;
  const frequency = frequencyOf(pitch);
  const level = addPart(context, 'Gain', { gain: 0 }, exit(desk, pan, 0.35, 0.3));
  const filter = addPart(context, 'BiquadFilter', { type: 'lowpass', frequency: frequency * 6, Q: 1 }, level);
  const string = addPart(context, 'Oscillator', { type: 'sawtooth', frequency }, filter);
  const body = addPart(context, 'Oscillator', { type: 'triangle', frequency, detune: 4 }, filter);
  level.gain.setValueAtTime(0, t);
  level.gain.linearRampToValueAtTime(volume, t + 0.003);
  level.gain.exponentialRampToValueAtTime(SILENT, t + 0.8);
  filter.frequency.setValueAtTime(Math.min(7000, frequency * 9), t);
  filter.frequency.exponentialRampToValueAtTime(frequency * 1.3, t + 0.3);
  for (const source of [string, body]) {
    source.start(t);
    source.stop(t + 0.82);
  }
  freeAfter(string, body, filter, level);
}

/** How a hammer sounds on iron, if not as usual: how high, in Hz, for how many seconds, and how much of the room is in it. */
interface Iron {
  frequency?: number;
  decay?: number;
  room?: number;
}

/** A hammer on iron. */
export function anvil(desk: Desk, t: number, volume: number, pan: number, iron: Iron = {}): void {
  const { frequency = 1150, decay = 0.35, room = 0.45 } = iron;
  const to = exit(desk, pan, room, 0);
  const ring = (ratio: number, share: number, length: number) =>
    playTone(desk, t, {
      wave: 'sine',
      frequency: frequency * ratio,
      attack: 0.001,
      peak: volume * share,
      decay: decay * length,
      to,
    });
  ring(1, 1, 1);
  ring(2.63, 0.55, 0.6);
  ring(4.17, 0.25, 0.3);
  playNoise(desk, t, { volume: volume * 0.8, pan, frequency: 5200, decay: 0.02 });
}

/** Wood on wood. `frequency` in Hz, and `room`: how much of the room is in it. */
export function wood(
  desk: Desk,
  t: number,
  frequency: number,
  volume: number,
  pan: number,
  room = 0.2,
): void {
  const to = exit(desk, pan, room, 0);
  playTone(desk, t, { wave: 'sine', frequency, attack: 0.001, peak: volume, decay: 0.07, to });
  const click = { frequency: frequency * 2.4, attack: 0.001, peak: volume * 0.35, decay: 0.03 };
  playTone(desk, t, { wave: 'sine', ...click, to });
  playNoise(desk, t, { volume: volume * 0.3, pan, frequency: frequency * 3, decay: 0.02 });
}
