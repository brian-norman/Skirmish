// The sounds of the player's own hand.
import { each } from './chance.ts';
import type { Desk } from './desk.ts';
import type { Instruments } from './instruments.ts';
import { frequencyOf } from './pitch.ts';
import type { Tones } from './tones.ts';
import type { Taps } from './types.ts';

export function createTouches(
  { sounding, exit }: Desk,
  { playTone, playNoise, glide }: Tones,
  { mallet, wood }: Instruments,
): Taps {
  const MINOR_SCALE = [0, 3, 5, 7, 10];
  const MAJOR_SCALE = [0, 2, 4, 7, 9];
  const TOUCHES: Taps = {
    // immediate, dry and short
    gather: (t, k) =>
      playTone(
        'sine',
        frequencyOf(
          62 +
            sounding.key +
            (sounding.piece?.major ? MAJOR_SCALE : MINOR_SCALE)[k % 5] +
            12 * Math.min(2, Math.floor(k / 5)),
        ),
        t,
        0.002,
        0.07,
        0.07,
        exit(0, 0.05, 0),
      ),
    release: (t) =>
      glide(
        playTone('sine', 400, t, 0.002, 0.06, 0.1, exit(0, 0.05, 0)),
        frequencyOf(74 + sounding.key),
        frequencyOf(62 + sounding.key),
        t,
        0.08,
      ),
    send: (t, k) => {
      glide(playTone('triangle', 300, t, 0.004, 0.13, 0.13, exit(0, 0.1, 0)), 260, 620, t, 0.1);
      playNoise(t, 0.08, 0, 2200, 0.09);
      for (let i = 0; i < Math.min(5, k / 8); i++) {
        playNoise(t + 0.05 + i * 0.045, 0.1, ((i % 3) - 1) * 0.25, 380 + i * 30, 0.06);
      }
    }, // the more there are, the more feet
    place: (t, k) => {
      glide(
        playTone('sine', 170, t, 0.002, 0.34, 0.14, exit(0, 0.1, 0)),
        k === 'castle' ? 140 : 190,
        k === 'castle' ? 48 : 70,
        t,
        0.08,
      );
      playNoise(t, 0.16, 0, 1500, 0.05);
      if (k === 'castle') {
        playNoise(t + 0.09, 0.16, 0, 420, 0.22, 0.3);
        wood(t + 0.1, 130, 0.22, 0);
      } else if (k === 'barracks') {
        for (let i = 0; i < 2; i++) wood(t + 0.1 + i * 0.1, 520 + i * 60, 0.14, 0.25);
      }
    },
    bricks: (t, k) => {
      for (let i = 0; i < Math.min(8, k); i++) {
        playNoise(t + i * 0.055, 0.17, ((i % 3) - 1) * 0.25, 1500 + (i % 3) * 260, 0.04, 0.15, 3);
        playTone('sine', 170 + (i % 3) * 22, t + i * 0.055, 0.002, 0.14, 0.07, exit(0, 0.1, 0));
      }
    }, // one knock for each piece
    card: (t, k) => {
      playNoise(t, 0.1, 0, 1900, 0.07);
      each([0, 2, 4], (i, j) =>
        mallet(t + 0.05 + j * 0.06, sounding.note(i + (k || 0)) + 12, 0.11, j * 0.25 - 0.25),
      );
    },
    button: (t) => playNoise(t, 0.13, 0, 2600, 0.03),
    no: (t) => {
      playTone('triangle', 150, t, 0.003, 0.12, 0.09, exit(0, 0, 0));
      playTone('triangle', 141, t + 0.09, 0.003, 0.1, 0.1, exit(0, 0, 0));
    },
    faster: (t) => each([0, 1, 2], (i) => playNoise(t + i * 0.04, 0.09, i * 0.25, 1500 + i * 700, 0.03)),
    slower: (t) => each([0, 1], (i) => playNoise(t + i * 0.07, 0.09, -i * 0.25, 2200 - i * 900, 0.04)),
    halt: (t) => {
      glide(playTone('triangle', 300, t, 0.004, 0.09, 0.2, exit(0, 0.3, 0)), 330, 150, t, 0.18);
    },
    join: (t) => {
      mallet(t, sounding.note(2) + 12, 0.12, -0.25);
      mallet(t + 0.11, sounding.note(4) + 12, 0.13, 0.25);
    },
    leave: (t) => {
      mallet(t, sounding.note(4) + 12, 0.1, 0.25);
      mallet(t + 0.11, sounding.note(1) + 12, 0.1, -0.25);
    },
    clock: (t) => {
      wood(t, 1700, 0.1, 0);
      wood(t + 0.5, 1350, 0.07, 0);
    },
    dice: (t, k) => {
      playNoise(t, 0.05, 0.25, 3400 + (k % 5) * 420, 0.025);
      playNoise(t + 0.035, 0.035, 0.25, 4200 - (k % 3) * 500, 0.02);
    },
  };
  return TOUCHES;
}
