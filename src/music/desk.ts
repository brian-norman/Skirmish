// The mixing desk: what every sound goes through on its way out, with the room, the echo and the noise that the instruments share.
import { dice } from './chance.ts';
import type { Parts, Settings, Sounding } from './types.ts';

export type Desk = ReturnType<typeof makeDesk>;

export function makeDesk(ctx: BaseAudioContext, seed: number) {
  const rnd = dice(seed);
  // Makes a part, sets it up and connects it to the next one. By name, so to the compiler it is anything at all until it is handed over: `Parts` says
  // what each `create…` makes, and `Settings` gives a number wherever the part has an AudioParam.
  const node = <Kind extends keyof Parts>(k: Kind, set: Settings<Parts[Kind]>, to?: AudioNode) => {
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
  const master = node('Gain', { gain: 0.7 }, node('WaveShaper', { curve }, ctx.destination)); // the curve spans -2..2, so this is a gain of 1.4
  const comp = node(
    'DynamicsCompressor',
    { threshold: -16, ratio: 3.5, attack: 0.01, release: 0.25 },
    master,
  );
  const tone = node('BiquadFilter', { type: 'lowpass', frequency: 9000, Q: 0.3 }, comp);
  // Room and echo
  const len = (ctx.sampleRate * 1.7) | 0;
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      lp += (rnd() * 2 - 1 - lp) * 0.35;
      d[i] = lp * (1 - i / len) ** 3;
    }
  }
  const room = node('Convolver', { buffer: ir }, node('Gain', { gain: 0.55 }, tone));
  // The chord that is sounding, for everything that answers it, and the rest that the whole orchestra goes by.
  const now: Sounding = {
    t: 0,
    note: (i) => 62 + [0, 3, 7, 12, 15][i % 5],
    root: 50,
    beat: 0.15,
    key: 0,
    piece: null,
    open: 0,
    solo: 0,
  };
  const back = node('Gain', { gain: 0.36 });
  const echo = node(
    'Delay',
    { delayTime: now.beat * 3 },
    node('BiquadFilter', { type: 'lowpass', frequency: 2400 }, tone),
  );
  echo.connect(back);
  back.connect(echo);
  const hiss = ctx.createBuffer(1, (ctx.sampleRate * 2) | 0, ctx.sampleRate);
  const soft4 = ctx.createBuffer(1, (ctx.sampleRate * 5) | 0, ctx.sampleRate);
  {
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
  }
  {
    const d = soft4.getChannelData(0);
    const N = d.length;
    const F = ctx.sampleRate >> 1;
    let lp = 0;
    for (let i = 0; i < N + F; i++) {
      lp += (rnd() * 2 - 1 - lp) * 0.25;
      if (i < N) d[i] = lp * 1.6;
      else {
        const k = (i - N) / F;
        d[i - N] = d[i - N] * Math.sqrt(k) + lp * 1.6 * Math.sqrt(1 - k);
      }
    }
  } // loops without a seam
  const lanes = new Map<string, StereoPannerNode>(); // shared exits (dry, room, echo) at five stereo positions, so notes stay cheap
  function out(pan: number, wet: number, ech: number): StereoPannerNode {
    pan = Math.round(pan * 4) / 4;
    const k = pan + '|' + wet + '|' + ech;
    if (lanes.has(k)) return lanes.get(k)!;
    const p = node('StereoPanner', { pan }, tone);
    if (wet) p.connect(node('Gain', { gain: wet }, room));
    if (ech) p.connect(node('Gain', { gain: ech }, echo));
    lanes.set(k, p);
    return p;
  }
  // free: takes parts away once the sound is over
  const free = (src: AudioScheduledSourceNode, ...rest: AudioNode[]) => {
    src.onended = () => {
      for (const n of [src, ...rest]) n.disconnect();
    };
  };
  return { rnd, node, tone, now, echo, hiss, soft4, out, free };
}
