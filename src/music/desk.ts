// The mixing desk: what every sound goes through on its way out.
//
//   exits (left to right) ──────────────→ tone filter → compressor → master → peak curve → speakers
//     └ some of it → room, echo ────────────↗
//   the pad, the low strings, the strings and the choir each go through filters of their own, and then an exit
//
// It also has what everybody shares: the noise, the source of chance, and what is sounding now.
import { seededRandom } from './chance.ts';
import type { Random } from './chance.ts';
import { addPart } from './graph.ts';
import { fillWithRoom, fillWithSoftNoise, fillWithWhiteNoise, peakCurve } from './samples.ts';
import type { Sounding } from './types.ts';

/** How long the room answers, and how long the two kinds of noise are before they repeat, in seconds. */
const ROOM_SECONDS = 1.7;
const WHITE_NOISE_SECONDS = 2;
const SOFT_NOISE_SECONDS = 5;
/** The echo comes back after so many sixteenths. */
const ECHO_SIXTEENTHS = 3;
/** A sixteenth in seconds, until a piece says otherwise. */
const FIRST_BEAT = 0.15;
/** The chord until a piece begins: D minor, as semitones above the D that is 62. */
const FIRST_CHORD = [0, 3, 7, 12, 15];

/** The three resonances of a mouth that sings 'ah'. */
const VOWEL = [
  { frequency: 620, sharpness: 5, gain: 1 },
  { frequency: 1060, sharpness: 7, gain: 0.6 },
  { frequency: 2500, sharpness: 8, gain: 0.12 },
];

/** Where the instruments go that share a filter, so that their notes stay cheap. */
interface Sections {
  /** Closed for a moment, so that nothing sounds under a fanfare. */
  padLevel: GainNode;
  pad: AudioNode;
  lowStrings: AudioNode;
  strings: AudioNode;
  choir: AudioNode;
}
interface MainLine {
  context: BaseAudioContext;
  random: Random;
  /** Everything goes through it. Closed when the game waits, open in battle. */
  toneFilter: BiquadFilterNode;
  room: AudioNode;
  echo: DelayNode;
  /** The exits there are so far, by where they are and how much they have of the room and the echo. */
  exits: Map<string, StereoPannerNode>;
}
/** All that somebody needs to make a sound: the way out, noise to work with, and the key and chord of the moment. */
export interface Desk extends MainLine {
  sections: Sections;
  whiteNoise: AudioBuffer;
  softNoise: AudioBuffer;
  sounding: Sounding;
}

/** What everything goes through last. */
function addToneFilter(context: BaseAudioContext): BiquadFilterNode {
  const curve = addPart(context, 'WaveShaper', { curve: peakCurve() }, context.destination);
  const master = addPart(context, 'Gain', { gain: 0.7 }, curve); // the curve is for -2 to 2, so this is a gain of 1.4
  const compressor = addPart(
    context,
    'DynamicsCompressor',
    { threshold: -16, ratio: 3.5, attack: 0.01, release: 0.25 },
    master,
  );
  return addPart(context, 'BiquadFilter', { type: 'lowpass', frequency: 9000, Q: 0.3 }, compressor);
}

function addRoom(context: BaseAudioContext, random: Random, to: AudioNode): AudioNode {
  const { sampleRate } = context;
  const response = context.createBuffer(2, (sampleRate * ROOM_SECONDS) | 0, sampleRate);
  for (let ear = 0; ear < 2; ear++) fillWithRoom(response.getChannelData(ear), random);
  return addPart(context, 'Convolver', { buffer: response }, addPart(context, 'Gain', { gain: 0.55 }, to));
}

function addEcho(context: BaseAudioContext, to: AudioNode): DelayNode {
  const feedback = addPart(context, 'Gain', { gain: 0.36 });
  const muffled = addPart(context, 'BiquadFilter', { type: 'lowpass', frequency: 2400 }, to);
  const echo = addPart(context, 'Delay', { delayTime: FIRST_BEAT * ECHO_SIXTEENTHS }, muffled);
  echo.connect(feedback);
  feedback.connect(echo);
  return echo;
}

/** Both kinds of noise. */
function recordNoise(context: BaseAudioContext, random: Random) {
  const { sampleRate } = context;
  const whiteNoise = context.createBuffer(1, (sampleRate * WHITE_NOISE_SECONDS) | 0, sampleRate);
  const softNoise = context.createBuffer(1, (sampleRate * SOFT_NOISE_SECONDS) | 0, sampleRate);
  fillWithWhiteNoise(whiteNoise.getChannelData(0), random);
  fillWithSoftNoise(softNoise.getChannelData(0), random, sampleRate >> 1);
  return { whiteNoise, softNoise };
}

/**
 * The way out at a place from left (-1) to right (1), with so much of the room and of the echo in it. All sounds at the same quarter of the way share
 * one, so that notes stay cheap.
 */
export function exit(line: MainLine, pan: number, room: number, echo: number): AudioNode {
  const { context, exits } = line;
  const place = Math.round(pan * 4) / 4;
  const name = `${place}|${room}|${echo}`;
  const known = exits.get(name);
  if (known) return known;
  const panner = addPart(context, 'StereoPanner', { pan: place }, line.toneFilter);
  if (room) panner.connect(addPart(context, 'Gain', { gain: room }, line.room));
  if (echo) panner.connect(addPart(context, 'Gain', { gain: echo }, line.echo));
  exits.set(name, panner);
  return panner;
}

/** A far-off choir, singing 'ah'. */
function addChoir(line: MainLine): AudioNode {
  const { context } = line;
  const resonances = VOWEL.map(({ frequency, sharpness, gain }) => {
    const level = addPart(context, 'Gain', { gain }, exit(line, 0, 0.8, 0));
    return addPart(context, 'BiquadFilter', { type: 'bandpass', frequency, Q: sharpness }, level);
  });
  const choir = addPart(context, 'Gain', { gain: 1 });
  for (const resonance of resonances) choir.connect(resonance);
  return choir;
}

function addSections(line: MainLine): Sections {
  const lowpass = (frequency: number, sharpness: number, to: AudioNode) =>
    addPart(line.context, 'BiquadFilter', { type: 'lowpass', frequency, Q: sharpness }, to);
  const padLevel = addPart(line.context, 'Gain', { gain: 1 }, exit(line, 0, 0.6, 0));
  return {
    padLevel,
    pad: lowpass(900, 0.4, padLevel),
    lowStrings: lowpass(1900, 0.5, exit(line, 0.25, 0.3, 0)),
    strings: lowpass(1700, 0.4, exit(line, 0.25, 0.5, 0.2)),
    choir: addChoir(line),
  };
}

/** A desk on this audio context. What is left to chance follows from the seed. */
export function createDesk(context: BaseAudioContext, seed: number): Desk {
  const random = seededRandom(seed);
  const toneFilter = addToneFilter(context);
  const room = addRoom(context, random, toneFilter);
  const echo = addEcho(context, toneFilter);
  const noise = recordNoise(context, random);
  const line: MainLine = { context, random, toneFilter, room, echo, exits: new Map() };
  const sounding: Sounding = {
    t: 0,
    note: (i) => 62 + FIRST_CHORD[i % 5],
    root: 50,
    beat: FIRST_BEAT,
    key: 0,
    isMajor: false,
    brightUntil: 0,
    soloUntil: 0,
  };
  return { ...line, ...noise, sections: addSections(line), sounding };
}

/** The echo keeps the time of the piece: from `t` on, for sixteenths that last `beat` seconds. */
export function tuneEcho(desk: Desk, t: number, beat: number): void {
  desk.echo.delayTime.setTargetAtTime(beat * ECHO_SIXTEENTHS, t, 0.2);
}
