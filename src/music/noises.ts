// The noises that come from a place on the map: how each is made. Which event makes which is in heard-events.ts, and how loud it is in hearing.ts.
import { exit } from './desk.ts';
import { SILENT } from './envelope.ts';
import { addPart, freeAfter } from './graph.ts';
import { kick } from './instruments/drums.ts';
import { bell, mallet, wood } from './instruments/struck.ts';
import { frequencyOf, OCTAVE } from './pitch.ts';
import { glide, playNoise, playSwell, playTone } from './tones.ts';
import type { NoiseMaker, NoiseMakers, Noises } from './types.ts';

/** A bomb is heard falling for at least so many seconds. */
const SHORTEST_FALL = 0.3;

/** Steel on steel, never twice the same. */
const clash: NoiseMaker = (desk, t, { pan, loudness, room }) => {
  const { random } = desk;
  const volume = loudness * 1.7;
  const frequency = 1500 + random() * 1500;
  const ring = { frequency, attack: 0.001, peak: 0.045 * volume, decay: 0.09 + random() * 0.12 };
  playTone(desk, t, { wave: 'triangle', ...ring, to: exit(desk, pan, room, 0) });
  const over = { frequency: frequency * 1.71, attack: 0.001, peak: 0.035 * volume, decay: 0.14 };
  playTone(desk, t, { wave: 'sine', ...over, to: exit(desk, pan, room, 0) });
  playNoise(desk, t, { volume: 0.09 * volume, pan, frequency: 3600 + random() * 1500, decay: 0.03, room });
};

const fallen: NoiseMaker = (desk, t, { pan, loudness, room }) => {
  const volume = loudness * 1.3;
  const thud = { frequency: 120, attack: 0.004, peak: 0.16 * volume, decay: 0.12 };
  glide(playTone(desk, t, { wave: 'sine', ...thud, to: exit(desk, pan, room, 0) }), t, 130, 62, 0.09);
  playNoise(desk, t + 0.03, { volume: 0.07 * volume, pan, frequency: 520, decay: 0.07, room });
};

const chip: NoiseMaker = (desk, t, { pan, loudness, room }) => {
  const { random } = desk;
  const volume = loudness * 1.8;
  const splinter = { frequency: 1100 + random() * 900, decay: 0.035, room, sharpness: 3 };
  playNoise(desk, t, { volume: 0.17 * volume, pan, ...splinter });
  const stone = { frequency: 380 + random() * 160, attack: 0.001, peak: 0.05 * volume, decay: 0.04 };
  playTone(desk, t, { wave: 'sine', ...stone, to: exit(desk, pan, room, 0) });
};

/** The wall sinks, and six stones follow, each lower than the one before. */
const crumble: NoiseMaker = (desk, t, { pan, loudness, room }) => {
  const thud = { frequency: 100, attack: 0.004, peak: 0.24 * loudness, decay: 0.3 };
  glide(playTone(desk, t, { wave: 'sine', ...thud, to: exit(desk, pan, room, 0) }), t, 115, 45, 0.25);
  playNoise(desk, t, { volume: 0.2 * loudness, pan, frequency: 420, decay: 0.4, room });
  for (let i = 0; i < 6; i++) {
    playNoise(desk, t + 0.03 + i * 0.05 + desk.random() * 0.03, {
      volume: 0.17 * loudness * (1 - i * 0.12),
      pan,
      frequency: 1700 - i * 190,
      decay: 0.05,
      room,
      sharpness: 2.5,
    });
  }
};

/** Each building has a note of its own in the chord. */
const recruit: NoiseMaker<Noises['recruit']> = (desk, t, { pan, loudness, room }, building) => {
  const frequency = frequencyOf(desk.sounding.note(2 + (building % 3)) + OCTAVE);
  const pip = { frequency, attack: 0.004, peak: 0.075 * loudness, decay: 0.09 };
  const source = playTone(desk, t, { wave: 'sine', ...pip, to: exit(desk, pan, room, 0) });
  glide(source, t, frequency * 0.8, frequency, 0.05);
};

/** A whistle that sinks and gets louder until it lands, and the air it pushes ahead of it. */
const falling: NoiseMaker<Noises['falling']> = (desk, t, { pan, loudness }, seconds) => {
  const { context } = desk;
  const fall = Math.max(SHORTEST_FALL, seconds);
  const level = addPart(context, 'Gain', { gain: 0 }, exit(desk, pan, 0.35, 0));
  const source = addPart(context, 'Oscillator', { type: 'sine' }, level);
  source.frequency.setValueAtTime(2100, t);
  source.frequency.exponentialRampToValueAtTime(480, t + fall);
  level.gain.setValueAtTime(SILENT, t);
  level.gain.exponentialRampToValueAtTime(0.07 * loudness, t + fall * 0.9);
  level.gain.linearRampToValueAtTime(0, t + fall);
  source.start(t);
  source.stop(t + fall + 0.02);
  freeAfter(source, level);
  const air = { attack: fall * 0.95, decay: 0.05, from: 2600, to: 700, sharpness: 2 };
  playSwell(desk, t, { volume: 0.05 * loudness, pan, ...air });
};

/** The blast, and bits that come down. */
const boom: NoiseMaker = (desk, t, { pan, loudness }) => {
  const { random } = desk;
  const blast = { frequency: 120, attack: 0.002, peak: 0.62 * loudness, decay: 0.75 };
  glide(playTone(desk, t, { wave: 'sine', ...blast, to: exit(desk, pan, 0.4, 0) }), t, 135, 32, 0.35);
  kick(desk, t, 0.4 * loudness);
  const rumble = { frequency: 260, decay: 0.9, room: 0.5, sharpness: 0.7 };
  playNoise(desk, t, { volume: 0.5 * loudness, pan, ...rumble });
  const crash = { frequency: 1300, decay: 0.28, room: 0.5, sharpness: 0.6 };
  playNoise(desk, t, { volume: 0.28 * loudness, pan, ...crash });
  for (let i = 0; i < 9; i++) {
    playNoise(desk, t + 0.22 + random() * 0.75, {
      volume: 0.07 * loudness * random(),
      pan: Math.max(-1, Math.min(1, pan + random() * 0.8 - 0.4)),
      frequency: 700 + random() * 1800,
      decay: 0.05,
      room: 0.4,
      sharpness: 3,
    });
  }
};

/** The cloth flaps, and catches the wind. */
const chute: NoiseMaker = (desk, t, { pan, loudness }) => {
  const volume = loudness * 2.2;
  for (let i = 0; i < 9; i++) {
    const flap = { frequency: 900 + (i % 2) * 350, decay: 0.06, room: 0.4 };
    playNoise(desk, t + i * 0.085, { volume: 0.05 * volume * (1 - i * 0.07), pan, ...flap });
  }
  const wind = { attack: 0.25, decay: 0.7, from: 1500, to: 500, room: 0.4 };
  playSwell(desk, t, { volume: 0.05 * volume, pan, ...wind });
};

/** A wooden crate touches down, and comes to rest. */
const land: NoiseMaker = (desk, t, { pan, loudness }) => {
  wood(desk, t, 150, 0.3 * loudness, pan, 0.3);
  playNoise(desk, t, { volume: 0.2 * loudness, pan, frequency: 330, decay: 0.12, room: 0.3 });
  wood(desk, t + 0.11, 210, 0.13 * loudness, pan, 0.3);
  wood(desk, t + 0.17, 180, 0.07 * loudness, pan, 0.3);
};

/** The boards break one after the other. */
const crack: NoiseMaker = (desk, t, { pan, loudness, room }) => {
  for (let i = 0; i < 4; i++) {
    const board = { frequency: 900 + i * 500, decay: 0.03, room, sharpness: 4 };
    playNoise(desk, t + i * 0.022, { volume: 0.14 * loudness, pan, ...board });
  }
  wood(desk, t + 0.09, 240, 0.2 * loudness, pan, 0.3);
};

/** A wagon wheel, once round. */
const creak: NoiseMaker = (desk, t, { pan, loudness }) => {
  [0, 0.16].forEach((late, i) => {
    const at = t + late;
    const squeak = { frequency: 210, attack: 0.02, peak: 0.05 * loudness, decay: 0.13 };
    const source = playTone(desk, at, { wave: 'triangle', ...squeak, to: exit(desk, pan, 0.2, 0) });
    glide(source, at, 190 + i * 50, 250 + i * 40, 0.12);
    wood(desk, at + 0.1, 170 + i * 30, 0.07 * loudness, pan, 0.2);
  });
};

/** A question, as somebody makes up their mind. */
const turn: NoiseMaker = (desk, t, { pan, loudness }) => {
  const doubt = { frequency: 500, attack: 0.02, peak: 0.065 * loudness, decay: 0.28 };
  const source = playTone(desk, t, { wave: 'triangle', ...doubt, to: exit(desk, pan, 0.4, 0.2) });
  glide(source, t, 380, 820 + desk.random() * 120, 0.22);
};

/** A rival builds: three knocks, lower for a castle. */
const raised: NoiseMaker<Noises['raised']> = (desk, t, { pan, loudness }, kind) => {
  const frequency = kind === 'castle' ? 170 : 260;
  for (let i = 0; i < 3; i++) {
    wood(desk, t + i * 0.11, frequency * (1 + i * 0.12), 0.15 * loudness, pan, 0.3);
  }
};

/** A bell that is rung in a hurry: somebody is at one of your buildings. */
const alarm: NoiseMaker = (desk, t, { pan, loudness }) => {
  [0, 0.2, 0.4].forEach((late, i) => {
    const pitch = desk.sounding.root + 2 * OCTAVE + (i % 2 ? 0 : 7);
    bell(desk, t + late, pitch, 0.045 * loudness, pan, 0.9);
  });
};

/** And you at one of theirs: a step up for every bit of the dial. */
const gaining: NoiseMaker<Noises['gaining']> = (desk, t, { pan }, parts) => {
  mallet(desk, t, desk.sounding.note(2 + parts) + OCTAVE, 0.06 + 0.012 * parts, pan);
};

/** Two knocks on the lid of a crate, higher for every bit of the dial. */
const prying: NoiseMaker<Noises['prying']> = (desk, t, { pan }, parts) => {
  wood(desk, t, 260 + parts * 45, 0.13, pan, 0.25);
  wood(desk, t + 0.07, 300 + parts * 45, 0.08, pan, 0.25);
};

/** How each noise is made. */
export const NOISES: NoiseMakers = {
  clash,
  fallen,
  chip,
  crumble,
  recruit,
  falling,
  boom,
  chute,
  land,
  crack,
  creak,
  turn,
  raised,
  alarm,
  gaining,
  prying,
};
