// What instruments and noises are made of: a tone, a knock of noise, a swell of noise, and a note that is held.
import { exit } from './desk.ts';
import type { Desk } from './desk.ts';
import { riseAndFade, strikeAndFade } from './envelope.ts';
import { addPart, freeAfter } from './graph.ts';
import type { Overtone } from './types.ts';

/** A source goes on for this long after it has become silent, in seconds, so that its end cannot be heard. */
const TAIL = 0.02;
/** A held note takes this long to die away once it is let go, in seconds. */
const RELEASE = 0.14;

/** A tone that is struck and fades. */
interface Tone {
  wave: OscillatorType;
  /** Hz. */
  frequency: number;
  /** Seconds until it is loudest. */
  attack: number;
  /** How loud it is then: gain. */
  peak: number;
  /** Seconds it takes to fade. */
  decay: number;
  /** Cents. */
  detune?: number;
  to: AudioNode;
}
/** A short bit of noise. */
interface Knock {
  /** Gain. */
  volume: number;
  /** -1 left, 1 right. */
  pan: number;
  /** The middle of what is heard of the noise, in Hz. */
  frequency?: number;
  /** Seconds it takes to fade. */
  decay?: number;
  /** How much of the room is in it: a gain. */
  room?: number;
  /** How narrow what is heard of it is, so how much like a tone: the Q of its filter. */
  sharpness?: number;
}
/** Noise that comes and goes. */
interface Swell {
  volume: number;
  attack: number;
  decay: number;
  pan: number;
  /** The middle of what is heard of the noise moves from here to there, in Hz. */
  from: number;
  to: number;
  room?: number;
  sharpness?: number;
}
/** A note that is held, with a wobble that comes in late. */
interface HeldNote {
  volume: number;
  /** How long it is held. */
  seconds: number;
  attack: number;
  overtones: Overtone[];
  /** How far the wobble goes, in cents. */
  wobble: number;
  to: AudioNode;
}

/** Plays a tone, and gives its source so that it can still be made to `glide`. */
export function playTone(desk: Desk, t: number, tone: Tone): OscillatorNode {
  const { wave, frequency, attack, peak, decay, detune = 0, to } = tone;
  const level = addPart(desk.context, 'Gain', { gain: 0 }, to);
  const source = addPart(desk.context, 'Oscillator', { type: wave, frequency, detune }, level);
  riseAndFade(level.gain, t, attack, peak, decay);
  source.start(t);
  source.stop(t + attack + decay + TAIL);
  freeAfter(source, level);
  return source;
}

/** Slides a tone from one frequency to another. */
export function glide(source: OscillatorNode, t: number, from: number, to: number, seconds: number): void {
  source.frequency.setValueAtTime(from, t);
  source.frequency.exponentialRampToValueAtTime(to, t + seconds);
}

/** Plays a short bit of noise. */
export function playNoise(desk: Desk, t: number, knock: Knock): void {
  const { volume, pan, frequency = 7000, decay = 0.05, room = 0.12, sharpness = 1.1 } = knock;
  const { context, random, whiteNoise } = desk;
  const level = addPart(context, 'Gain', { gain: 0 }, exit(desk, pan, room, 0));
  const band = addPart(context, 'BiquadFilter', { type: 'bandpass', frequency, Q: sharpness }, level);
  const source = addPart(context, 'BufferSource', { buffer: whiteNoise }, band);
  strikeAndFade(level.gain, t, volume, decay);
  source.start(t, random() * 0.5); // from another place each time, so that no two are alike
  source.stop(t + decay + TAIL);
  freeAfter(source, band, level);
}

/** Plays noise that comes and goes. */
export function playSwell(desk: Desk, t: number, swell: Swell): void {
  const { volume, attack, decay, pan, from, to, room = 0.3, sharpness = 1 } = swell;
  const { context, whiteNoise } = desk;
  const level = addPart(context, 'Gain', { gain: 0 }, exit(desk, pan, room, 0));
  const band = addPart(context, 'BiquadFilter', { type: 'bandpass', frequency: from, Q: sharpness }, level);
  const source = addPart(context, 'BufferSource', { buffer: whiteNoise, loop: true }, band);
  riseAndFade(level.gain, t, attack, volume, decay);
  band.frequency.setValueAtTime(from, t);
  band.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
  source.start(t);
  source.stop(t + attack + decay + TAIL);
  freeAfter(source, band, level);
}

/** Plays a note that is held. */
export function holdNote(desk: Desk, t: number, held: HeldNote): void {
  const { volume, seconds, attack, overtones, wobble, to } = held;
  const { context, random } = desk;
  const end = t + seconds + RELEASE;
  const letGoAt = Math.max(t + attack, t + seconds);
  const level = addPart(context, 'Gain', { gain: 0 }, to);
  const wobbleDepth = addPart(context, 'Gain', { gain: 0 });
  const wobbler = addPart(context, 'Oscillator', { frequency: 5.1 + random() * 0.5 }, wobbleDepth);
  const parts: AudioNode[] = [level, wobbleDepth];
  level.gain.setValueAtTime(0, t);
  level.gain.linearRampToValueAtTime(volume, t + attack);
  level.gain.setValueAtTime(volume, letGoAt);
  level.gain.linearRampToValueAtTime(0, letGoAt + RELEASE);
  wobbleDepth.gain.setValueAtTime(0, t);
  wobbleDepth.gain.linearRampToValueAtTime(wobble, t + 0.45);
  for (const [wave, frequency, amount, detune = 0] of overtones) {
    const share = addPart(context, 'Gain', { gain: amount }, level);
    const source = addPart(context, 'Oscillator', { type: wave, frequency, detune }, share);
    wobbleDepth.connect(source.detune);
    source.start(t);
    source.stop(end + attack);
    parts.push(share, source);
  }
  wobbler.start(t);
  wobbler.stop(end + attack);
  freeAfter(wobbler, ...parts);
}
