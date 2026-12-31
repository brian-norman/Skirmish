// All that makes sound on one audio context, put together.
import { ACCENTS } from './accents.ts';
import { createAir } from './air.ts';
import { addAccent, createBand, playStep } from './band.ts';
import { createDesk } from './desk.ts';
import { NOISES } from './noises.ts';
import { TOUCHES } from './touches.ts';
import type { Engine, Hearing, NoiseMaker, NoiseName, Noises, Tap, TouchName, Touches } from './types.ts';

/** Sounds that are to be heard at once begin so many seconds from now, as nothing can begin in the past. */
const TOUCH_DELAY = 0.002;
const NOISE_DELAY = 0.004;
/** From so far off the screen on a noise has more of the room in it, in halves of the screen. */
const FAR_OFF = 0.3;

/** The score and every sound, on an audio context: the page's own, or one that the tests render into. */
export function createEngine(context: BaseAudioContext, seed = 1): Engine {
  const desk = createDesk(context, seed);
  const band = createBand(desk, createAir(desk));
  // The types see to it that a detail belongs to its name, so any recipe can be handed what comes with its name
  return {
    step: (step, t, mood) => playStep(band, step, t, mood),
    names: { accent: Object.keys(ACCENTS), touch: Object.keys(TOUCHES), fx: Object.keys(NOISES) },
    get song() {
      return band.programme.piece?.name;
    },
    touch<Name extends TouchName>(name: Name, detail: Touches[Name] | 0 = 0) {
      const tap = TOUCHES[name] as Tap<unknown> | undefined;
      tap?.(desk, context.currentTime + TOUCH_DELAY, detail);
    },
    accent: (name, detail) => addAccent(band, name, detail),
    fx<Name extends NoiseName>(name: Name, how: Hearing<Noises[Name] | 0> = {}) {
      const { pan = 0, v: loudness = 1, far = 0, late = 0, k: detail = 0 } = how;
      const makeNoise = NOISES[name] as NoiseMaker<unknown> | undefined;
      const spot = { pan: Math.max(-1, Math.min(1, pan)), loudness, room: far > FAR_OFF ? 0.6 : 0.2 };
      makeNoise?.(desk, context.currentTime + NOISE_DELAY + late, spot, detail);
    },
  };
}
