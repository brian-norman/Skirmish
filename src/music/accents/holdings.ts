// The accents for buildings: taken, lost, built and mended.
import { pick } from '../chance.ts';
import { kick, timpani } from '../instruments/drums.ts';
import { brass } from '../instruments/held.ts';
import { anvil, glass, mallet } from '../instruments/struck.ts';
import { OCTAVE } from '../pitch.ts';
import { playNoise } from '../tones.ts';
import type { Accents, Answer } from '../types.ts';

/** However many walls stand again, no more knocks than this. */
const MOST_KNOCKS = 9;

/** You took a building: brass that steps up, and glass over it. A castle rings with hammers too. */
export const rise: Answer<Accents['rise']> = (desk, { t, beat, note, root }, kind) => {
  const call = pick(desk.random, [
    [0, 1, 2],
    [2, 1, 2],
    [1, 2, 3],
  ]);
  call.forEach((degree, i) =>
    brass(desk, t + i * beat, note(degree) + OCTAVE, 0.07, (i === 2 ? 5 : 0.8) * beat),
  );
  timpani(desk, t + 2 * beat, root, 0.3);
  const run = pick(desk.random, [
    [2, 4, 6, 8],
    [8, 6, 7, 4],
    [4, 5, 6, 9],
  ]);
  run.forEach((degree, i) => glass(desk, t + i * beat, note(degree) + OCTAVE, 0.06, -0.3 + i * 0.2));
  if (kind !== 'castle') return;
  for (let i = 0; i < 3; i++) anvil(desk, t + (3 + i) * beat, 0.03, 0.25, { frequency: 900 });
};

/** You lost one: three heavy steps down. */
export const fall: Answer = (desk, { t, step, beat, note, root }) => {
  desk.sounding.brightUntil = step + 28;
  [2, 1, 0].forEach((degree, i) => {
    brass(desk, t + i * beat * 3, note(degree), 0.085, beat * (i === 2 ? 8 : 2.6), 0);
    timpani(desk, t + i * beat * 3, root, 0.28);
  });
};

/** Any base changed hands: three drums and a cymbal. */
export const base: Answer = (desk, { t, beat, root }) => {
  for (let i = 0; i < 3; i++) {
    timpani(desk, t + i * beat, i === 2 ? root - OCTAVE : root, 0.2 + i * 0.11);
  }
  kick(desk, t + 2 * beat, 0.42);
  playNoise(desk, t + 2 * beat, { volume: 0.1, pan: 0.1, frequency: 5200, decay: 0.9 });
};

/** You built something. A castle is worth a drum and a horn. */
export const build: Answer<Accents['build']> = (desk, { t, beat, note, root }, kind) => {
  mallet(desk, t, note(0) + OCTAVE, 0.18, 0);
  mallet(desk, t + beat, note(3) + OCTAVE, 0.14, 0);
  if (kind === 'castle') {
    brass(desk, t, root, 0.06, 5 * beat);
    timpani(desk, t, root, 0.25);
  } else {
    mallet(desk, t + 2 * beat, note(4) + OCTAVE, 0.1, 0.25);
  }
};

/** Trowel and brick. The more walls stand again, the longer they are at it. */
export const mend: Answer<Accents['mend']> = (desk, { t, beat }, walls) => {
  for (let i = 0; i < Math.min(MOST_KNOCKS, 3 + walls); i++) {
    const inBrickwork = i % 3; // three bricks take turns, none quite on the beat
    anvil(desk, t + i * beat + inBrickwork * 0.02, 0.035 - i * 0.002, i % 2 ? 0.5 : 0.25, {
      frequency: 1000 + inBrickwork * 170,
      decay: 0.22,
    });
  }
};
