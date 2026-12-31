// The accents for what people do: orders, the crown, the foe of a mission, and those who speak.
import { goesOn, pick } from '../chance.ts';
import { exit } from '../desk.ts';
import { snare, timpani, tom } from '../instruments/drums.ts';
import { brass } from '../instruments/held.ts';
import { glass, mallet } from '../instruments/struck.ts';
import { OCTAVE } from '../pitch.ts';
import { playTone } from '../tones.ts';
import type { Accents, Answer } from '../types.ts';

/** More troops than this are a company, and answered by a horn. */
const COMPANY = 14;
/** And more than this are an army, with drums. */
const ARMY = 45;

/** How high somebody talks, in Hz: the Major booms, the Mason is gruff, the Magpie chirps. */
const VOICES: Record<string, number | undefined> = { magpie: 390, duchess: 310, bees: 210, major: 120 };
const USUAL_VOICE = 150;

/** You sent troops. An army answers louder than a patrol. */
export const send: Answer<Accents['send']> = (desk, { t, beat, note, root }, troops) => {
  mallet(desk, t, note(4) + 2 * OCTAVE, 0.08, 0.1);
  if (troops > COMPANY) {
    brass(desk, t, note(1), 0.045, 1.5 * beat);
    brass(desk, t + 2 * beat, note(2), 0.05, 3 * beat);
  }
  if (troops > ARMY) {
    timpani(desk, t, root, 0.24);
    timpani(desk, t + 2 * beat, root, 0.28);
  }
};

/** You robbed whoever wore the crown: a handful of coins. */
export const prize: Answer = (desk, { t, beat, note }) => {
  for (let i = 0; i < 7; i++) {
    const pitch = note(4 + (i % 5)) + OCTAVE + (i > 4 ? OCTAVE : 0);
    glass(desk, t + (i * beat) / 2, pitch, 0.035, pick(desk.random, [-0.5, 0, 0.5]));
  }
};

/** You wear the crown. */
export const crown: Answer = (desk, { t, beat, note, root }) => {
  const fanfare = [
    { at: 0, degree: 0, length: 1 },
    { at: 1.5, degree: 2, length: 1 },
    { at: 2, degree: 4, length: 1 },
    { at: 4, degree: 5, length: 5 },
  ];
  for (const { at, degree, length } of fanfare) {
    brass(desk, t + at * beat, note(degree) + OCTAVE, 0.055, length * beat, 0.25);
  }
  timpani(desk, t + 4 * beat, root, 0.28);
  [5, 7, 9].forEach((degree, i) => glass(desk, t + (4 + i) * beat, note(degree) + OCTAVE, 0.05, 0.25 * i));
};

/** Somebody else wears it. */
export const rival: Answer = (desk, { t, beat, note, root }) => {
  brass(desk, t, note(2), 0.06, 2.4 * beat, 0.5);
  brass(desk, t + 3 * beat, note(0), 0.06, 6 * beat, 0.5);
  timpani(desk, t + 3 * beat, root, 0.24);
};

/** You have lost it. */
export const uncrown: Answer = (desk, { t, beat, note }) => {
  [7, 5, 4, 2].forEach((degree, i) => glass(desk, t + i * beat, note(degree) + OCTAVE, 0.05, 0.4 - i * 0.25));
  brass(desk, t + 4 * beat, note(0), 0.06, 5 * beat, 0);
};

/** A horn far off: a rival is gathering. */
export const muster: Answer = (desk, { t, beat, root }) => {
  brass(desk, t, root, 0.055, 3.4 * beat, 0.75);
  brass(desk, t + 4 * beat, root + 7, 0.055, 7 * beat, 0.75);
};

/** And is on the way. */
export const march: Answer = (desk, { t, beat, root }) => {
  for (let i = 0; i < 4; i++) {
    tom(desk, t + i * 2 * beat, 0, 0.2 + i * 0.03);
    snare(desk, t + (i * 2 + 1) * beat, 0.03);
  }
  brass(desk, t + 8 * beat, root, 0.07, 4 * beat, 0.75);
};

/** A character speaks: a few syllables, up and down. */
export const say: Answer<Accents['say']> = (desk, { t }, who) => {
  const { random } = desk;
  const voice = (VOICES[who] || USUAL_VOICE) * (1 + random() * 0.15);
  let at = t + 0.02;
  for (let i = 0; goesOn(random, i, 4, 3); i++) {
    const frequency = voice * pick(random, [1, 1.12, 0.89, 1.33]);
    const to = exit(desk, 0.25, 0.25, 0);
    playTone(desk, at, { wave: 'triangle', frequency, attack: 0.012, peak: 0.09, decay: 0.09, to });
    at += 0.09 + random() * 0.05;
  }
};

/** The coach is content. */
export const learn: Answer = (desk, { t, beat, note }) => {
  [2, 4, 5].forEach((degree, i) => mallet(desk, t + i * beat, note(degree) + OCTAVE, 0.13, -0.25 + i * 0.25));
};
