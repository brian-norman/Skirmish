// What the instruments and noises are made of: a single tone, a bit of noise, and a held note.
import type { Desk } from './desk.ts';
import type { Overtone } from './types.ts';

export type Tones = ReturnType<typeof makeTones>;

export function makeTones({ rnd, node, hiss, out, free }: Desk) {
  // In all that follows: t when it begins, m its pitch and f its frequency, v how loud, a the seconds it takes to get there, d the seconds it lasts.
  function osc(
    type: OscillatorType,
    f: number,
    t: number,
    a: number,
    peak: number,
    d: number,
    to: AudioNode,
    det = 0,
  ): OscillatorNode {
    const g = node('Gain', { gain: 0 }, to);
    const o = node('Oscillator', { type, frequency: f, detune: det }, g);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    o.start(t);
    o.stop(t + a + d + 0.02);
    free(o, g);
    return o;
  }
  const tick = (t: number, v: number, pan: number, f = 7000, d = 0.05, wet = 0.12, Q = 1.1) => {
    const g = node('Gain', { gain: 0 }, out(pan, wet, 0));
    const q = node('BiquadFilter', { type: 'bandpass', frequency: f, Q }, g);
    const n = node('BufferSource', { buffer: hiss }, q);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    n.start(t, rnd() * 0.5);
    n.stop(t + d + 0.02);
    free(n, q, g);
    return q;
  };
  const swell = (
    t: number,
    v: number,
    a: number,
    d: number,
    pan: number,
    f0: number,
    f1: number,
    wet = 0.3,
    Q = 1,
  ) => {
    const g = node('Gain', { gain: 0 }, out(pan, wet, 0));
    const q = node('BiquadFilter', { type: 'bandpass', frequency: f0, Q }, g);
    const n = node('BufferSource', { buffer: hiss, loop: true }, q); // noise that comes and goes
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    q.frequency.setValueAtTime(f0, t);
    q.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    n.start(t);
    n.stop(t + a + d + 0.02);
    free(n, q, g);
    return g;
  };
  const glideTo = (o: OscillatorNode, f0: number, f1: number, t: number, d: number) => {
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + d);
    return o;
  };
  const sing = (
    t: number,
    v: number,
    d: number,
    a: number,
    to: AudioNode,
    parts: Overtone[],
    wob: number,
  ) => {
    const g = node('Gain', { gain: 0 }, to);
    const end = t + d + 0.14;
    const w = node('Gain', { gain: 0 });
    const l = node('Oscillator', { frequency: 5.1 + rnd() * 0.5 }, w);
    const all: AudioNode[] = [g, w];
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.setValueAtTime(v, Math.max(t + a, t + d));
    g.gain.linearRampToValueAtTime(0, Math.max(t + a, t + d) + 0.14);
    w.gain.setValueAtTime(0, t);
    w.gain.linearRampToValueAtTime(wob, t + 0.45);
    for (const [type, f, amt, det] of parts) {
      const h = node('Gain', { gain: amt }, g);
      const o = node('Oscillator', { type, frequency: f, detune: det || 0 }, h);
      w.connect(o.detune);
      o.start(t);
      o.stop(end + a);
      all.push(h, o);
    }
    l.start(t);
    l.stop(end + a);
    free(l, ...all);
  };
  return { osc, tick, swell, glideTo, sing };
}
