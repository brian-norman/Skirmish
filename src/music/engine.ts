// All that makes sound on one audio context, put together.
import { createAir } from './air.ts';
import { createAccents } from './answers.ts';
import { createBand } from './band.ts';
import { createDesk } from './desk.ts';
import { createInstruments } from './instruments.ts';
import { createNoises } from './noises.ts';
import { createTones } from './tones.ts';
import { createTouches } from './touches.ts';
import type {
  AccentName,
  Accents,
  Engine,
  Hearing,
  NoiseMaker,
  NoiseName,
  Noises,
  Tap,
  TouchName,
  Touches,
} from './types.ts';

/** The score and every sound, on an audio context: the page's own, or one that the tests render into. */
export function createEngine(ctx: BaseAudioContext, seed = 1): Engine {
  const desk = createDesk(ctx, seed);
  const { sounding } = desk;
  const tones = createTones(desk);
  const instruments = createInstruments(desk, tones);
  const ACCENTS = createAccents(desk, tones, instruments);
  const playAir = createAir(desk, tones);
  const { waiting, playStep } = createBand(desk, tones, instruments, ACCENTS, playAir);
  const NOISES = createNoises(desk, tones, instruments);
  const TOUCHES = createTouches(desk, tones, instruments);
  return {
    step: playStep,
    names: { accent: Object.keys(ACCENTS), touch: Object.keys(TOUCHES), fx: Object.keys(NOISES) },
    get song() {
      return sounding.piece?.name;
    },
    touch: <Name extends TouchName>(name: Name, k: Touches[Name] | 0 = 0) =>
      (TOUCHES[name] as Tap | undefined)?.(ctx.currentTime + 0.002, k),
    accent: <Name extends AccentName>(a: Name, k?: Accents[Name]) => {
      if (waiting.length < 4 && !waiting.some((x) => x[0] === a)) waiting.push([a, k]);
    },
    fx: <Name extends NoiseName>(
      name: Name,
      { pan = 0, v = 1, far = 0, late = 0, k = 0 }: Hearing<Noises[Name] | 0> = {},
    ) =>
      (NOISES[name] as NoiseMaker | undefined)?.(
        ctx.currentTime + 0.004 + late,
        Math.max(-1, Math.min(1, pan)),
        v,
        far > 0.3 ? 0.6 : 0.2,
        k,
      ),
  };
}
