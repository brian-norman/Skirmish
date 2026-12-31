// The instruments that hold a note: wind, bowed strings, the bass, and voices. Each plays one: when, which pitch, how loud, and for how many seconds.
import { exit } from '../desk.ts';
import type { Desk } from '../desk.ts';
import { addPart, freeAfter } from '../graph.ts';
import { frequencyOf, OCTAVE } from '../pitch.ts';
import { holdNote, playNoise, playSwell, playTone } from '../tones.ts';

/** Two players on the same note are never quite in tune, and that is what makes it wide: how far each is off, in cents. */
const PAD_PAIR = [-6, 6];
const BRASS_PAIR = [-7, 7];

/** The bass, with a softer octave above it. */
export function bass(desk: Desk, t: number, pitch: number, volume: number, seconds: number): void {
  const to = exit(desk, 0, 0.05, 0);
  const frequency = frequencyOf(pitch);
  playTone(desk, t, { wave: 'sine', frequency, attack: 0.012, peak: volume, decay: seconds, to });
  const octave = { frequency: frequency * 2, attack: 0.01, peak: volume * 0.22, decay: seconds * 0.5 };
  playTone(desk, t, { wave: 'triangle', ...octave, to });
}

/** The chord that lies under everything, an octave up. The first pitch is its bass note. */
export function pad(desk: Desk, t: number, pitches: number[], volume: number, seconds: number): void {
  const { context, sections } = desk;
  pitches.forEach((pitch, i) => {
    for (const detune of PAD_PAIR) {
      const level = addPart(context, 'Gain', { gain: 0 }, sections.pad);
      const frequency = frequencyOf(pitch + OCTAVE);
      const type = i ? 'triangle' : 'sine';
      const source = addPart(context, 'Oscillator', { type, frequency, detune }, level);
      level.gain.setValueAtTime(0, t);
      level.gain.linearRampToValueAtTime(volume, t + seconds * 0.4);
      level.gain.setValueAtTime(volume, t + seconds * 0.75);
      level.gain.linearRampToValueAtTime(0, t + seconds * 1.3);
      source.start(t);
      source.stop(t + seconds * 1.3 + 0.05);
      freeAfter(source, level);
    }
  });
}

/** A brass voice: two of them, slightly out of tune with each other. */
export function brass(
  desk: Desk,
  t: number,
  pitch: number,
  volume: number,
  seconds: number,
  pan = -0.25,
): void {
  const { context } = desk;
  const filter = addPart(
    context,
    'BiquadFilter',
    { type: 'lowpass', frequency: 300, Q: 0.7 },
    exit(desk, pan, 0.5, 0),
  );
  const level = addPart(context, 'Gain', { gain: 0 }, filter);
  const end = t + seconds + 0.18;
  const [first, second] = BRASS_PAIR.map((detune) =>
    addPart(context, 'Oscillator', { type: 'sawtooth', frequency: frequencyOf(pitch), detune }, level),
  );
  filter.frequency.setValueAtTime(260, t);
  filter.frequency.linearRampToValueAtTime(900 + volume * 14000, t + 0.09); // opens as it is blown harder
  filter.frequency.linearRampToValueAtTime(480, end);
  level.gain.setValueAtTime(0, t);
  level.gain.linearRampToValueAtTime(volume, t + 0.06);
  level.gain.linearRampToValueAtTime(volume * 0.75, t + seconds);
  level.gain.linearRampToValueAtTime(0, end);
  for (const source of [first, second]) {
    source.start(t);
    source.stop(end + 0.02);
  }
  freeAfter(first, second, level, filter);
}

/** One short stroke of the low strings, which keep it going. */
export function chug(desk: Desk, t: number, pitch: number, volume: number): void {
  const stroke = { frequency: frequencyOf(pitch), attack: 0.008, peak: volume, decay: 0.13, detune: 5 };
  playTone(desk, t, { wave: 'sawtooth', ...stroke, to: desk.sections.lowStrings });
}

/** A flute, with breath as each note begins. */
export function flute(
  desk: Desk,
  t: number,
  pitch: number,
  volume: number,
  seconds: number,
  pan = 0.25,
): void {
  const frequency = frequencyOf(pitch);
  holdNote(desk, t, {
    volume,
    seconds,
    attack: 0.05,
    to: exit(desk, pan, 0.5, 0.3),
    overtones: [
      ['sine', frequency, 1],
      ['triangle', frequency * 2, 0.12],
    ],
    wobble: 9,
  });
  const breath = { from: frequency * 2, to: frequency * 2, sharpness: 3 };
  playSwell(desk, t, { volume: volume * 0.5, attack: 0.03, decay: 0.12, pan, ...breath });
}

/** A whistle, with a chiff as each note begins. */
export function whistle(
  desk: Desk,
  t: number,
  pitch: number,
  volume: number,
  seconds: number,
  pan = -0.25,
): void {
  const frequency = frequencyOf(pitch);
  holdNote(desk, t, {
    volume,
    seconds,
    attack: 0.025,
    to: exit(desk, pan, 0.5, 0.3),
    overtones: [
      ['sine', frequency, 1],
      ['sine', frequency * 3, 0.05],
    ],
    wobble: 16,
  });
  const chiff = { frequency: frequency * 1.5, decay: 0.05, room: 0.3, sharpness: 4 };
  playNoise(desk, t, { volume: volume * 0.8, pan, ...chiff });
}

/** Bowed strings, two of them. */
export function strings(desk: Desk, t: number, pitch: number, volume: number, seconds: number): void {
  const frequency = frequencyOf(pitch);
  holdNote(desk, t, {
    volume,
    seconds,
    attack: 0.09,
    to: desk.sections.strings,
    overtones: [
      ['sawtooth', frequency, 0.5, -6],
      ['sawtooth', frequency, 0.5, 7],
    ],
    wobble: 8,
  });
}

/** A far-off choir, singing 'ah' on several pitches at once. */
export function choir(desk: Desk, t: number, pitches: number[], volume: number, seconds: number): void {
  for (const pitch of pitches) {
    const frequency = frequencyOf(pitch);
    holdNote(desk, t, {
      volume,
      seconds: seconds * 0.92,
      attack: Math.min(0.9, seconds * 0.3),
      to: desk.sections.choir,
      overtones: [
        ['sawtooth', frequency, 0.5, -9],
        ['sawtooth', frequency, 0.5, 8],
      ],
      wobble: 11,
    });
  }
}
