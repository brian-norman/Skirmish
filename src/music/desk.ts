// The mixing desk: what every sound goes through on its way out, with the room, the echo and the noise that the instruments share.
import { seededRandom } from './chance.ts';
import type { Parts, Settings, Sounding } from './types.ts';

export type Desk = ReturnType<typeof createDesk>;

export function createDesk(ctx: BaseAudioContext, seed: number) {
  const random = seededRandom(seed);
  // Makes a part, sets it up and connects it to the next one. By name, so to the compiler it is anything at all until it is handed over: `Parts` says
  // what each `create…` makes, and `Settings` gives a number wherever the part has an AudioParam.
  const addPart = <Kind extends keyof Parts>(k: Kind, set: Settings<Parts[Kind]>, to?: AudioNode) => {
    const n = (ctx as unknown as Record<string, () => AudioNode & Record<string, unknown>>)['create' + k]();
    for (const p in set) n[p] instanceof AudioParam ? (n[p].value = set[p] as number) : (n[p] = set[p]);
    if (to) n.connect(to);
    return n as unknown as Parts[Kind];
  };
  const curve = Float32Array.from({ length: 1025 }, (_, i) => {
    const x = (i / 512 - 1) * 2;
    const y = Math.abs(x);
    return Math.sign(x) * (y < 0.6 ? y : 0.6 + 0.36 * Math.tanh((y - 0.6) / 0.36));
  }); // rounds off peaks
  const master = addPart('Gain', { gain: 0.7 }, addPart('WaveShaper', { curve }, ctx.destination)); // the curve spans -2..2, so this is a gain of 1.4
  const compressor = addPart(
    'DynamicsCompressor',
    { threshold: -16, ratio: 3.5, attack: 0.01, release: 0.25 },
    master,
  );
  const toneFilter = addPart('BiquadFilter', { type: 'lowpass', frequency: 9000, Q: 0.3 }, compressor);
  // Room and echo
  const len = (ctx.sampleRate * 1.7) | 0;
  const roomResponse = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = roomResponse.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      lp += (random() * 2 - 1 - lp) * 0.35;
      d[i] = lp * (1 - i / len) ** 3;
    }
  }
  const room = addPart('Convolver', { buffer: roomResponse }, addPart('Gain', { gain: 0.55 }, toneFilter));
  // The chord that is sounding, for everything that answers it, and the rest that the whole orchestra goes by.
  const sounding: Sounding = {
    t: 0,
    note: (i) => 62 + [0, 3, 7, 12, 15][i % 5],
    root: 50,
    beat: 0.15,
    key: 0,
    piece: null,
    brightUntil: 0,
    soloUntil: 0,
  };
  const feedback = addPart('Gain', { gain: 0.36 });
  const echo = addPart(
    'Delay',
    { delayTime: sounding.beat * 3 },
    addPart('BiquadFilter', { type: 'lowpass', frequency: 2400 }, toneFilter),
  );
  echo.connect(feedback);
  feedback.connect(echo);
  const whiteNoise = ctx.createBuffer(1, (ctx.sampleRate * 2) | 0, ctx.sampleRate);
  const softNoise = ctx.createBuffer(1, (ctx.sampleRate * 5) | 0, ctx.sampleRate);
  {
    const d = whiteNoise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
  }
  {
    const d = softNoise.getChannelData(0);
    const N = d.length;
    const F = ctx.sampleRate >> 1;
    let lp = 0;
    for (let i = 0; i < N + F; i++) {
      lp += (random() * 2 - 1 - lp) * 0.25;
      if (i < N) d[i] = lp * 1.6;
      else {
        const k = (i - N) / F;
        d[i - N] = d[i - N] * Math.sqrt(k) + lp * 1.6 * Math.sqrt(1 - k);
      }
    }
  } // loops without a seam
  const exits = new Map<string, StereoPannerNode>(); // shared exits (dry, room, echo) at five stereo positions, so notes stay cheap
  function exit(pan: number, wet: number, ech: number): StereoPannerNode {
    pan = Math.round(pan * 4) / 4;
    const k = pan + '|' + wet + '|' + ech;
    if (exits.has(k)) return exits.get(k)!;
    const p = addPart('StereoPanner', { pan }, toneFilter);
    if (wet) p.connect(addPart('Gain', { gain: wet }, room));
    if (ech) p.connect(addPart('Gain', { gain: ech }, echo));
    exits.set(k, p);
    return p;
  }
  // free: takes parts away once the sound is over
  const freeAfter = (src: AudioScheduledSourceNode, ...rest: AudioNode[]) => {
    src.onended = () => {
      for (const n of [src, ...rest]) n.disconnect();
    };
  };
  return { random, addPart, toneFilter, sounding, echo, whiteNoise, softNoise, exit, freeAfter };
}
