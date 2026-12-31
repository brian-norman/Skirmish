// The accents: what the orchestra answers when something happens in the war.
import { each } from './chance.ts';
import type { Desk } from './desk.ts';
import type { Instruments } from './instruments.ts';
import { frequencyOf } from './pitch.ts';
import type { Tones } from './tones.ts';
import type { Answers } from './types.ts';

export function createAccents(
  { random, sounding, exit }: Desk,
  { playTone, playNoise }: Tones,
  {
    mallet,
    glass,
    padLevel,
    kick,
    timpani,
    snare,
    roll,
    brass,
    chug,
    flute,
    strings,
    pluck,
    choir,
    bell,
    tom,
    anvil,
  }: Instruments,
): Answers {
  const pick = <Item>(list: readonly Item[]) => list[Math.floor(random() * list.length)];
  const ACCENTS: Answers = {
    // on the next sixteenth: time, step, notes of the chord, its root, and a detail
    begin(t, n, note, root) {
      roll(t, 4, 0.05);
      each([0, 2, 3], (i, j) =>
        brass(
          t + (4 + j * 2) * sounding.beat,
          note(i),
          0.07,
          (j === 2 ? 8 : 1.6) * sounding.beat,
          -0.25 + j * 0.25,
        ),
      );
      timpani(t + 4 * sounding.beat, root, 0.26);
      timpani(t + 8 * sounding.beat, root, 0.32);
    },
    rise(t, n, note, root, k) {
      const f = pick([
        [0, 1, 2],
        [2, 1, 2],
        [1, 2, 3],
      ]);
      each(f, (i, j) =>
        brass(t + j * sounding.beat, note(i) + 12, 0.07, (j === 2 ? 5 : 0.8) * sounding.beat),
      );
      timpani(t + 2 * sounding.beat, root, 0.3);
      each(
        pick([
          [2, 4, 6, 8],
          [8, 6, 7, 4],
          [4, 5, 6, 9],
        ]),
        (i, j) => glass(t + j * sounding.beat, note(i) + 12, 0.06, -0.3 + j * 0.2),
      );
      if (k === 'castle') for (let i = 0; i < 3; i++) anvil(t + (3 + i) * sounding.beat, 0.03, 0.25, 900);
    },
    fall(t, n, note, root) {
      sounding.brightUntil = n + 28;
      each([2, 1, 0], (i, j) => {
        brass(t + j * sounding.beat * 3, note(i), 0.085, sounding.beat * (j === 2 ? 8 : 2.6), 0);
        timpani(t + j * sounding.beat * 3, root, 0.28);
      });
    },
    dawn(t, n, note) {
      sounding.brightUntil = n + 12;
      roll(t, 4, 0.05);
      each(
        pick([
          [0, 2, 4, 6, 7],
          [0, 4, 2, 6, 9],
          [2, 4, 5, 7, 9],
        ]),
        (i, j) => glass(t + j * sounding.beat, note(i) + 12, 0.08, -0.4 + j * 0.2),
      );
      flute(t + 5 * sounding.beat, note(4) + 12, 0.045, 3 * sounding.beat);
      flute(t + 8 * sounding.beat, note(5) + 12, 0.045, 6 * sounding.beat);
    },
    dusk(t, n, note, root) {
      bell(t, root + 12, 0.05, 0.5, 3.5);
      bell(t + 8 * sounding.beat, root + 12, 0.035, 0.5, 3.5);
    }, // a bell from a village somewhere
    build(t, n, note, root, k) {
      mallet(t, note(0) + 12, 0.18, 0);
      mallet(t + sounding.beat, note(3) + 12, 0.14, 0);
      if (k === 'castle') {
        brass(t, root, 0.06, 5 * sounding.beat);
        timpani(t, root, 0.25);
      } else mallet(t + 2 * sounding.beat, note(4) + 12, 0.1, 0.25);
    },
    send(t, n, note, root, k) {
      mallet(t, note(4) + 24, 0.08, 0.1);
      if (k > 14) {
        brass(t, note(1), 0.045, 1.5 * sounding.beat);
        brass(t + 2 * sounding.beat, note(2), 0.05, 3 * sounding.beat);
      }
      if (k > 45) {
        timpani(t, root, 0.24);
        timpani(t + 2 * sounding.beat, root, 0.28);
      }
    }, // an army answers louder than a patrol
    drop(t, n, note) {
      roll(t, 3, 0.05);
      each([4, 3, 2, 1], (i, j) => glass(t + j * 2 * sounding.beat, note(i) + 24, 0.05, -0.4 + j * 0.25));
    }, // floating down
    open(t, n, note, root, k) {
      timpani(t, root, 0.26);
      if (k === 'strike') {
        each([0, 1, 2, 3], (j) =>
          playTone(
            'triangle',
            frequencyOf(note(j % 2 ? 4 : 3) + 12),
            t + j * sounding.beat,
            0.004,
            0.07,
            0.12,
            exit(0.25, 0.3, 0.5),
          ),
        );
        brass(t + 4 * sounding.beat, note(0), 0.07, 5 * sounding.beat);
      } // a signal, tapped out
      else if (k === 'rush') {
        for (let i = 0; i < 8; i++) {
          chug(t + (i * sounding.beat) / 2, note(Math.floor(i / 2)) + 12, 0.08 + i * 0.006);
        }
        brass(t + 4 * sounding.beat, note(4), 0.07, 4 * sounding.beat);
        roll(t, 4, 0.07);
      } else if (k === 'siege') {
        sounding.brightUntil = n + 24;
        each([0, 2, 4, 5], (i, j) =>
          brass(
            t + j * sounding.beat,
            note(i) + 12,
            0.075,
            (j === 3 ? 8 : 0.8) * sounding.beat,
            -0.25 + j * 0.15,
          ),
        );
        each([0, 1, 2, 4, 6], (j) => {
          kick(t + j * sounding.beat, 0.4);
          timpani(t + j * sounding.beat, root, 0.32);
        });
        each([0, 1, 2, 3], (i) => anvil(t + (4 + i) * sounding.beat, 0.035, 0, 900));
      } // hammers
      else if (k === 'turncoat') {
        each([5, 4, 3, 2, 1, 0], (i, j) =>
          pluck(t + j * sounding.beat, 62 + sounding.key + i + (j % 2 ? 6 : 0), 0.09, j % 2 ? 0.5 : -0.5),
        );
        each([0, 2, 4], (i) => glass(t + 6 * sounding.beat, note(i) + 12, 0.05, 0));
      } // something slips
      else {
        each([0, 2, 4], (i, j) =>
          brass(t + j * sounding.beat, note(i) + 12, 0.06, (j === 2 ? 4 : 0.8) * sounding.beat),
        );
        roll(t + 3 * sounding.beat, 4, 0.06);
      }
    },
    robbed(t, n, note, root, k) {
      each([3, 2], (i, j) => pluck(t + j * 2 * sounding.beat, note(i), 0.07, 0.25));
      if (k === 'turncoat') brass(t + 2 * sounding.beat, root + 1, 0.06, 4 * sounding.beat);
    }, // a rival got to a crate first
    final(t, n, note, root) {
      sounding.brightUntil = n + 24;
      bell(t, root + 12, 0.07, 0, 4);
      each([0, 2, 4, 6], (at, j) =>
        timpani(t + at * sounding.beat, root - (j % 2 ? 0 : 12), 0.26 + j * 0.04),
      );
      each([0, 1, 2], (i, j) =>
        brass(t + 8 * sounding.beat, note(i), 0.07, 8 * sounding.beat, j * 0.25 - 0.25),
      );
    }, // two are left
    call(t, n, note, root) {
      each([0, 0, 2, 4], (i, j) =>
        brass(t + [0, 1, 2, 4][j] * sounding.beat, note(i), 0.075, (j === 3 ? 7 : 0.9) * sounding.beat, 0),
      );
      roll(t, 4, 0.06);
      timpani(t + 4 * sounding.beat, root, 0.32);
    }, // both sides are called to the middle
    besieged(t, n, note, root) {
      sounding.brightUntil = n + 20;
      each([2, 1, 0], (i, j) => {
        brass(t + j * 2 * sounding.beat, note(i) - 12, 0.09, (j === 2 ? 8 : 1.8) * sounding.beat, 0.4);
        timpani(t + j * 2 * sounding.beat, root - 12, 0.34);
      });
      roll(t + 4 * sounding.beat, 6, 0.06);
    }, // a rival got the big one
    spent(t, n, note) {
      each([4, 3, 1, 0], (i, j) =>
        mallet(t + j * sounding.beat, note(i) + 12, 0.14 - j * 0.02, 0.3 - j * 0.2),
      );
    },
    boom(t, n, note, root) {
      timpani(t, root - 12, 0.4);
      timpani(t + 3 * sounding.beat, root - 12, 0.22);
    }, // the blast itself is an fx
    prize(t, n, note) {
      for (let i = 0; i < 7; i++) {
        glass(
          t + (i * sounding.beat) / 2,
          note(4 + (i % 5)) + 12 + (i > 4 ? 12 : 0),
          0.035,
          pick([-0.5, 0, 0.5]),
        );
      }
    },
    base(t, n, note, root) {
      each([0, 1, 2], (j) => {
        timpani(t + j * sounding.beat, j === 2 ? root - 12 : root, 0.2 + j * 0.11);
      });
      kick(t + 2 * sounding.beat, 0.42);
      playNoise(t + 2 * sounding.beat, 0.1, 0.1, 5200, 0.9);
    }, // three drums and a cymbal
    out(t, n, note, root) {
      sounding.brightUntil = n + 20;
      roll(t, 2, 0.08);
      each([0, 2, 5], (at, j) => {
        kick(t + at * sounding.beat, 0.45);
        timpani(t + at * sounding.beat, root - (j === 2 ? 12 : 0), 0.4);
      });
      each([0, 1, 2], (i, j) =>
        brass(t + 2 * sounding.beat, note(i), 0.08, 8 * sounding.beat, j * 0.25 - 0.25),
      );
      choir(t + 2 * sounding.beat, [note(2), note(3), note(4)], 0.05, 10 * sounding.beat);
      playNoise(t + 2 * sounding.beat, 0.11, 0, 4800, 1.3);
    },
    crown(t, n, note, root) {
      each([0, 2, 4, 5], (i, j) =>
        brass(
          t + [0, 1.5, 2, 4][j] * sounding.beat,
          note(i) + 12,
          0.055,
          (j === 3 ? 5 : 1) * sounding.beat,
          0.25,
        ),
      );
      timpani(t + 4 * sounding.beat, root, 0.28);
      each([5, 7, 9], (i, j) => glass(t + (4 + j) * sounding.beat, note(i) + 12, 0.05, 0.25 * j));
    },
    rival(t, n, note, root) {
      each([2, 0], (i, j) =>
        brass(t + j * 3 * sounding.beat, note(i), 0.06, (j ? 6 : 2.4) * sounding.beat, 0.5),
      );
      timpani(t + 3 * sounding.beat, root, 0.24);
    }, // somebody else wears it
    uncrown(t, n, note, root) {
      each([7, 5, 4, 2], (i, j) => glass(t + j * sounding.beat, note(i) + 12, 0.05, 0.4 - j * 0.25));
      brass(t + 4 * sounding.beat, note(0), 0.06, 5 * sounding.beat, 0);
    },
    stand(t, n, note, root) {
      sounding.brightUntil = n + 24;
      each([0, 1, 2, 3], (j) => timpani(t + j * 2 * sounding.beat, root, 0.2 + j * 0.06));
      roll(t, 8, 0.07);
      each([0, 2], (i, j) => brass(t + 8 * sounding.beat, note(i), 0.085, 6 * sounding.beat, j * 0.5 - 0.25));
      kick(t + 8 * sounding.beat, 0.4);
    },
    held(t, n, note, root) {
      each([0, 2, 4], (i, j) => {
        brass(t + j * 2 * sounding.beat, note(i), 0.065, (j === 2 ? 7 : 1.8) * sounding.beat, 0);
        glass(t + (j * 2 + 1) * sounding.beat, note(i) + 24, 0.05, 0.25);
      });
      timpani(t + 4 * sounding.beat, root, 0.3);
    }, // the last stand is over, and they are still there
    muster(t, n, note, root) {
      each([0, 1], (i, j) =>
        brass(t + j * 4 * sounding.beat, root + i * 7, 0.055, (j ? 7 : 3.4) * sounding.beat, 0.75),
      );
    }, // a horn far off: a rival is gathering
    march(t, n, note, root) {
      for (let i = 0; i < 4; i++) {
        tom(t + i * 2 * sounding.beat, 0, 0.2 + i * 0.03);
        snare(t + (i * 2 + 1) * sounding.beat, 0.03);
      }
      brass(t + 8 * sounding.beat, root, 0.07, 4 * sounding.beat, 0.75);
    }, // and is on the way
    mend(t, n, note, root, k) {
      for (let i = 0; i < Math.min(9, 3 + k); i++) {
        anvil(
          t + i * sounding.beat + (i % 3) * 0.02,
          0.035 - i * 0.002,
          i % 2 ? 0.5 : 0.25,
          1000 + (i % 3) * 170,
          0.22,
        );
      }
    }, // trowel and brick
    say(t0, n, note, root, k) {
      const f =
        (({ magpie: 390, duchess: 310, bees: 210, major: 120 } as Record<string, number | undefined>)[k] ||
          150) *
        (1 + random() * 0.15);
      let t = sounding.t + 0.02;
      for (let i = 0; i < 4 + random() * 3; i++) {
        playTone('triangle', f * pick([1, 1.12, 0.89, 1.33]), t, 0.012, 0.09, 0.09, exit(0.25, 0.25, 0));
        t += 0.09 + random() * 0.05;
      }
    }, // the Major booms, the Mason is gruff, the Magpie chirps
    learn(t, n, note) {
      each([2, 4, 5], (i, j) => mallet(t + j * sounding.beat, note(i) + 12, 0.13, -0.25 + j * 0.25));
    },
    win(t, n) {
      // a fanfare, and at last a major chord
      const d = 50 + sounding.key;
      sounding.brightUntil = sounding.soloUntil = n + 24;
      padLevel.gain.setTargetAtTime(0, t, 0.03);
      padLevel.gain.setTargetAtTime(1, t + 22 * sounding.beat, 0.6);
      roll(t + 4 * sounding.beat, 8, 0.06);
      each(
        [
          [0, 0, -5, 1.6],
          [2, 4, 0, 0.8],
          [3, 7, 4, 0.8],
          [4, 12, 7, 14],
        ],
        ([at, hi, lo, long]) => {
          brass(t + at * sounding.beat, d + hi, 0.09, long * sounding.beat, -0.25);
          brass(t + at * sounding.beat, d + lo, 0.06, long * sounding.beat, 0.25);
          timpani(t + at * sounding.beat, d, 0.3);
        },
      );
      choir(t + 4 * sounding.beat, [d + 12, d + 16, d + 19], 0.06, 16 * sounding.beat);
      each([0, 4, 7, 12, 16], (i, j) => glass(t + (5 + j) * sounding.beat, d + 12 + i, 0.09, -0.4 + j * 0.2));
    },
    lose(t, n) {
      // the theme once more, slowly, on one instrument
      const d = 62 + sounding.key;
      sounding.brightUntil = sounding.soloUntil = n + 34;
      padLevel.gain.setTargetAtTime(0, t, 0.05);
      padLevel.gain.setTargetAtTime(1, t + 34 * sounding.beat, 0.8);
      bell(t, d - 12, 0.07, 0, 4);
      timpani(t, d - 12, 0.3);
      each(
        [
          [0, 7, 6],
          [6, 3, 4],
          [10, 2, 6],
          [16, 0, 14],
        ],
        ([at, i, long]) => {
          strings(t + at * sounding.beat, d + i, 0.07, long * sounding.beat);
          flute(t + at * sounding.beat, d + i + 12, 0.03, long * sounding.beat);
        },
      );
      choir(t + 16 * sounding.beat, [d - 12, d - 5, d + 3], 0.05, 14 * sounding.beat);
      timpani(t + 16 * sounding.beat, d - 12, 0.24);
      bell(t + 24 * sounding.beat, d - 12, 0.05, 0, 4);
    },
  };
  return ACCENTS;
}
