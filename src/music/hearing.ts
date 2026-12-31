// How a noise from a place on the map reaches the ear: how loud, from which side, and how far off. And how soon the same one is heard again.
import type { Hearing, Listening, NoiseName } from './types.ts';

/** Where the ears are: with the camera. */
export interface Ears {
  /** Null hears everything alike. */
  camera: Listening['cam'];
  /** The size of the screen in pixels. */
  width: number;
  height: number;
}
/** How a noise reaches the ear, as far as that follows from its place. */
export type Arrival = Required<Pick<Hearing, 'pan' | 'v' | 'far'>>;

/** Whatever would be softer than this is left out. */
export const SOFTEST = 0.14;
/** At the very edge of the screen a noise is not all the way to the left or right. */
const WIDTH_OF_SOUND = 0.75;
/** How loud the war is from as high up as one can be, and how much louder at the usual zoom, where it is 1. */
const FROM_HIGH_UP = 0.45;
const CLOSER = 0.55;
/** How fast it gets softer off the screen, for each half of the screen. */
const FADING = 2.2;

/** Seconds before the same noise is heard again. Missing means at once. */
const HUSH: Partial<Record<NoiseName, number>> = {
  clash: 0.07,
  fallen: 0.09,
  chip: 0.06,
  creak: 1.1,
  crumble: 0.12,
  recruit: 0.45,
  turn: 0.05,
  raised: 0.4,
  alarm: 5,
  boom: 0.08,
  falling: 0.1,
};

/** How a noise from this place arrives: softer the further off the screen, or the higher up you are. */
export function arrivalFrom({ camera, width, height }: Ears, x: number, y: number): Arrival {
  if (!camera) return { pan: 0, v: 1, far: 0 };
  const across = ((x - camera.x) * camera.z) / (width / 2);
  const down = ((y - camera.y) * camera.z) / (height / 2);
  const far = Math.max(0, Math.abs(across) - 1, Math.abs(down) - 1);
  const fromHere = FROM_HIGH_UP + CLOSER * Math.min(1, camera.z);
  return { pan: across * WIDTH_OF_SOUND, v: fromHere / (1 + far * FADING), far };
}

/** Whether a noise may be heard again, when it was last heard at `heardAt`, or never. Both in seconds. */
export const mayRepeat = (name: NoiseName, now: number, heardAt: number | undefined): boolean =>
  heardAt === undefined || now - heardAt >= (HUSH[name] || 0);
