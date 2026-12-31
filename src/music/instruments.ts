// The orchestra: how each instrument plays one note.
import type { Desk } from './desk.ts';
import { frequencyOf } from './pitch.ts';
import type { Tones } from './tones.ts';

export type Instruments = ReturnType<typeof createInstruments>;

export function createInstruments(
  { addPart, sounding, exit, freeAfter }: Desk,
  { playTone, playNoise, playSwell, glide, holdNote }: Tones,
) {
  const mallet = (t: number, m: number, v: number, pan: number) => {
    const o = exit(pan, 0.35, 0.3);
    const f = frequencyOf(m);
    playTone('sine', f, t, 0.004, v, 0.55, o);
    playTone('sine', f * 3.93, t, 0.002, v * 0.22, 0.09, o);
    playTone('triangle', f, t, 0.004, v * 0.18, 0.2, o);
  };
  const glass = (t: number, m: number, v: number, pan: number) => {
    const o = exit(pan, 0.8, 0.35);
    const f = frequencyOf(m);
    playTone('sine', f, t, 0.012, v, 1.5, o);
    playTone('sine', f * 2.005, t, 0.01, v * 0.25, 0.7, o);
  };
  const bass = (t: number, m: number, v: number, d: number) => {
    const o = exit(0, 0.05, 0);
    const f = frequencyOf(m);
    playTone('sine', f, t, 0.012, v, d, o);
    playTone('triangle', f * 2, t, 0.01, v * 0.22, d * 0.5, o);
  };
  const padLevel = addPart('Gain', { gain: 1 }, exit(0, 0.6, 0));
  const padFilter = addPart('BiquadFilter', { type: 'lowpass', frequency: 900, Q: 0.4 }, padLevel);
  const pad = (t: number, notes: number[], v: number, d: number) => {
    const f = padFilter;
    notes.forEach((m, i) =>
      [-6, 6].forEach((det) => {
        const g = addPart('Gain', { gain: 0 }, f);
        const o = addPart(
          'Oscillator',
          { type: i ? 'triangle' : 'sine', frequency: frequencyOf(m + 12), detune: det },
          g,
        );
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(v, t + d * 0.4);
        g.gain.setValueAtTime(v, t + d * 0.75);
        g.gain.linearRampToValueAtTime(0, t + d * 1.3);
        o.start(t);
        o.stop(t + d * 1.3 + 0.05);
        freeAfter(o, g);
      }),
    );
  };
  const kick = (t: number, v: number) => {
    const o = playTone('sine', 110, t, 0.003, v, 0.24, exit(0, 0.05, 0));
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(43, t + 0.1);
  };
  const timpani = (t: number, m: number, v: number) => {
    while (m > 47) m -= 12;
    const f = frequencyOf(m);
    const o = playTone('sine', f, t, 0.004, v, 0.75, exit(-0.25, 0.5, 0));
    o.frequency.setValueAtTime(f * 1.35, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
    playNoise(t, v * 0.12, -0.25, 420, 0.06);
  };
  const snare = (t: number, v: number) => {
    playNoise(t, v * 3.2, 0.25, 3000, 0.12);
    playNoise(t, v * 1.2, 0.25, 6500, 0.07);
    playTone('triangle', 190, t, 0.002, v * 0.6, 0.06, exit(0.25, 0.12, 0));
  };
  const roll = (t: number, beats: number, v: number) => {
    for (let i = 0; i < beats * 2; i++) {
      snare(t + (i * sounding.beat) / 2, v * (0.25 + (0.75 * i) / (beats * 2)));
    }
  };
  const brass = (t: number, m: number, v: number, d: number, pan = -0.25) => {
    const f = addPart('BiquadFilter', { type: 'lowpass', frequency: 300, Q: 0.7 }, exit(pan, 0.5, 0));
    const g = addPart('Gain', { gain: 0 }, f);
    const end = t + d + 0.18;
    const o = [-7, 7].map((det) =>
      addPart('Oscillator', { type: 'sawtooth', frequency: frequencyOf(m), detune: det }, g),
    );
    f.frequency.setValueAtTime(260, t);
    f.frequency.linearRampToValueAtTime(900 + v * 14000, t + 0.09);
    f.frequency.linearRampToValueAtTime(480, end); // opens as it is blown harder
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.06);
    g.gain.linearRampToValueAtTime(v * 0.75, t + d);
    g.gain.linearRampToValueAtTime(0, end);
    for (const x of o) {
      x.start(t);
      x.stop(end + 0.02);
    }
    freeAfter(o[0], o[1], g, f);
  };
  const chugFilter = addPart(
    'BiquadFilter',
    { type: 'lowpass', frequency: 1900, Q: 0.5 },
    exit(0.25, 0.3, 0),
  );
  const chug = (t: number, m: number, v: number) =>
    playTone('sawtooth', frequencyOf(m), t, 0.008, v, 0.13, chugFilter, 5);
  // Instruments that hold a note, with a wobble that comes in late
  const flute = (t: number, m: number, v: number, d: number, pan = 0.25) => {
    const f = frequencyOf(m);
    holdNote(
      t,
      v,
      d,
      0.05,
      exit(pan, 0.5, 0.3),
      [
        ['sine', f, 1],
        ['triangle', f * 2, 0.12],
      ],
      9,
    );
    playSwell(t, v * 0.5, 0.03, 0.12, pan, f * 2, f * 2, 0.3, 3);
  };
  const whistle = (t: number, m: number, v: number, d: number, pan = -0.25) => {
    const f = frequencyOf(m);
    holdNote(
      t,
      v,
      d,
      0.025,
      exit(pan, 0.5, 0.3),
      [
        ['sine', f, 1],
        ['sine', f * 3, 0.05],
      ],
      16,
    );
    playNoise(t, v * 0.8, pan, f * 1.5, 0.05, 0.3, 4);
  };
  const stringsFilter = addPart(
    'BiquadFilter',
    { type: 'lowpass', frequency: 1700, Q: 0.4 },
    exit(0.25, 0.5, 0.2),
  );
  const strings = (t: number, m: number, v: number, d: number) => {
    const f = frequencyOf(m);
    holdNote(
      t,
      v,
      d,
      0.09,
      stringsFilter,
      [
        ['sawtooth', f, 0.5, -6],
        ['sawtooth', f, 0.5, 7],
      ],
      8,
    );
  };
  const pluck = (t: number, m: number, v: number, pan = 0) => {
    const f = frequencyOf(m);
    const g = addPart('Gain', { gain: 0 }, exit(pan, 0.35, 0.3));
    const q = addPart('BiquadFilter', { type: 'lowpass', frequency: f * 6, Q: 1 }, g);
    const o = addPart('Oscillator', { type: 'sawtooth', frequency: f }, q);
    const p = addPart('Oscillator', { type: 'triangle', frequency: f, detune: 4 }, q);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    q.frequency.setValueAtTime(Math.min(7000, f * 9), t);
    q.frequency.exponentialRampToValueAtTime(f * 1.3, t + 0.3);
    for (const x of [o, p]) {
      x.start(t);
      x.stop(t + 0.82);
    }
    freeAfter(o, p, q, g);
  };
  const vowels = [
    [620, 5, 1],
    [1060, 7, 0.6],
    [2500, 8, 0.12],
  ].map(([frequency, Q, gain]) =>
    addPart('BiquadFilter', { type: 'bandpass', frequency, Q }, addPart('Gain', { gain }, exit(0, 0.8, 0))),
  ); // a far-off choir, singing 'ah'
  const choirInput = addPart('Gain', { gain: 1 });
  for (const f of vowels) choirInput.connect(f);
  const choir = (t: number, notes: number[], v: number, d: number) => {
    for (const m of notes) {
      holdNote(
        t,
        v,
        d * 0.92,
        Math.min(0.9, d * 0.3),
        choirInput,
        [
          ['sawtooth', frequencyOf(m), 0.5, -9],
          ['sawtooth', frequencyOf(m), 0.5, 8],
        ],
        11,
      );
    }
  };
  const bell = (t: number, m: number, v: number, pan: number, d = 2.4) => {
    const o = exit(pan, 0.6, 0);
    const f = frequencyOf(m);
    for (const [r, a, l] of [
      [0.5, 0.5, 1],
      [1, 1, 0.8],
      [1.19, 0.4, 0.6],
      [1.5, 0.3, 0.45],
      [2, 0.45, 0.4],
      [2.76, 0.22, 0.2],
    ]) {
      playTone('sine', f * r, t, 0.003, v * a, d * l, o);
    }
    playNoise(t, v * 0.5, pan, 2600, 0.03);
  };
  const tom = (t: number, k: number, v: number) => {
    const f = [82, 110, 147][k];
    glide(playTone('sine', f, t, 0.003, v, 0.32, exit(k * 0.35 - 0.35, 0.3, 0)), f * 1.5, f, t, 0.07);
    playNoise(t, v * 0.25, k * 0.35 - 0.35, 700, 0.04);
  };
  const anvil = (t: number, v: number, pan: number, f = 1150, d = 0.35, wet = 0.45) => {
    const o = exit(pan, wet, 0);
    playTone('sine', f, t, 0.001, v, d, o);
    playTone('sine', f * 2.63, t, 0.001, v * 0.55, d * 0.6, o);
    playTone('sine', f * 4.17, t, 0.001, v * 0.25, d * 0.3, o);
    playNoise(t, v * 0.8, pan, 5200, 0.02);
  };
  const wood = (t: number, f: number, v: number, pan: number, wet = 0.2) => {
    playTone('sine', f, t, 0.001, v, 0.07, exit(pan, wet, 0));
    playTone('sine', f * 2.4, t, 0.001, v * 0.35, 0.03, exit(pan, wet, 0));
    playNoise(t, v * 0.3, pan, f * 3, 0.02);
  };
  return {
    ...{ mallet, glass, bass, padLevel, pad, kick, timpani, snare, roll, brass, chug },
    ...{ flute, whistle, strings, pluck, choir, bell, tom, anvil, wood },
  };
}
