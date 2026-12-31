// The orchestra: how each instrument plays one note.
import type { Desk } from './desk.ts';
import { hz } from './pitch.ts';
import type { Tones } from './tones.ts';

export type Instruments = ReturnType<typeof makeInstruments>;

export function makeInstruments({ node, now, out, free }: Desk, { osc, tick, swell, glideTo, sing }: Tones) {
  const mallet = (t: number, m: number, v: number, pan: number) => {
    const o = out(pan, 0.35, 0.3);
    const f = hz(m);
    osc('sine', f, t, 0.004, v, 0.55, o);
    osc('sine', f * 3.93, t, 0.002, v * 0.22, 0.09, o);
    osc('triangle', f, t, 0.004, v * 0.18, 0.2, o);
  };
  const glass = (t: number, m: number, v: number, pan: number) => {
    const o = out(pan, 0.8, 0.35);
    const f = hz(m);
    osc('sine', f, t, 0.012, v, 1.5, o);
    osc('sine', f * 2.005, t, 0.01, v * 0.25, 0.7, o);
  };
  const bass = (t: number, m: number, v: number, d: number) => {
    const o = out(0, 0.05, 0);
    const f = hz(m);
    osc('sine', f, t, 0.012, v, d, o);
    osc('triangle', f * 2, t, 0.01, v * 0.22, d * 0.5, o);
  };
  const duck = node('Gain', { gain: 1 }, out(0, 0.6, 0));
  const soft = node('BiquadFilter', { type: 'lowpass', frequency: 900, Q: 0.4 }, duck);
  const pad = (t: number, notes: number[], v: number, d: number) => {
    const f = soft;
    notes.forEach((m, i) =>
      [-6, 6].forEach((det) => {
        const g = node('Gain', { gain: 0 }, f);
        const o = node(
          'Oscillator',
          { type: i ? 'triangle' : 'sine', frequency: hz(m + 12), detune: det },
          g,
        );
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(v, t + d * 0.4);
        g.gain.setValueAtTime(v, t + d * 0.75);
        g.gain.linearRampToValueAtTime(0, t + d * 1.3);
        o.start(t);
        o.stop(t + d * 1.3 + 0.05);
        free(o, g);
      }),
    );
  };
  const kick = (t: number, v: number) => {
    const o = osc('sine', 110, t, 0.003, v, 0.24, out(0, 0.05, 0));
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(43, t + 0.1);
  };
  const timp = (t: number, m: number, v: number) => {
    while (m > 47) m -= 12;
    const f = hz(m);
    const o = osc('sine', f, t, 0.004, v, 0.75, out(-0.25, 0.5, 0));
    o.frequency.setValueAtTime(f * 1.35, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
    tick(t, v * 0.12, -0.25, 420, 0.06);
  };
  const snare = (t: number, v: number) => {
    tick(t, v * 3.2, 0.25, 3000, 0.12);
    tick(t, v * 1.2, 0.25, 6500, 0.07);
    osc('triangle', 190, t, 0.002, v * 0.6, 0.06, out(0.25, 0.12, 0));
  };
  const roll = (t: number, beats: number, v: number) => {
    for (let i = 0; i < beats * 2; i++) snare(t + (i * now.beat) / 2, v * (0.25 + (0.75 * i) / (beats * 2)));
  };
  const brass = (t: number, m: number, v: number, d: number, pan = -0.25) => {
    const f = node('BiquadFilter', { type: 'lowpass', frequency: 300, Q: 0.7 }, out(pan, 0.5, 0));
    const g = node('Gain', { gain: 0 }, f);
    const end = t + d + 0.18;
    const o = [-7, 7].map((det) =>
      node('Oscillator', { type: 'sawtooth', frequency: hz(m), detune: det }, g),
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
    free(o[0], o[1], g, f);
  };
  const bow = node('BiquadFilter', { type: 'lowpass', frequency: 1900, Q: 0.5 }, out(0.25, 0.3, 0));
  const chug = (t: number, m: number, v: number) => osc('sawtooth', hz(m), t, 0.008, v, 0.13, bow, 5);
  // Instruments that hold a note, with a wobble that comes in late
  const flute = (t: number, m: number, v: number, d: number, pan = 0.25) => {
    const f = hz(m);
    sing(
      t,
      v,
      d,
      0.05,
      out(pan, 0.5, 0.3),
      [
        ['sine', f, 1],
        ['triangle', f * 2, 0.12],
      ],
      9,
    );
    swell(t, v * 0.5, 0.03, 0.12, pan, f * 2, f * 2, 0.3, 3);
  };
  const whistle = (t: number, m: number, v: number, d: number, pan = -0.25) => {
    const f = hz(m);
    sing(
      t,
      v,
      d,
      0.025,
      out(pan, 0.5, 0.3),
      [
        ['sine', f, 1],
        ['sine', f * 3, 0.05],
      ],
      16,
    );
    tick(t, v * 0.8, pan, f * 1.5, 0.05, 0.3, 4);
  };
  const sawn = node('BiquadFilter', { type: 'lowpass', frequency: 1700, Q: 0.4 }, out(0.25, 0.5, 0.2));
  const strings = (t: number, m: number, v: number, d: number) => {
    const f = hz(m);
    sing(
      t,
      v,
      d,
      0.09,
      sawn,
      [
        ['sawtooth', f, 0.5, -6],
        ['sawtooth', f, 0.5, 7],
      ],
      8,
    );
  };
  const pluck = (t: number, m: number, v: number, pan = 0) => {
    const f = hz(m);
    const g = node('Gain', { gain: 0 }, out(pan, 0.35, 0.3));
    const q = node('BiquadFilter', { type: 'lowpass', frequency: f * 6, Q: 1 }, g);
    const o = node('Oscillator', { type: 'sawtooth', frequency: f }, q);
    const p = node('Oscillator', { type: 'triangle', frequency: f, detune: 4 }, q);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    q.frequency.setValueAtTime(Math.min(7000, f * 9), t);
    q.frequency.exponentialRampToValueAtTime(f * 1.3, t + 0.3);
    for (const x of [o, p]) {
      x.start(t);
      x.stop(t + 0.82);
    }
    free(o, p, q, g);
  };
  const ah = [
    [620, 5, 1],
    [1060, 7, 0.6],
    [2500, 8, 0.12],
  ].map(([frequency, Q, gain]) =>
    node('BiquadFilter', { type: 'bandpass', frequency, Q }, node('Gain', { gain }, out(0, 0.8, 0))),
  ); // a far-off choir, singing 'ah'
  const voices = node('Gain', { gain: 1 });
  for (const f of ah) voices.connect(f);
  const choir = (t: number, notes: number[], v: number, d: number) => {
    for (const m of notes) {
      sing(
        t,
        v,
        d * 0.92,
        Math.min(0.9, d * 0.3),
        voices,
        [
          ['sawtooth', hz(m), 0.5, -9],
          ['sawtooth', hz(m), 0.5, 8],
        ],
        11,
      );
    }
  };
  const bell = (t: number, m: number, v: number, pan: number, d = 2.4) => {
    const o = out(pan, 0.6, 0);
    const f = hz(m);
    for (const [r, a, l] of [
      [0.5, 0.5, 1],
      [1, 1, 0.8],
      [1.19, 0.4, 0.6],
      [1.5, 0.3, 0.45],
      [2, 0.45, 0.4],
      [2.76, 0.22, 0.2],
    ]) {
      osc('sine', f * r, t, 0.003, v * a, d * l, o);
    }
    tick(t, v * 0.5, pan, 2600, 0.03);
  };
  const tom = (t: number, k: number, v: number) => {
    const f = [82, 110, 147][k];
    glideTo(osc('sine', f, t, 0.003, v, 0.32, out(k * 0.35 - 0.35, 0.3, 0)), f * 1.5, f, t, 0.07);
    tick(t, v * 0.25, k * 0.35 - 0.35, 700, 0.04);
  };
  const anvil = (t: number, v: number, pan: number, f = 1150, d = 0.35, wet = 0.45) => {
    const o = out(pan, wet, 0);
    osc('sine', f, t, 0.001, v, d, o);
    osc('sine', f * 2.63, t, 0.001, v * 0.55, d * 0.6, o);
    osc('sine', f * 4.17, t, 0.001, v * 0.25, d * 0.3, o);
    tick(t, v * 0.8, pan, 5200, 0.02);
  };
  const wood = (t: number, f: number, v: number, pan: number, wet = 0.2) => {
    osc('sine', f, t, 0.001, v, 0.07, out(pan, wet, 0));
    osc('sine', f * 2.4, t, 0.001, v * 0.35, 0.03, out(pan, wet, 0));
    tick(t, v * 0.3, pan, f * 3, 0.02);
  };
  return {
    ...{ mallet, glass, bass, duck, pad, kick, timp, snare, roll, brass, chug },
    ...{ flute, whistle, strings, pluck, choir, bell, tom, anvil, wood },
  };
}
