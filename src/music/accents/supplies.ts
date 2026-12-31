// The accents for crates and wagons: announced, opened, and lost to somebody else.
import type { Desk } from '../desk.ts';
import { exit } from '../desk.ts';
import { kick, roll, timpani } from '../instruments/drums.ts';
import { brass, chug } from '../instruments/held.ts';
import { anvil, glass, mallet, pluck } from '../instruments/struck.ts';
import { frequencyOf, OCTAVE } from '../pitch.ts';
import { playTone } from '../tones.ts';
import type { Accents, Answer, Moment } from '../types.ts';

/** A crate is announced: glass that floats down. */
export const drop: Answer = (desk, { t, beat, note }) => {
  roll(desk, t, 3, 0.05);
  [4, 3, 2, 1].forEach((degree, i) =>
    glass(desk, t + i * 2 * beat, note(degree) + 2 * OCTAVE, 0.05, -0.4 + i * 0.25),
  );
};

/** An airstrike to call: a signal, tapped out. */
function openStrike(desk: Desk, { t, beat, note }: Moment): void {
  for (let i = 0; i < 4; i++) {
    playTone(desk, t + i * beat, {
      wave: 'triangle',
      frequency: frequencyOf(note(i % 2 ? 4 : 3) + OCTAVE),
      attack: 0.004,
      peak: 0.07,
      decay: 0.12,
      to: exit(desk, 0.25, 0.3, 0.5),
    });
  }
  brass(desk, t + 4 * beat, note(0), 0.07, 5 * beat);
}

/** Faster troops: strings that run up. */
function openRush(desk: Desk, { t, beat, note }: Moment): void {
  for (let i = 0; i < 8; i++) {
    chug(desk, t + (i * beat) / 2, note(Math.floor(i / 2)) + OCTAVE, 0.08 + i * 0.006);
  }
  brass(desk, t + 4 * beat, note(4), 0.07, 4 * beat);
  roll(desk, t, 4, 0.07);
}

/** Siege power: a fanfare, drums and hammers. */
function openSiege(desk: Desk, { t, step, beat, note, root }: Moment): void {
  desk.sounding.brightUntil = step + 24;
  [0, 2, 4, 5].forEach((degree, i) =>
    brass(desk, t + i * beat, note(degree) + OCTAVE, 0.075, (i === 3 ? 8 : 0.8) * beat, -0.25 + i * 0.15),
  );
  for (const at of [0, 1, 2, 4, 6]) {
    kick(desk, t + at * beat, 0.4);
    timpani(desk, t + at * beat, root, 0.32);
  }
  for (let i = 0; i < 4; i++) anvil(desk, t + (4 + i) * beat, 0.035, 0, { frequency: 900 });
}

/** Troops that change sides: something slips. */
function openTurncoat(desk: Desk, { t, beat, key, note }: Moment): void {
  [5, 4, 3, 2, 1, 0].forEach((semitones, i) => {
    const isAnswer = i % 2 === 1; // from the other side, half an octave away
    pluck(desk, t + i * beat, 62 + key + semitones + (isAnswer ? 6 : 0), 0.09, isAnswer ? 0.5 : -0.5);
  });
  for (const degree of [0, 2, 4]) glass(desk, t + 6 * beat, note(degree) + OCTAVE, 0.05, 0);
}

/** Anything else that is good to have. */
function openGoods(desk: Desk, { t, beat, note }: Moment): void {
  [0, 2, 4].forEach((degree, i) =>
    brass(desk, t + i * beat, note(degree) + OCTAVE, 0.06, (i === 2 ? 4 : 0.8) * beat),
  );
  roll(desk, t + 3 * beat, 4, 0.06);
}

/** You opened a crate. */
export const open: Answer<Accents['open']> = (desk, moment, kind) => {
  timpani(desk, moment.t, moment.root, 0.26);
  if (kind === 'strike') openStrike(desk, moment);
  else if (kind === 'rush') openRush(desk, moment);
  else if (kind === 'siege') openSiege(desk, moment);
  else if (kind === 'turncoat') openTurncoat(desk, moment);
  else openGoods(desk, moment);
};

/** A rival got to a crate first. If it cost you troops there is a wrong note in it. */
export const robbed: Answer<Accents['robbed']> = (desk, { t, beat, note, root }, how) => {
  pluck(desk, t, note(3), 0.07, 0.25);
  pluck(desk, t + 2 * beat, note(2), 0.07, 0.25);
  if (how === 'turncoat') brass(desk, t + 2 * beat, root + 1, 0.06, 4 * beat);
};

/** A siege crate is announced: both sides are called to the middle. */
export const call: Answer = (desk, { t, beat, note, root }) => {
  const signal = [
    { at: 0, degree: 0, length: 0.9 },
    { at: 1, degree: 0, length: 0.9 },
    { at: 2, degree: 2, length: 0.9 },
    { at: 4, degree: 4, length: 7 },
  ];
  for (const { at, degree, length } of signal) {
    brass(desk, t + at * beat, note(degree), 0.075, length * beat, 0);
  }
  roll(desk, t, 4, 0.06);
  timpani(desk, t + 4 * beat, root, 0.32);
};

/** A rival got the big one. */
export const besieged: Answer = (desk, { t, step, beat, note, root }) => {
  desk.sounding.brightUntil = step + 20;
  [2, 1, 0].forEach((degree, i) => {
    brass(desk, t + i * 2 * beat, note(degree) - OCTAVE, 0.09, (i === 2 ? 8 : 1.8) * beat, 0.4);
    timpani(desk, t + i * 2 * beat, root - OCTAVE, 0.34);
  });
  roll(desk, t + 4 * beat, 6, 0.06);
};

/** Siege power has run out: steps down that get softer. */
export const spent: Answer = (desk, { t, beat, note }) => {
  [4, 3, 1, 0].forEach((degree, i) =>
    mallet(desk, t + i * beat, note(degree) + OCTAVE, 0.14 - i * 0.02, 0.3 - i * 0.2),
  );
};
