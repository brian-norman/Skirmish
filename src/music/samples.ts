// Sound as rows of samples, from -1 to 1: the noise that much is made of, the echo of the room, and the curve that keeps the peaks in bounds.
import type { Random } from './chance.ts';

/** The peak curve: how many points it has, up to which level it leaves everything as it is, and how much more it lets through at most. */
const CURVE_POINTS = 1025;
const UNCHANGED_UP_TO = 0.6;
const HEADROOM = 0.36;

/** Noise that is only noise: any sample is as likely as any other. */
export function fillWithWhiteNoise(samples: Float32Array, random: Random): void {
  for (let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1;
}

/**
 * Noise without its sharp edge, for sounds that never stop. It loops without a seam: what would come after its end is laid over its beginning, for
 * `overlap` samples.
 */
export function fillWithSoftNoise(samples: Float32Array, random: Random, overlap: number): void {
  const { length } = samples;
  let smoothed = 0;
  for (let i = 0; i < length + overlap; i++) {
    smoothed += (random() * 2 - 1 - smoothed) * 0.25;
    if (i < length) {
      samples[i] = smoothed * 1.6;
    } else {
      const share = (i - length) / overlap;
      samples[i - length] = samples[i - length] * Math.sqrt(share) + smoothed * 1.6 * Math.sqrt(1 - share);
    }
  }
}

/** What a room answers to a clap: soft noise that dies away. */
export function fillWithRoom(samples: Float32Array, random: Random): void {
  const { length } = samples;
  let smoothed = 0;
  for (let i = 0; i < length; i++) {
    smoothed += (random() * 2 - 1 - smoothed) * 0.35;
    samples[i] = smoothed * (1 - i / length) ** 3;
  }
}

/** The curve that rounds off peaks. It is for levels from -2 to 2, from its first point to its last. */
export const peakCurve = (): Float32Array<ArrayBuffer> =>
  Float32Array.from({ length: CURVE_POINTS }, (_, i) => {
    const level = (i / 512 - 1) * 2;
    const size = Math.abs(level);
    const rounded =
      size < UNCHANGED_UP_TO
        ? size
        : UNCHANGED_UP_TO + HEADROOM * Math.tanh((size - UNCHANGED_UP_TO) / HEADROOM);
    return Math.sign(level) * rounded;
  });
