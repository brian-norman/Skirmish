// The sounds of the player's own hand: at once, dry and short.
import { exit } from './desk.ts';
import { mallet, wood } from './instruments/struck.ts';
import { frequencyOf, OCTAVE } from './pitch.ts';
import { glide, playNoise, playTone } from './tones.ts';
import type { Tap, Taps, Touches } from './types.ts';

/** The notes that go with a piece in a minor and in a major key, in semitones above its home. Any of them fits any chord. */
const MINOR_SCALE = [0, 3, 5, 7, 10];
const MAJOR_SCALE = [0, 2, 4, 7, 9];
/** Troops picked up sound higher and higher, up to so many octaves. */
const MOST_OCTAVES = 2;
/** However many troops are sent, or bricks laid, no more of them are heard. */
const MOST_FEET = 5;
const MOST_BRICKS = 8;
/** How many troops make for one more foot. */
const TROOPS_PER_FOOT = 8;

/** Left, middle and right in turn. */
const sideToSide = (i: number) => ((i % 3) - 1) * 0.25;

const gather: Tap<Touches['gather']> = (desk, t, count) => {
  const { key, isMajor } = desk.sounding;
  const scale = isMajor ? MAJOR_SCALE : MINOR_SCALE;
  const octaves = Math.min(MOST_OCTAVES, Math.floor(count / 5));
  const frequency = frequencyOf(62 + key + scale[count % 5] + OCTAVE * octaves);
  const to = exit(desk, 0, 0.05, 0);
  playTone(desk, t, { wave: 'sine', frequency, attack: 0.002, peak: 0.07, decay: 0.07, to });
};

const release: Tap = (desk, t) => {
  const { key } = desk.sounding;
  const drop = { frequency: 400, attack: 0.002, peak: 0.06, decay: 0.1 };
  const source = playTone(desk, t, { wave: 'sine', ...drop, to: exit(desk, 0, 0.05, 0) });
  glide(source, t, frequencyOf(74 + key), frequencyOf(62 + key), 0.08);
};

/** Off they go. The more there are, the more feet. */
const send: Tap<Touches['send']> = (desk, t, troops) => {
  const rush = { frequency: 300, attack: 0.004, peak: 0.13, decay: 0.13 };
  const source = playTone(desk, t, { wave: 'triangle', ...rush, to: exit(desk, 0, 0.1, 0) });
  glide(source, t, 260, 620, 0.1);
  playNoise(desk, t, { volume: 0.08, pan: 0, frequency: 2200, decay: 0.09 });
  for (let i = 0; i < Math.min(MOST_FEET, troops / TROOPS_PER_FOOT); i++) {
    const foot = { frequency: 380 + i * 30, decay: 0.06 };
    playNoise(desk, t + 0.05 + i * 0.045, { volume: 0.1, pan: sideToSide(i), ...foot });
  }
};

/** Something is put down: stone for a castle, planks for a barracks. */
const place: Tap<Touches['place']> = (desk, t, piece) => {
  const isCastle = piece === 'castle';
  const thud = { frequency: 170, attack: 0.002, peak: 0.34, decay: 0.14 };
  const source = playTone(desk, t, { wave: 'sine', ...thud, to: exit(desk, 0, 0.1, 0) });
  glide(source, t, isCastle ? 140 : 190, isCastle ? 48 : 70, 0.08);
  playNoise(desk, t, { volume: 0.16, pan: 0, frequency: 1500, decay: 0.05 });
  if (isCastle) {
    playNoise(desk, t + 0.09, { volume: 0.16, pan: 0, frequency: 420, decay: 0.22, room: 0.3 });
    wood(desk, t + 0.1, 130, 0.22, 0);
  } else if (piece === 'barracks') {
    for (let i = 0; i < 2; i++) wood(desk, t + 0.1 + i * 0.1, 520 + i * 60, 0.14, 0.25);
  }
};

/** One knock for each piece of wall. */
const bricks: Tap<Touches['bricks']> = (desk, t, pieces) => {
  for (let i = 0; i < Math.min(MOST_BRICKS, pieces); i++) {
    const at = t + i * 0.055;
    const trowel = { frequency: 1500 + (i % 3) * 260, decay: 0.04, room: 0.15, sharpness: 3 };
    playNoise(desk, at, { volume: 0.17, pan: sideToSide(i), ...trowel });
    const stone = { frequency: 170 + (i % 3) * 22, attack: 0.002, peak: 0.14, decay: 0.07 };
    playTone(desk, at, { wave: 'sine', ...stone, to: exit(desk, 0, 0.1, 0) });
  }
};

/** Paper, and three notes of the chord. */
const card: Tap<Touches['card']> = (desk, t, which) => {
  playNoise(desk, t, { volume: 0.1, pan: 0, frequency: 1900, decay: 0.07 });
  [0, 2, 4].forEach((degree, i) => {
    const pitch = desk.sounding.note(degree + (which || 0)) + OCTAVE;
    mallet(desk, t + 0.05 + i * 0.06, pitch, 0.11, i * 0.25 - 0.25);
  });
};

const button: Tap = (desk, t) => {
  playNoise(desk, t, { volume: 0.13, pan: 0, frequency: 2600, decay: 0.03 });
};

/** Two low tones that do not go together. */
const no: Tap = (desk, t) => {
  const first = { frequency: 150, attack: 0.003, peak: 0.12, decay: 0.09 };
  playTone(desk, t, { wave: 'triangle', ...first, to: exit(desk, 0, 0, 0) });
  const second = { frequency: 141, attack: 0.003, peak: 0.1, decay: 0.1 };
  playTone(desk, t + 0.09, { wave: 'triangle', ...second, to: exit(desk, 0, 0, 0) });
};

const faster: Tap = (desk, t) => {
  for (let i = 0; i < 3; i++) {
    const tick = { frequency: 1500 + i * 700, decay: 0.03 };
    playNoise(desk, t + i * 0.04, { volume: 0.09, pan: i * 0.25, ...tick });
  }
};

const slower: Tap = (desk, t) => {
  for (let i = 0; i < 2; i++) {
    const tick = { frequency: 2200 - i * 900, decay: 0.04 };
    playNoise(desk, t + i * 0.07, { volume: 0.09, pan: -i * 0.25, ...tick });
  }
};

/** Everything runs down. */
const halt: Tap = (desk, t) => {
  const slump = { frequency: 300, attack: 0.004, peak: 0.09, decay: 0.2 };
  const source = playTone(desk, t, { wave: 'triangle', ...slump, to: exit(desk, 0, 0.3, 0) });
  glide(source, t, 330, 150, 0.18);
};

const join: Tap = (desk, t) => {
  mallet(desk, t, desk.sounding.note(2) + OCTAVE, 0.12, -0.25);
  mallet(desk, t + 0.11, desk.sounding.note(4) + OCTAVE, 0.13, 0.25);
};

const leave: Tap = (desk, t) => {
  mallet(desk, t, desk.sounding.note(4) + OCTAVE, 0.1, 0.25);
  mallet(desk, t + 0.11, desk.sounding.note(1) + OCTAVE, 0.1, -0.25);
};

/** Tick, and tock half a second later. */
const clock: Tap = (desk, t) => {
  wood(desk, t, 1700, 0.1, 0);
  wood(desk, t + 0.5, 1350, 0.07, 0);
};

const dice: Tap<Touches['dice']> = (desk, t, number) => {
  playNoise(desk, t, { volume: 0.05, pan: 0.25, frequency: 3400 + (number % 5) * 420, decay: 0.025 });
  const bounce = { frequency: 4200 - (number % 3) * 500, decay: 0.02 };
  playNoise(desk, t + 0.035, { volume: 0.035, pan: 0.25, ...bounce });
};

/** How each touch is made. */
export const TOUCHES: Taps = {
  gather,
  release,
  send,
  place,
  bricks,
  card,
  button,
  no,
  faster,
  slower,
  halt,
  join,
  leave,
  clock,
  dice,
};
