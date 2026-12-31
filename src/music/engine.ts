// All that makes sound on one audio context, put together.
import { makeAir } from './air.ts';
import { makeAnswers } from './answers.ts';
import { makeBand } from './band.ts';
import { makeDesk } from './desk.ts';
import { makeInstruments } from './instruments.ts';
import { makeNoises } from './noises.ts';
import { makeTones } from './tones.ts';
import { makeTouches } from './touches.ts';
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
export function engine(ctx: BaseAudioContext, seed = 1): Engine {
  const desk = makeDesk(ctx, seed);
  const { now } = desk;
  const tones = makeTones(desk);
  const instruments = makeInstruments(desk, tones);
  const ANSWER = makeAnswers(desk, tones, instruments);
  const breathe = makeAir(desk, tones);
  const { accents, step } = makeBand(desk, tones, instruments, ANSWER, breathe);
  const FX = makeNoises(desk, tones, instruments);
  const TOUCH = makeTouches(desk, tones, instruments);
  return {
    step,
    names: { accent: Object.keys(ANSWER), touch: Object.keys(TOUCH), fx: Object.keys(FX) },
    get song() {
      return now.piece?.name;
    },
    touch: <Name extends TouchName>(name: Name, k: Touches[Name] | 0 = 0) =>
      (TOUCH[name] as Tap | undefined)?.(ctx.currentTime + 0.002, k),
    accent: <Name extends AccentName>(a: Name, k?: Accents[Name]) => {
      if (accents.length < 4 && !accents.some((x) => x[0] === a)) accents.push([a, k]);
    },
    fx: <Name extends NoiseName>(
      name: Name,
      { pan = 0, v = 1, far = 0, late = 0, k = 0 }: Hearing<Noises[Name] | 0> = {},
    ) =>
      (FX[name] as NoiseMaker | undefined)?.(
        ctx.currentTime + 0.004 + late,
        Math.max(-1, Math.min(1, pan)),
        v,
        far > 0.3 ? 0.6 : 0.2,
        k,
      ),
  };
}
