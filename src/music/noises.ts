// The noises that come from a place on the map.
import { each } from './chance.ts';
import type { Desk } from './desk.ts';
import type { Instruments } from './instruments.ts';
import { frequencyOf } from './pitch.ts';
import type { Tones } from './tones.ts';
import type { NoiseMakers } from './types.ts';

export function createNoises(
  { random, addPart, sounding, exit, freeAfter }: Desk,
  { playTone, playNoise, playSwell, glide }: Tones,
  { mallet, kick, bell, wood }: Instruments,
): NoiseMakers {
  // Noises from the map: time, pan, loudness, how much room, and a detail
  const NOISES: NoiseMakers = {
    clash(t, p, v, w) {
      v *= 1.7;
      const f = 1500 + random() * 1500;
      playTone('triangle', f, t, 0.001, 0.045 * v, 0.09 + random() * 0.12, exit(p, w, 0));
      playTone('sine', f * 1.71, t, 0.001, 0.035 * v, 0.14, exit(p, w, 0));
      playNoise(t, 0.09 * v, p, 3600 + random() * 1500, 0.03, w);
    },
    fallen(t, p, v, w) {
      v *= 1.3;
      glide(playTone('sine', 120, t, 0.004, 0.16 * v, 0.12, exit(p, w, 0)), 130, 62, t, 0.09);
      playNoise(t + 0.03, 0.07 * v, p, 520, 0.07, w);
    },
    chip(t, p, v, w) {
      v *= 1.8;
      playNoise(t, 0.17 * v, p, 1100 + random() * 900, 0.035, w, 3);
      playTone('sine', 380 + random() * 160, t, 0.001, 0.05 * v, 0.04, exit(p, w, 0));
    },
    crumble(t, p, v, w) {
      glide(playTone('sine', 100, t, 0.004, 0.24 * v, 0.3, exit(p, w, 0)), 115, 45, t, 0.25);
      playNoise(t, 0.2 * v, p, 420, 0.4, w);
      for (let i = 0; i < 6; i++) {
        playNoise(
          t + 0.03 + i * 0.05 + random() * 0.03,
          0.17 * v * (1 - i * 0.12),
          p,
          1700 - i * 190,
          0.05,
          w,
          2.5,
        );
      }
    },
    recruit(t, p, v, w, k) {
      const f = frequencyOf(sounding.note(2 + (k % 3)) + 12);
      glide(playTone('sine', f, t, 0.004, 0.075 * v, 0.09, exit(p, w, 0)), f * 0.8, f, t, 0.05);
    },
    falling(t, p, v, w, d) {
      const e = Math.max(0.3, d);
      const o = exit(p, 0.35, 0);
      const g = addPart('Gain', { gain: 0 }, o);
      const x = addPart('Oscillator', { type: 'sine' }, g);
      x.frequency.setValueAtTime(2100, t);
      x.frequency.exponentialRampToValueAtTime(480, t + e);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.07 * v, t + e * 0.9);
      g.gain.linearRampToValueAtTime(0, t + e);
      x.start(t);
      x.stop(t + e + 0.02);
      freeAfter(x, g);
      playSwell(t, 0.05 * v, e * 0.95, 0.05, p, 2600, 700, 0.3, 2);
    },
    boom(t, p, v, w) {
      glide(playTone('sine', 120, t, 0.002, 0.62 * v, 0.75, exit(p, 0.4, 0)), 135, 32, t, 0.35);
      kick(t, 0.4 * v);
      playNoise(t, 0.5 * v, p, 260, 0.9, 0.5, 0.7);
      playNoise(t, 0.28 * v, p, 1300, 0.28, 0.5, 0.6);
      for (let i = 0; i < 9; i++) {
        playNoise(
          t + 0.22 + random() * 0.75,
          0.07 * v * random(),
          Math.max(-1, Math.min(1, p + random() * 0.8 - 0.4)),
          700 + random() * 1800,
          0.05,
          0.4,
          3,
        );
      }
    }, // and bits come down
    chute(t, p, v, w) {
      v *= 2.2;
      for (let i = 0; i < 9; i++) {
        playNoise(t + i * 0.085, 0.05 * v * (1 - i * 0.07), p, 900 + (i % 2) * 350, 0.06, 0.4);
      }
      playSwell(t, 0.05 * v, 0.25, 0.7, p, 1500, 500, 0.4);
    },
    land(t, p, v, w) {
      wood(t, 150, 0.3 * v, p, 0.3);
      playNoise(t, 0.2 * v, p, 330, 0.12, 0.3);
      wood(t + 0.11, 210, 0.13 * v, p, 0.3);
      wood(t + 0.17, 180, 0.07 * v, p, 0.3);
    },
    crack(t, p, v, w) {
      for (let i = 0; i < 4; i++) playNoise(t + i * 0.022, 0.14 * v, p, 900 + i * 500, 0.03, w, 4);
      wood(t + 0.09, 240, 0.2 * v, p, 0.3);
    },
    creak(t, p, v, w) {
      each([0, 0.16], (d, i) => {
        glide(
          playTone('triangle', 210, t + d, 0.02, 0.05 * v, 0.13, exit(p, 0.2, 0)),
          190 + i * 50,
          250 + i * 40,
          t + d,
          0.12,
        );
        wood(t + d + 0.1, 170 + i * 30, 0.07 * v, p, 0.2);
      });
    }, // a wagon wheel
    turn(t, p, v, w) {
      const o = playTone('triangle', 500, t, 0.02, 0.065 * v, 0.28, exit(p, 0.4, 0.2));
      glide(o, 380, 820 + random() * 120, t, 0.22);
    },
    raised(t, p, v, w, k) {
      const f = k === 'castle' ? 170 : 260;
      for (let i = 0; i < 3; i++) wood(t + i * 0.11, f * (1 + i * 0.12), 0.15 * v, p, 0.3);
    }, // a rival builds
    alarm(t, p, v) {
      each([0, 0.2, 0.4], (d, i) => bell(t + d, sounding.root + 24 + (i % 2 ? 0 : 7), 0.045 * v, p, 0.9));
    }, // somebody is at one of your buildings
    gaining(t, p, v, w, k) {
      mallet(t, sounding.note(2 + k) + 12, 0.06 + 0.012 * k, p);
    }, // and you at one of theirs: a step up for every bit of the dial
    prying(t, p, v, w, k) {
      wood(t, 260 + k * 45, 0.13, p, 0.25);
      wood(t + 0.07, 300 + k * 45, 0.08, p, 0.25);
    },
  };
  return NOISES;
}
