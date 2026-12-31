// The drums. Each function plays one stroke: when, and how loud.
import { exit } from '../desk.ts';
import type { Desk } from '../desk.ts';
import { frequencyOf, OCTAVE } from '../pitch.ts';
import { glide, playNoise, playTone } from '../tones.ts';

/** The highest pitch of the kettledrums. Whatever is higher is played an octave lower, or two. */
const HIGHEST_KETTLEDRUM = 47;
const KETTLEDRUM_PAN = -0.25;
const SNARE_PAN = 0.25;
/** The three toms from low to high, in Hz. */
const TOMS = [82, 110, 147];

/** The big drum. */
export function kick(desk: Desk, t: number, volume: number): void {
  const to = exit(desk, 0, 0.05, 0);
  const skin = playTone(desk, t, {
    wave: 'sine',
    frequency: 110,
    attack: 0.003,
    peak: volume,
    decay: 0.24,
    to,
  });
  glide(skin, t, 110, 43, 0.1);
}

/** The kettledrums. */
export function timpani(desk: Desk, t: number, pitch: number, volume: number): void {
  let low = pitch;
  while (low > HIGHEST_KETTLEDRUM) low -= OCTAVE;
  const frequency = frequencyOf(low);
  const to = exit(desk, KETTLEDRUM_PAN, 0.5, 0);
  const skin = playTone(desk, t, { wave: 'sine', frequency, attack: 0.004, peak: volume, decay: 0.75, to });
  glide(skin, t, frequency * 1.35, frequency, 0.06);
  playNoise(desk, t, { volume: volume * 0.12, pan: KETTLEDRUM_PAN, frequency: 420, decay: 0.06 });
}

/** The snare drum: two bits of noise, for the wires and the stick, and the skin. */
export function snare(desk: Desk, t: number, volume: number): void {
  playNoise(desk, t, { volume: volume * 3.2, pan: SNARE_PAN, frequency: 3000, decay: 0.12 });
  playNoise(desk, t, { volume: volume * 1.2, pan: SNARE_PAN, frequency: 6500, decay: 0.07 });
  const skin = { frequency: 190, attack: 0.002, peak: volume * 0.6, decay: 0.06 };
  playTone(desk, t, { wave: 'triangle', ...skin, to: exit(desk, SNARE_PAN, 0.12, 0) });
}

/** A roll on the snare drum that swells to `volume`, two strokes to a sixteenth. */
export function roll(desk: Desk, t: number, sixteenths: number, volume: number): void {
  const strokes = sixteenths * 2;
  for (let i = 0; i < strokes; i++) {
    snare(desk, t + (i * desk.sounding.beat) / 2, volume * (0.25 + (0.75 * i) / strokes));
  }
}

/** A tom: 0 the lowest and leftmost, 2 the highest and rightmost. */
export function tom(desk: Desk, t: number, which: number, volume: number): void {
  const frequency = TOMS[which];
  const pan = which * 0.35 - 0.35;
  const to = exit(desk, pan, 0.3, 0);
  const skin = playTone(desk, t, { wave: 'sine', frequency, attack: 0.003, peak: volume, decay: 0.32, to });
  glide(skin, t, frequency * 1.5, frequency, 0.07);
  playNoise(desk, t, { volume: volume * 0.25, pan, frequency: 700, decay: 0.04 });
}
