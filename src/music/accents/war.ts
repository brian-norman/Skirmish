// The accents for the turns of the war as a whole: its beginning and end, the last stand, the time of day, and what falls from the sky.
import { pick } from '../chance.ts';
import type { Desk } from '../desk.ts';
import { kick, roll, timpani } from '../instruments/drums.ts';
import { brass, choir, flute, strings } from '../instruments/held.ts';
import { bell, glass } from '../instruments/struck.ts';
import { OCTAVE } from '../pitch.ts';
import { playNoise } from '../tones.ts';
import type { Answer, Moment } from '../types.ts';

/** For so many sixteenths after a war is won or lost the march makes way for what the orchestra says about it. */
const WIN_LENGTH = 24;
const LOSE_LENGTH = 34;

/** A roll, two short calls and a long one. */
export const begin: Answer = (desk, { t, beat, note, root }) => {
  roll(desk, t, 4, 0.05);
  [0, 2, 3].forEach((degree, i) =>
    brass(desk, t + (4 + i * 2) * beat, note(degree), 0.07, (i === 2 ? 8 : 1.6) * beat, -0.25 + i * 0.25),
  );
  timpani(desk, t + 4 * beat, root, 0.26);
  timpani(desk, t + 8 * beat, root, 0.32);
};

/** The sun comes up: a run of glass, and a flute that wakes. */
export const dawn: Answer = (desk, { t, step, beat, note }) => {
  desk.sounding.brightUntil = step + 12;
  roll(desk, t, 4, 0.05);
  const run = pick(desk.random, [
    [0, 2, 4, 6, 7],
    [0, 4, 2, 6, 9],
    [2, 4, 5, 7, 9],
  ]);
  run.forEach((degree, i) => glass(desk, t + i * beat, note(degree) + OCTAVE, 0.08, -0.4 + i * 0.2));
  flute(desk, t + 5 * beat, note(4) + OCTAVE, 0.045, 3 * beat);
  flute(desk, t + 8 * beat, note(5) + OCTAVE, 0.045, 6 * beat);
};

/** A bell from a village somewhere. */
export const dusk: Answer = (desk, { t, beat, root }) => {
  bell(desk, t, root + OCTAVE, 0.05, 0.5, 3.5);
  bell(desk, t + 8 * beat, root + OCTAVE, 0.035, 0.5, 3.5);
};

/** Two are left. */
export const final: Answer = (desk, { t, step, beat, note, root }) => {
  desk.sounding.brightUntil = step + 24;
  bell(desk, t, root + OCTAVE, 0.07, 0, 4);
  [0, 2, 4, 6].forEach((at, i) => timpani(desk, t + at * beat, root - (i % 2 ? 0 : OCTAVE), 0.26 + i * 0.04));
  [0, 1, 2].forEach((degree, i) => brass(desk, t + 8 * beat, note(degree), 0.07, 8 * beat, i * 0.25 - 0.25));
};

/** The drums under an airstrike. The blast itself is a noise. */
export const boom: Answer = (desk, { t, beat, root }) => {
  timpani(desk, t, root - OCTAVE, 0.4);
  timpani(desk, t + 3 * beat, root - OCTAVE, 0.22);
};

/** Three blows, a chord with voices in it, and a cymbal. */
export const out: Answer = (desk, { t, step, beat, note, root }) => {
  desk.sounding.brightUntil = step + 20;
  roll(desk, t, 2, 0.08);
  [0, 2, 5].forEach((at, i) => {
    kick(desk, t + at * beat, 0.45);
    timpani(desk, t + at * beat, root - (i === 2 ? OCTAVE : 0), 0.4);
  });
  [0, 1, 2].forEach((degree, i) => brass(desk, t + 2 * beat, note(degree), 0.08, 8 * beat, i * 0.25 - 0.25));
  choir(desk, t + 2 * beat, [note(2), note(3), note(4)], 0.05, 10 * beat);
  playNoise(desk, t + 2 * beat, { volume: 0.11, pan: 0, frequency: 4800, decay: 1.3 });
};

/** Drums that come nearer, and two horns. */
export const stand: Answer = (desk, { t, step, beat, note, root }) => {
  desk.sounding.brightUntil = step + 24;
  for (let i = 0; i < 4; i++) timpani(desk, t + i * 2 * beat, root, 0.2 + i * 0.06);
  roll(desk, t, 8, 0.07);
  [0, 2].forEach((degree, i) => brass(desk, t + 8 * beat, note(degree), 0.085, 6 * beat, i * 0.5 - 0.25));
  kick(desk, t + 8 * beat, 0.4);
};

/** The last stand is over, and they are still there. */
export const held: Answer = (desk, { t, beat, note, root }) => {
  [0, 2, 4].forEach((degree, i) => {
    brass(desk, t + i * 2 * beat, note(degree), 0.065, (i === 2 ? 7 : 1.8) * beat, 0);
    glass(desk, t + (i * 2 + 1) * beat, note(degree) + 2 * OCTAVE, 0.05, 0.25);
  });
  timpani(desk, t + 4 * beat, root, 0.3);
};

/** Nothing but the end is heard: no march for `sixteenths`, and no pad until it comes back after them. */
function clearTheStage(desk: Desk, { t, step, beat }: Moment, sixteenths: number, silence: PadSilence): void {
  desk.sounding.brightUntil = step + sixteenths;
  desk.sounding.soloUntil = step + sixteenths;
  const { gain } = desk.sections.padLevel;
  gain.setTargetAtTime(0, t, silence.fadeOut);
  gain.setTargetAtTime(1, t + silence.sixteenths * beat, silence.fadeIn);
}
/** How long the pad is silent, and how slowly it goes and comes back: the time constants, in seconds. */
interface PadSilence {
  sixteenths: number;
  fadeOut: number;
  fadeIn: number;
}

/** A fanfare, and at last a major chord. */
export const win: Answer = (desk, moment) => {
  const { t, beat, key } = moment;
  const home = 50 + key;
  clearTheStage(desk, moment, WIN_LENGTH, { sixteenths: 22, fadeOut: 0.03, fadeIn: 0.6 });
  roll(desk, t + 4 * beat, 8, 0.06);
  const fanfare = [
    { at: 0, high: 0, low: -5, length: 1.6 },
    { at: 2, high: 4, low: 0, length: 0.8 },
    { at: 3, high: 7, low: 4, length: 0.8 },
    { at: 4, high: 12, low: 7, length: 14 },
  ];
  for (const { at, high, low, length } of fanfare) {
    brass(desk, t + at * beat, home + high, 0.09, length * beat, -0.25);
    brass(desk, t + at * beat, home + low, 0.06, length * beat, 0.25);
    timpani(desk, t + at * beat, home, 0.3);
  }
  choir(desk, t + 4 * beat, [home + 12, home + 16, home + 19], 0.06, 16 * beat);
  [0, 4, 7, 12, 16].forEach((semitones, i) =>
    glass(desk, t + (5 + i) * beat, home + OCTAVE + semitones, 0.09, -0.4 + i * 0.2),
  );
};

/** The theme once more, slowly, on one instrument. */
export const lose: Answer = (desk, moment) => {
  const { t, beat, key } = moment;
  const home = 62 + key;
  const low = home - OCTAVE;
  clearTheStage(desk, moment, LOSE_LENGTH, { sixteenths: 34, fadeOut: 0.05, fadeIn: 0.8 });
  bell(desk, t, low, 0.07, 0, 4);
  timpani(desk, t, low, 0.3);
  const theme = [
    { at: 0, semitones: 7, length: 6 },
    { at: 6, semitones: 3, length: 4 },
    { at: 10, semitones: 2, length: 6 },
    { at: 16, semitones: 0, length: 14 },
  ];
  for (const { at, semitones, length } of theme) {
    strings(desk, t + at * beat, home + semitones, 0.07, length * beat);
    flute(desk, t + at * beat, home + semitones + OCTAVE, 0.03, length * beat);
  }
  choir(desk, t + 16 * beat, [low, home - 5, home + 3], 0.05, 14 * beat);
  timpani(desk, t + 16 * beat, low, 0.24);
  bell(desk, t + 24 * beat, low, 0.05, 0, 4);
};
