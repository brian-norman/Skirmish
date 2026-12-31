// A score that plays itself, and every sound in the game. No recordings: each note is synthesised, on one shared beat.
// The pieces are in songs.ts. How much of the army plays follows the war: a lone flute and distant drums while it is
// quiet, then low brass, and full snare, timpani and driving strings as the fighting builds. A new day brings a new key and
// usually a new piece. There are four ways to make a sound:
//   accent  an answer in tune and on the beat (a capture, a crown), played by the orchestra
//   fx      a noise from a place on the map (steel, stone, a falling bomb), at once, panned to where it is
//   touch   the player's own hand, at once and dry
//   air     wind, water, birds and crickets, which follow the camera and the clock
import * as Campaign from './campaign.ts';
import * as Sim from './sim.ts';
import { SETS, SONGS } from './songs.ts';
import type { SetName, Song, SongName } from './songs.ts';
import type {
  AccentName,
  Accents,
  Answer,
  Answers,
  ChordNote,
  Ear,
  Engine,
  Hearing,
  Lead,
  LeadName,
  Listening,
  MakeNoise,
  Mood,
  NoiseMaker,
  NoiseMakers,
  NoiseName,
  NoiseNotes,
  Noises,
  Overtone,
  Parts,
  Player,
  Settings,
  Sounding,
  Tap,
  Taps,
  TouchName,
  Touches,
} from './music/types.ts';
import type { SeenWar } from './seen.ts';
import type { DropId, PlayerId, StructId } from './sim/types.ts';

export type * from './music/types.ts';

/** Where something was heard on the map. */
type Spot = { x: number; y: number };

const KEYS = [0, 5, -2, 3, -4, 1, -5]; // one per weekday
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
// Random numbers from 0 to just under 1, the same ones for the same seed
function dice(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const spread = (hits: number, len: number) => Array.from({ length: len }, (_, i) => (i * hits) % len < hits); // evenly spaced hits

/** The score and every sound, on an audio context: the page's own, or one that the tests render into. */
function engine(ctx: BaseAudioContext, seed = 1): Engine {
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
  // In all that follows: t when it begins, m its pitch and f its frequency, v how loud, a the seconds it takes to get there, d the seconds it lasts.
  // free: takes parts away once the sound is over
  const free = (src: AudioScheduledSourceNode, ...rest: AudioNode[]) => {
    src.onended = () => {
      for (const n of [src, ...rest]) n.disconnect();
    };
  };
  function osc(
    type: OscillatorType,
    f: number,
    t: number,
    a: number,
    peak: number,
    d: number,
    to: AudioNode,
    det = 0,
  ): OscillatorNode {
    const g = node('Gain', { gain: 0 }, to);
    const o = node('Oscillator', { type, frequency: f, detune: det }, g);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    o.start(t);
    o.stop(t + a + d + 0.02);
    free(o, g);
    return o;
  }
  const mallet = (t: number, m: number, v: number, pan: number) => {
    const o = out(pan, 0.35, 0.3);
    const f = hz(m);
    osc('sine', f, t, 0.004, v, 0.55, o);
    osc('sine', f * 3.93, t, 0.002, v * 0.22, 0.09, o);
    osc('triangle', f, t, 0.004, v * 0.18, 0.2, o);
  };
  const glass = (t: number, m: number, v: number, pan: number) => {
    const o = out(pan, 0.8, 0.35);
    const f = hz(m);
    osc('sine', f, t, 0.012, v, 1.5, o);
    osc('sine', f * 2.005, t, 0.01, v * 0.25, 0.7, o);
  };
  const bass = (t: number, m: number, v: number, d: number) => {
    const o = out(0, 0.05, 0);
    const f = hz(m);
    osc('sine', f, t, 0.012, v, d, o);
    osc('triangle', f * 2, t, 0.01, v * 0.22, d * 0.5, o);
  };
  const duck = node('Gain', { gain: 1 }, out(0, 0.6, 0));
  const soft = node('BiquadFilter', { type: 'lowpass', frequency: 900, Q: 0.4 }, duck);
  const pad = (t: number, notes: number[], v: number, d: number) => {
    const f = soft;
    notes.forEach((m, i) =>
      [-6, 6].forEach((det) => {
        const g = node('Gain', { gain: 0 }, f);
        const o = node(
          'Oscillator',
          { type: i ? 'triangle' : 'sine', frequency: hz(m + 12), detune: det },
          g,
        );
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(v, t + d * 0.4);
        g.gain.setValueAtTime(v, t + d * 0.75);
        g.gain.linearRampToValueAtTime(0, t + d * 1.3);
        o.start(t);
        o.stop(t + d * 1.3 + 0.05);
        free(o, g);
      }),
    );
  };
  const kick = (t: number, v: number) => {
    const o = osc('sine', 110, t, 0.003, v, 0.24, out(0, 0.05, 0));
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(43, t + 0.1);
  };
  const timp = (t: number, m: number, v: number) => {
    while (m > 47) m -= 12;
    const f = hz(m);
    const o = osc('sine', f, t, 0.004, v, 0.75, out(-0.25, 0.5, 0));
    o.frequency.setValueAtTime(f * 1.35, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
    tick(t, v * 0.12, -0.25, 420, 0.06);
  };
  const snare = (t: number, v: number) => {
    tick(t, v * 3.2, 0.25, 3000, 0.12);
    tick(t, v * 1.2, 0.25, 6500, 0.07);
    osc('triangle', 190, t, 0.002, v * 0.6, 0.06, out(0.25, 0.12, 0));
  };
  const roll = (t: number, beats: number, v: number) => {
    for (let i = 0; i < beats * 2; i++) snare(t + (i * now.beat) / 2, v * (0.25 + (0.75 * i) / (beats * 2)));
  };
  const brass = (t: number, m: number, v: number, d: number, pan = -0.25) => {
    const f = node('BiquadFilter', { type: 'lowpass', frequency: 300, Q: 0.7 }, out(pan, 0.5, 0));
    const g = node('Gain', { gain: 0 }, f);
    const end = t + d + 0.18;
    const o = [-7, 7].map((det) =>
      node('Oscillator', { type: 'sawtooth', frequency: hz(m), detune: det }, g),
    );
    f.frequency.setValueAtTime(260, t);
    f.frequency.linearRampToValueAtTime(900 + v * 14000, t + 0.09);
    f.frequency.linearRampToValueAtTime(480, end); // opens as it is blown harder
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.06);
    g.gain.linearRampToValueAtTime(v * 0.75, t + d);
    g.gain.linearRampToValueAtTime(0, end);
    for (const x of o) {
      x.start(t);
      x.stop(end + 0.02);
    }
    free(o[0], o[1], g, f);
  };
  const bow = node('BiquadFilter', { type: 'lowpass', frequency: 1900, Q: 0.5 }, out(0.25, 0.3, 0));
  const chug = (t: number, m: number, v: number) => osc('sawtooth', hz(m), t, 0.008, v, 0.13, bow, 5);
  const tick = (t: number, v: number, pan: number, f = 7000, d = 0.05, wet = 0.12, Q = 1.1) => {
    const g = node('Gain', { gain: 0 }, out(pan, wet, 0));
    const q = node('BiquadFilter', { type: 'bandpass', frequency: f, Q }, g);
    const n = node('BufferSource', { buffer: hiss }, q);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    n.start(t, rnd() * 0.5);
    n.stop(t + d + 0.02);
    free(n, q, g);
    return q;
  };
  const swell = (
    t: number,
    v: number,
    a: number,
    d: number,
    pan: number,
    f0: number,
    f1: number,
    wet = 0.3,
    Q = 1,
  ) => {
    const g = node('Gain', { gain: 0 }, out(pan, wet, 0));
    const q = node('BiquadFilter', { type: 'bandpass', frequency: f0, Q }, g);
    const n = node('BufferSource', { buffer: hiss, loop: true }, q); // noise that comes and goes
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    q.frequency.setValueAtTime(f0, t);
    q.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    n.start(t);
    n.stop(t + a + d + 0.02);
    free(n, q, g);
    return g;
  };
  const glideTo = (o: OscillatorNode, f0: number, f1: number, t: number, d: number) => {
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + d);
    return o;
  };
  // Instruments that hold a note, with a wobble that comes in late
  const sing = (
    t: number,
    v: number,
    d: number,
    a: number,
    to: AudioNode,
    parts: Overtone[],
    wob: number,
  ) => {
    const g = node('Gain', { gain: 0 }, to);
    const end = t + d + 0.14;
    const w = node('Gain', { gain: 0 });
    const l = node('Oscillator', { frequency: 5.1 + rnd() * 0.5 }, w);
    const all: AudioNode[] = [g, w];
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.setValueAtTime(v, Math.max(t + a, t + d));
    g.gain.linearRampToValueAtTime(0, Math.max(t + a, t + d) + 0.14);
    w.gain.setValueAtTime(0, t);
    w.gain.linearRampToValueAtTime(wob, t + 0.45);
    for (const [type, f, amt, det] of parts) {
      const h = node('Gain', { gain: amt }, g);
      const o = node('Oscillator', { type, frequency: f, detune: det || 0 }, h);
      w.connect(o.detune);
      o.start(t);
      o.stop(end + a);
      all.push(h, o);
    }
    l.start(t);
    l.stop(end + a);
    free(l, ...all);
  };
  const flute = (t: number, m: number, v: number, d: number, pan = 0.25) => {
    const f = hz(m);
    sing(
      t,
      v,
      d,
      0.05,
      out(pan, 0.5, 0.3),
      [
        ['sine', f, 1],
        ['triangle', f * 2, 0.12],
      ],
      9,
    );
    swell(t, v * 0.5, 0.03, 0.12, pan, f * 2, f * 2, 0.3, 3);
  };
  const whistle = (t: number, m: number, v: number, d: number, pan = -0.25) => {
    const f = hz(m);
    sing(
      t,
      v,
      d,
      0.025,
      out(pan, 0.5, 0.3),
      [
        ['sine', f, 1],
        ['sine', f * 3, 0.05],
      ],
      16,
    );
    tick(t, v * 0.8, pan, f * 1.5, 0.05, 0.3, 4);
  };
  const sawn = node('BiquadFilter', { type: 'lowpass', frequency: 1700, Q: 0.4 }, out(0.25, 0.5, 0.2));
  const strings = (t: number, m: number, v: number, d: number) => {
    const f = hz(m);
    sing(
      t,
      v,
      d,
      0.09,
      sawn,
      [
        ['sawtooth', f, 0.5, -6],
        ['sawtooth', f, 0.5, 7],
      ],
      8,
    );
  };
  const pluck = (t: number, m: number, v: number, pan = 0) => {
    const f = hz(m);
    const g = node('Gain', { gain: 0 }, out(pan, 0.35, 0.3));
    const q = node('BiquadFilter', { type: 'lowpass', frequency: f * 6, Q: 1 }, g);
    const o = node('Oscillator', { type: 'sawtooth', frequency: f }, q);
    const p = node('Oscillator', { type: 'triangle', frequency: f, detune: 4 }, q);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    q.frequency.setValueAtTime(Math.min(7000, f * 9), t);
    q.frequency.exponentialRampToValueAtTime(f * 1.3, t + 0.3);
    for (const x of [o, p]) {
      x.start(t);
      x.stop(t + 0.82);
    }
    free(o, p, q, g);
  };
  const ah = [
    [620, 5, 1],
    [1060, 7, 0.6],
    [2500, 8, 0.12],
  ].map(([frequency, Q, gain]) =>
    node('BiquadFilter', { type: 'bandpass', frequency, Q }, node('Gain', { gain }, out(0, 0.8, 0))),
  ); // a far-off choir, singing 'ah'
  const voices = node('Gain', { gain: 1 });
  for (const f of ah) voices.connect(f);
  const choir = (t: number, notes: number[], v: number, d: number) => {
    for (const m of notes) {
      sing(
        t,
        v,
        d * 0.92,
        Math.min(0.9, d * 0.3),
        voices,
        [
          ['sawtooth', hz(m), 0.5, -9],
          ['sawtooth', hz(m), 0.5, 8],
        ],
        11,
      );
    }
  };
  const bell = (t: number, m: number, v: number, pan: number, d = 2.4) => {
    const o = out(pan, 0.6, 0);
    const f = hz(m);
    for (const [r, a, l] of [
      [0.5, 0.5, 1],
      [1, 1, 0.8],
      [1.19, 0.4, 0.6],
      [1.5, 0.3, 0.45],
      [2, 0.45, 0.4],
      [2.76, 0.22, 0.2],
    ]) {
      osc('sine', f * r, t, 0.003, v * a, d * l, o);
    }
    tick(t, v * 0.5, pan, 2600, 0.03);
  };
  const tom = (t: number, k: number, v: number) => {
    const f = [82, 110, 147][k];
    glideTo(osc('sine', f, t, 0.003, v, 0.32, out(k * 0.35 - 0.35, 0.3, 0)), f * 1.5, f, t, 0.07);
    tick(t, v * 0.25, k * 0.35 - 0.35, 700, 0.04);
  };
  const anvil = (t: number, v: number, pan: number, f = 1150, d = 0.35, wet = 0.45) => {
    const o = out(pan, wet, 0);
    osc('sine', f, t, 0.001, v, d, o);
    osc('sine', f * 2.63, t, 0.001, v * 0.55, d * 0.6, o);
    osc('sine', f * 4.17, t, 0.001, v * 0.25, d * 0.3, o);
    tick(t, v * 0.8, pan, 5200, 0.02);
  };
  const wood = (t: number, f: number, v: number, pan: number, wet = 0.2) => {
    osc('sine', f, t, 0.001, v, 0.07, out(pan, wet, 0));
    osc('sine', f * 2.4, t, 0.001, v * 0.35, 0.03, out(pan, wet, 0));
    tick(t, v * 0.3, pan, f * 3, 0.02);
  };

  // Phrases are written once, repeated, then rewritten: repetition is what makes it a tune. These murmur under the written tunes.
  let tune: (number | null)[] = []; // a note of the chord for each step of a bar, or a rest
  let high: (number | null)[] = []; // the same for the glass above it, over fewer steps, so that the two drift apart
  function write(size: number, L: number) {
    let at = 1 + Math.floor(rnd() * 3);
    const on = spread(Math.min(L - 2, 5 + Math.round(size * 4)), L);
    const turn = Math.floor(rnd() * 4);
    tune = on.map((_, i) => {
      if (!on[(i + turn) % L]) return null;
      at = Math.max(0, Math.min(7, at + Math.floor(rnd() * 5) - 2));
      return at;
    });
    const h = spread(2 + Math.round(size * 2), 28 - L);
    high = h.map((x) => (x ? 2 + Math.floor(rnd() * 3) : null));
  }
  // Which piece, and since when. A piece makes way at the end of a phrase once a new day has come, or when the war changes character.
  let from = 0; // the step at which it began
  let day = 0;
  let set: SetName | '' = '';
  let bag: SongName[] = []; // the pieces of the set still to come, the next one last
  let turnOf = 0; // where in its round of three this piece begins: twice with its tune, once without
  let notes = new Map<number, [pitch: number, steps: number]>(); // its tune, by step
  let voice: LeadName | null = null; // who plays it now, or null while it rests
  function choose(n: number, m: Mood) {
    const k = n - from;
    const bars = now.piece ? k / now.piece.len : 0;
    const want = m.set! in SETS ? m.set! : 'war'; // a missing set is not in there
    const only: Song | undefined = SONGS[m.song!]; // nor is a missing song
    if (now.piece && (m.calm || bars % 1)) return;
    if (only) {
      if (now.piece === only) return;
    } else if (
      now.piece &&
      want === set &&
      (bars % 2 || bars < 8 || (day === m.day ? bars < 40 : false) || SETS[want].length < 2)
    ) {
      return;
    }
    if (want !== set) {
      set = want;
      bag = [...SETS[want]].reverse();
      for (let i = bag.length - 2; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    if (!bag.length) {
      bag = [...SETS[want]];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      if (SONGS[bag[bag.length - 1]] === now.piece) bag.reverse();
    }
    now.piece = only || SONGS[bag.pop()!];
    from = n;
    day = m.day;
    turnOf = Math.floor(rnd() * 2);
    now.beat = 15 / now.piece.bpm;
    echo.delayTime.setTargetAtTime(now.beat * 3, now.t, 0.2);
    notes = new Map(now.piece.tune.map(([at, p, d]): [number, [number, number]] => [at, [p, d]]));
    voice = null;
  }
  const accents: [name: AccentName, detail: unknown][] = []; // for the next step
  const each = <Item>(list: readonly Item[], f: (item: Item, i: number) => void) => list.forEach(f);
  const any = <Item>(list: readonly Item[]) => list[Math.floor(rnd() * list.length)];
  const ANSWER: Answers = {
    // on the next sixteenth: time, step, notes of the chord, its root, and a detail
    begin(t, n, note, root) {
      roll(t, 4, 0.05);
      each([0, 2, 3], (i, j) =>
        brass(t + (4 + j * 2) * now.beat, note(i), 0.07, (j === 2 ? 8 : 1.6) * now.beat, -0.25 + j * 0.25),
      );
      timp(t + 4 * now.beat, root, 0.26);
      timp(t + 8 * now.beat, root, 0.32);
    },
    rise(t, n, note, root, k) {
      const f = any([
        [0, 1, 2],
        [2, 1, 2],
        [1, 2, 3],
      ]);
      each(f, (i, j) => brass(t + j * now.beat, note(i) + 12, 0.07, (j === 2 ? 5 : 0.8) * now.beat));
      timp(t + 2 * now.beat, root, 0.3);
      each(
        any([
          [2, 4, 6, 8],
          [8, 6, 7, 4],
          [4, 5, 6, 9],
        ]),
        (i, j) => glass(t + j * now.beat, note(i) + 12, 0.06, -0.3 + j * 0.2),
      );
      if (k === 'castle') for (let i = 0; i < 3; i++) anvil(t + (3 + i) * now.beat, 0.03, 0.25, 900);
    },
    fall(t, n, note, root) {
      now.open = n + 28;
      each([2, 1, 0], (i, j) => {
        brass(t + j * now.beat * 3, note(i), 0.085, now.beat * (j === 2 ? 8 : 2.6), 0);
        timp(t + j * now.beat * 3, root, 0.28);
      });
    },
    dawn(t, n, note) {
      now.open = n + 12;
      roll(t, 4, 0.05);
      each(
        any([
          [0, 2, 4, 6, 7],
          [0, 4, 2, 6, 9],
          [2, 4, 5, 7, 9],
        ]),
        (i, j) => glass(t + j * now.beat, note(i) + 12, 0.08, -0.4 + j * 0.2),
      );
      flute(t + 5 * now.beat, note(4) + 12, 0.045, 3 * now.beat);
      flute(t + 8 * now.beat, note(5) + 12, 0.045, 6 * now.beat);
    },
    dusk(t, n, note, root) {
      bell(t, root + 12, 0.05, 0.5, 3.5);
      bell(t + 8 * now.beat, root + 12, 0.035, 0.5, 3.5);
    }, // a bell from a village somewhere
    build(t, n, note, root, k) {
      mallet(t, note(0) + 12, 0.18, 0);
      mallet(t + now.beat, note(3) + 12, 0.14, 0);
      if (k === 'castle') {
        brass(t, root, 0.06, 5 * now.beat);
        timp(t, root, 0.25);
      } else mallet(t + 2 * now.beat, note(4) + 12, 0.1, 0.25);
    },
    send(t, n, note, root, k) {
      mallet(t, note(4) + 24, 0.08, 0.1);
      if (k > 14) {
        brass(t, note(1), 0.045, 1.5 * now.beat);
        brass(t + 2 * now.beat, note(2), 0.05, 3 * now.beat);
      }
      if (k > 45) {
        timp(t, root, 0.24);
        timp(t + 2 * now.beat, root, 0.28);
      }
    }, // an army answers louder than a patrol
    drop(t, n, note) {
      roll(t, 3, 0.05);
      each([4, 3, 2, 1], (i, j) => glass(t + j * 2 * now.beat, note(i) + 24, 0.05, -0.4 + j * 0.25));
    }, // floating down
    open(t, n, note, root, k) {
      timp(t, root, 0.26);
      if (k === 'strike') {
        each([0, 1, 2, 3], (j) =>
          osc(
            'triangle',
            hz(note(j % 2 ? 4 : 3) + 12),
            t + j * now.beat,
            0.004,
            0.07,
            0.12,
            out(0.25, 0.3, 0.5),
          ),
        );
        brass(t + 4 * now.beat, note(0), 0.07, 5 * now.beat);
      } // a signal, tapped out
      else if (k === 'rush') {
        for (let i = 0; i < 8; i++) {
          chug(t + (i * now.beat) / 2, note(Math.floor(i / 2)) + 12, 0.08 + i * 0.006);
        }
        brass(t + 4 * now.beat, note(4), 0.07, 4 * now.beat);
        roll(t, 4, 0.07);
      } else if (k === 'siege') {
        now.open = n + 24;
        each([0, 2, 4, 5], (i, j) =>
          brass(t + j * now.beat, note(i) + 12, 0.075, (j === 3 ? 8 : 0.8) * now.beat, -0.25 + j * 0.15),
        );
        each([0, 1, 2, 4, 6], (j) => {
          kick(t + j * now.beat, 0.4);
          timp(t + j * now.beat, root, 0.32);
        });
        each([0, 1, 2, 3], (i) => anvil(t + (4 + i) * now.beat, 0.035, 0, 900));
      } // hammers
      else if (k === 'turncoat') {
        each([5, 4, 3, 2, 1, 0], (i, j) =>
          pluck(t + j * now.beat, 62 + now.key + i + (j % 2 ? 6 : 0), 0.09, j % 2 ? 0.5 : -0.5),
        );
        each([0, 2, 4], (i) => glass(t + 6 * now.beat, note(i) + 12, 0.05, 0));
      } // something slips
      else {
        each([0, 2, 4], (i, j) =>
          brass(t + j * now.beat, note(i) + 12, 0.06, (j === 2 ? 4 : 0.8) * now.beat),
        );
        roll(t + 3 * now.beat, 4, 0.06);
      }
    },
    robbed(t, n, note, root, k) {
      each([3, 2], (i, j) => pluck(t + j * 2 * now.beat, note(i), 0.07, 0.25));
      if (k === 'turncoat') brass(t + 2 * now.beat, root + 1, 0.06, 4 * now.beat);
    }, // a rival got to a crate first
    final(t, n, note, root) {
      now.open = n + 24;
      bell(t, root + 12, 0.07, 0, 4);
      each([0, 2, 4, 6], (at, j) => timp(t + at * now.beat, root - (j % 2 ? 0 : 12), 0.26 + j * 0.04));
      each([0, 1, 2], (i, j) => brass(t + 8 * now.beat, note(i), 0.07, 8 * now.beat, j * 0.25 - 0.25));
    }, // two are left
    call(t, n, note, root) {
      each([0, 0, 2, 4], (i, j) =>
        brass(t + [0, 1, 2, 4][j] * now.beat, note(i), 0.075, (j === 3 ? 7 : 0.9) * now.beat, 0),
      );
      roll(t, 4, 0.06);
      timp(t + 4 * now.beat, root, 0.32);
    }, // both sides are called to the middle
    besieged(t, n, note, root) {
      now.open = n + 20;
      each([2, 1, 0], (i, j) => {
        brass(t + j * 2 * now.beat, note(i) - 12, 0.09, (j === 2 ? 8 : 1.8) * now.beat, 0.4);
        timp(t + j * 2 * now.beat, root - 12, 0.34);
      });
      roll(t + 4 * now.beat, 6, 0.06);
    }, // a rival got the big one
    spent(t, n, note) {
      each([4, 3, 1, 0], (i, j) => mallet(t + j * now.beat, note(i) + 12, 0.14 - j * 0.02, 0.3 - j * 0.2));
    },
    boom(t, n, note, root) {
      timp(t, root - 12, 0.4);
      timp(t + 3 * now.beat, root - 12, 0.22);
    }, // the blast itself is an fx
    prize(t, n, note) {
      for (let i = 0; i < 7; i++) {
        glass(t + (i * now.beat) / 2, note(4 + (i % 5)) + 12 + (i > 4 ? 12 : 0), 0.035, any([-0.5, 0, 0.5]));
      }
    },
    base(t, n, note, root) {
      each([0, 1, 2], (j) => {
        timp(t + j * now.beat, j === 2 ? root - 12 : root, 0.2 + j * 0.11);
      });
      kick(t + 2 * now.beat, 0.42);
      tick(t + 2 * now.beat, 0.1, 0.1, 5200, 0.9);
    }, // three drums and a cymbal
    out(t, n, note, root) {
      now.open = n + 20;
      roll(t, 2, 0.08);
      each([0, 2, 5], (at, j) => {
        kick(t + at * now.beat, 0.45);
        timp(t + at * now.beat, root - (j === 2 ? 12 : 0), 0.4);
      });
      each([0, 1, 2], (i, j) => brass(t + 2 * now.beat, note(i), 0.08, 8 * now.beat, j * 0.25 - 0.25));
      choir(t + 2 * now.beat, [note(2), note(3), note(4)], 0.05, 10 * now.beat);
      tick(t + 2 * now.beat, 0.11, 0, 4800, 1.3);
    },
    crown(t, n, note, root) {
      each([0, 2, 4, 5], (i, j) =>
        brass(t + [0, 1.5, 2, 4][j] * now.beat, note(i) + 12, 0.055, (j === 3 ? 5 : 1) * now.beat, 0.25),
      );
      timp(t + 4 * now.beat, root, 0.28);
      each([5, 7, 9], (i, j) => glass(t + (4 + j) * now.beat, note(i) + 12, 0.05, 0.25 * j));
    },
    rival(t, n, note, root) {
      each([2, 0], (i, j) => brass(t + j * 3 * now.beat, note(i), 0.06, (j ? 6 : 2.4) * now.beat, 0.5));
      timp(t + 3 * now.beat, root, 0.24);
    }, // somebody else wears it
    uncrown(t, n, note, root) {
      each([7, 5, 4, 2], (i, j) => glass(t + j * now.beat, note(i) + 12, 0.05, 0.4 - j * 0.25));
      brass(t + 4 * now.beat, note(0), 0.06, 5 * now.beat, 0);
    },
    stand(t, n, note, root) {
      now.open = n + 24;
      each([0, 1, 2, 3], (j) => timp(t + j * 2 * now.beat, root, 0.2 + j * 0.06));
      roll(t, 8, 0.07);
      each([0, 2], (i, j) => brass(t + 8 * now.beat, note(i), 0.085, 6 * now.beat, j * 0.5 - 0.25));
      kick(t + 8 * now.beat, 0.4);
    },
    held(t, n, note, root) {
      each([0, 2, 4], (i, j) => {
        brass(t + j * 2 * now.beat, note(i), 0.065, (j === 2 ? 7 : 1.8) * now.beat, 0);
        glass(t + (j * 2 + 1) * now.beat, note(i) + 24, 0.05, 0.25);
      });
      timp(t + 4 * now.beat, root, 0.3);
    }, // the last stand is over, and they are still there
    muster(t, n, note, root) {
      each([0, 1], (i, j) =>
        brass(t + j * 4 * now.beat, root + i * 7, 0.055, (j ? 7 : 3.4) * now.beat, 0.75),
      );
    }, // a horn far off: a rival is gathering
    march(t, n, note, root) {
      for (let i = 0; i < 4; i++) {
        tom(t + i * 2 * now.beat, 0, 0.2 + i * 0.03);
        snare(t + (i * 2 + 1) * now.beat, 0.03);
      }
      brass(t + 8 * now.beat, root, 0.07, 4 * now.beat, 0.75);
    }, // and is on the way
    mend(t, n, note, root, k) {
      for (let i = 0; i < Math.min(9, 3 + k); i++) {
        anvil(
          t + i * now.beat + (i % 3) * 0.02,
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
        (1 + rnd() * 0.15);
      let t = now.t + 0.02;
      for (let i = 0; i < 4 + rnd() * 3; i++) {
        osc('triangle', f * any([1, 1.12, 0.89, 1.33]), t, 0.012, 0.09, 0.09, out(0.25, 0.25, 0));
        t += 0.09 + rnd() * 0.05;
      }
    }, // the Major booms, the Mason is gruff, the Magpie chirps
    learn(t, n, note) {
      each([2, 4, 5], (i, j) => mallet(t + j * now.beat, note(i) + 12, 0.13, -0.25 + j * 0.25));
    },
    win(t, n) {
      // a fanfare, and at last a major chord
      const d = 50 + now.key;
      now.open = now.solo = n + 24;
      duck.gain.setTargetAtTime(0, t, 0.03);
      duck.gain.setTargetAtTime(1, t + 22 * now.beat, 0.6);
      roll(t + 4 * now.beat, 8, 0.06);
      each(
        [
          [0, 0, -5, 1.6],
          [2, 4, 0, 0.8],
          [3, 7, 4, 0.8],
          [4, 12, 7, 14],
        ],
        ([at, hi, lo, long]) => {
          brass(t + at * now.beat, d + hi, 0.09, long * now.beat, -0.25);
          brass(t + at * now.beat, d + lo, 0.06, long * now.beat, 0.25);
          timp(t + at * now.beat, d, 0.3);
        },
      );
      choir(t + 4 * now.beat, [d + 12, d + 16, d + 19], 0.06, 16 * now.beat);
      each([0, 4, 7, 12, 16], (i, j) => glass(t + (5 + j) * now.beat, d + 12 + i, 0.09, -0.4 + j * 0.2));
    },
    lose(t, n) {
      // the theme once more, slowly, on one instrument
      const d = 62 + now.key;
      now.open = now.solo = n + 34;
      duck.gain.setTargetAtTime(0, t, 0.05);
      duck.gain.setTargetAtTime(1, t + 34 * now.beat, 0.8);
      bell(t, d - 12, 0.07, 0, 4);
      timp(t, d - 12, 0.3);
      each(
        [
          [0, 7, 6],
          [6, 3, 4],
          [10, 2, 6],
          [16, 0, 14],
        ],
        ([at, i, long]) => {
          strings(t + at * now.beat, d + i, 0.07, long * now.beat);
          flute(t + at * now.beat, d + i + 12, 0.03, long * now.beat);
        },
      );
      choir(t + 16 * now.beat, [d - 12, d - 5, d + 3], 0.05, 14 * now.beat);
      timp(t + 16 * now.beat, d - 12, 0.24);
      bell(t + 24 * now.beat, d - 12, 0.05, 0, 4);
    },
  };
  // The tune: soft voices while it is quiet, brass once it is loud
  const LEAD: Record<LeadName, Lead> = {
    flute: (t, m, v, d) => flute(t, m + 12, v * 0.8, d),
    whistle: (t, m, v, d) => whistle(t, m + 12, v * 0.55, d),
    glass: (t, m, v) => glass(t, m + 12, v * 1.1, 0.25),
    pluck: (t, m, v) => {
      pluck(t, m, v * 1.9, 0.25);
      pluck(t + 0.012, m + 12, v * 0.6, 0.5);
    },
    strings,
    horn: (t, m, v, d) => brass(t, m, v * 0.75, d, 0.25),
    brass: (t, m, v, d) => {
      brass(t, m, v, d, 0.25);
      strings(t, m + 12, v * 0.55, d);
    },
  };
  // What a sign in the text of a drum or bass means: how hard, which pitch, how loud
  const hit = (c: string) => (c > '0' && c <= '9' ? +c / 9 : 0);
  const deg = (c: string, root: number) => ({ r: 0, f: 7, o: 12 })[c.toLowerCase() as 'r' | 'f' | 'o'] + root; // songs.ts writes no other
  const loud = (c: string) => (c < 'a' ? 1 : 0.62);
  // Plays one step in the mood `m`, and says how long it lasts
  function step(n: number, t: number, m: Mood): number {
    now.t = t;
    choose(n, m);
    const k = n - from;
    // `choose` has seen to it that there is a piece
    const L = now.piece!.len;
    const at = k % L;
    const bar = Math.floor(k / L);
    const chord = now.piece!.chords[Math.floor(bar / now.piece!.hold) % now.piece!.chords.length];
    const night = m.night || 0;
    const half = k % (L * 2);
    if (k % (L * 8) === 0) write(m.size, L);
    if (half === 0) now.key = KEYS[m.day % 7];
    const note: ChordNote = (i) => chord[i % 5] + 12 * Math.floor(i / 5) + now.key;
    const lift = m.calm ? 0.45 : 1;
    const root = chord[0] + now.key;
    now.note = note;
    now.root = root;
    const hot = m.calm ? 0 : m.heat;
    const force = m.calm ? 0 : Math.min(1, 0.2 + m.size * 0.45 + hot * 0.7) * (1 - 0.4 * night * (1 - hot)); // how much of the army is playing
    if (at === 0 && bar % now.piece!.hold === 0) {
      const d = now.piece!.hold * L * now.beat;
      pad(
        t,
        chord.slice(1).map((x) => x + now.key),
        now.piece!.dark ? 0.032 : 0.026,
        d,
      );
      if (now.piece!.choir && !m.calm && (force > 0.35 || night > 0.5)) {
        choir(t, [note(1), note(2), note(3)], 0.03 + 0.04 * force, d);
      }
    }
    if (half === 0) {
      const part = (Math.floor(bar / 8) + turnOf) % 3;
      voice =
        m.calm || (part === 2 && hot < 0.5)
          ? null
          : hot > 0.45
            ? 'brass'
            : now.piece!.lead[part === 1 && night < 0.5 && force > 0.3 ? 1 : 0];
    } // every third time round the tune rests
    if (n >= now.solo) {
      const sung = notes.get(k % (L * 8));
      if (voice && sung) {
        LEAD[voice](
          t,
          sung[0] + now.key,
          voice === 'brass' ? 0.05 + 0.03 * force : 0.05 + 0.02 * force,
          sung[1] * now.beat * 0.92,
        );
      }
      const under = lift * (voice ? 0.6 : 1);
      if (tune[at] !== null) {
        mallet(
          t,
          note(tune[at]) + 12,
          (at % 4 ? 0.08 : 0.12) * under * (1 - hot * 0.35),
          at % 2 ? 0.28 : -0.22,
        );
      }
      const h = high[n % high.length];
      if (h !== null && bar % 4 > 1) glass(t, note(h) + 12, 0.032 * under, 0.5 * Math.sin(n * 0.7));
      const b = now.piece!.bass[at];
      if (b !== '.' && (!m.calm || b < 'a')) {
        bass(t, deg(b, root) - 12, (b < 'a' ? 0.21 : 0.12) * (1 - 0.35 * hot), (b < 'a' ? 6 : 3) * now.beat);
      }
      if (!m.calm) {
        const d = now.piece!.timp[at];
        if (d !== '.') timp(t, deg(d, root), (0.1 + 0.12 * force) * loud(d) * 1.15); // left, right
        if (hot > 0.45 && at % 8 === 6) timp(t, root, 0.14 * hot);
        const s = hit(now.piece!.snare[at]) * (0.012 + 0.075 * force);
        if (s && (force > 0.35 || at % 4 === 0)) snare(t, s);
        const c = now.piece!.toms?.[at] || '.';
        if (c !== '.') tom(t, 'abc'.indexOf(c.toLowerCase()), (0.07 + 0.16 * force) * loud(c));
        if (now.piece!.hats && force > 0.3) {
          const e = hit(now.piece!.hats[at]);
          if (e) tick(t, e * (0.03 + 0.05 * force), 0.5, 8200, 0.045);
        }
        if (now.piece!.anvil) {
          const e = hit(now.piece!.anvil[at]);
          if (e) anvil(t, e * (0.02 + 0.025 * force), 0.5, 1240, 0.3);
        }
        if (now.piece!.clock && at % 2 === 0) wood(t, at % 4 ? 1500 : 1900, 0.035, -0.5);
        if (hot > 0.3 && bar % 4 === 3 && at === L - 8) roll(t, 8, 0.07 * hot); // into the next phrase
        if (force > 0.4 && (hot > 0.7 || (!voice && (hot > 0.3 || !(bar & 2))))) {
          for (const [when, i, long] of now.piece!.call) {
            if (when === half) {
              const v = 0.045 + 0.055 * force;
              brass(t, note(i) - (voice ? 12 : 0), v * (voice ? 0.7 : 1), long * now.beat * 0.85);
              if (hot > 0.35 && !voice) brass(t, note(i) - 12, v * 0.9, long * now.beat * 0.85, 0.25);
            }
          }
        }
        const drive = Math.max(hot, now.piece!.urgent ? 0.5 : 0);
        const g = now.piece!.chug[at];
        if (drive > 0.15 && g !== '.') chug(t, deg(g, root), 0.08 * loud(g) * drive);
        if (hot > 0.3 && at % 4 === 0) kick(t, 0.2 * hot);
        if (m.march && at % 4 === 0) {
          for (let i = 0; i < 3; i++) {
            tick(
              t + i * 0.013 + rnd() * 0.012,
              0.13 * m.march,
              i * 0.25 - 0.25,
              at % 8 ? 420 : 340,
              0.07,
              0.3,
            );
          }
        } // boots, in time with the drums
      }
    }
    // `accent` below takes only a detail that belongs to its name, so any recipe can be handed what waits with its name. So it is with `touch` and `fx`
    each(accents.splice(0), ([a, d]) => (ANSWER[a] as Answer | undefined)?.(t, n, note, root, d));
    if (n % 4 === 0) breathe(t, m, night);
    tone.frequency.setTargetAtTime(
      m.calm && n >= now.open ? 750 : (5200 + m.heat * 6000) * (1 - 0.25 * night),
      t,
      0.25,
    );
    return now.beat;
  }

  // The open air: wind always, water near a river, birds by day and crickets by night, all hushed by fighting
  // One sound that never stops, and the two things about it that change: how loud it is, and how high
  const bed = (f: number, Q: number): [loudness: AudioParam, frequency: AudioParam] => {
    const g = node('Gain', { gain: 0 }, tone);
    const q = node('BiquadFilter', { type: 'bandpass', frequency: f, Q }, g);
    const b = node('BufferSource', { buffer: soft4, loop: true }, q);
    b.start(0, rnd() * 3);
    return [g.gain, q.frequency];
  };
  const [windy, gust] = bed(420, 0.6);
  const [wet, ripple] = bed(900, 0.5);
  let blow = 0.5;
  function breathe(t: number, m: Mood, night: number) {
    const hush = (1 - 0.7 * Math.min(1, m.heat * 1.5)) * (m.calm ? 0.6 : 1);
    const air = m.air ?? 1;
    blow = Math.max(0, Math.min(1, blow + (rnd() - 0.5) * 0.35));
    windy.setTargetAtTime(air * hush * (0.012 + 0.03 * blow), t, 0.8);
    gust.setTargetAtTime(280 + 420 * blow, t, 1);
    wet.setTargetAtTime(air * hush * 0.075 * (m.water || 0), t, 0.6);
    ripple.setTargetAtTime(700 + rnd() * 600, t, 0.25);
    if (m.calm || m.heat > 0.4 || !air) return;
    const quiet = air * (1 - m.heat * 2);
    const pan = rnd() * 1.6 - 0.8;
    if (night > 0.5) {
      if (rnd() < 0.3) {
        for (let i = 0; i < 3 + rnd() * 3; i++) {
          osc('sine', 4100 + pan * 300, t + i * 0.055, 0.008, 0.008 * quiet, 0.035, out(pan, 0.3, 0));
        }
      }
      if (rnd() < 0.012 + 0.03 * (m.wood || 0)) {
        each([0, 0.42, 0.6], (d, i) =>
          sing(t + d, 0.02 * quiet, i === 2 ? 0.45 : 0.16, 0.05, out(pan, 0.8, 0), [['sine', 370, 1]], 12),
        );
      }
    } // an owl
    else if (rnd() < 0.05 + 0.13 * (m.wood || 0)) {
      const f = 2300 + rnd() * 1700;
      const kind = rnd(); // three kinds of bird
      for (let i = 0; i < (kind < 0.35 ? 2 : 4 + rnd() * 3); i++) {
        const a = t + i * (kind < 0.35 ? 0.19 : kind < 0.7 ? 0.085 : 0.12);
        const o = osc('sine', f, a, 0.012, 0.014 * quiet, 0.07, out(pan, 0.6, 0));
        glideTo(
          o,
          f * (kind < 0.35 ? 1.25 - i * 0.3 : 1),
          f * (kind < 0.35 ? 1.1 - i * 0.3 : kind < 0.7 ? 1.3 : 0.8),
          a,
          0.07,
        );
      }
    }
  }

  // Noises from the map: time, pan, loudness, how much room, and a detail
  const FX: NoiseMakers = {
    clash(t, p, v, w) {
      v *= 1.7;
      const f = 1500 + rnd() * 1500;
      osc('triangle', f, t, 0.001, 0.045 * v, 0.09 + rnd() * 0.12, out(p, w, 0));
      osc('sine', f * 1.71, t, 0.001, 0.035 * v, 0.14, out(p, w, 0));
      tick(t, 0.09 * v, p, 3600 + rnd() * 1500, 0.03, w);
    },
    fallen(t, p, v, w) {
      v *= 1.3;
      glideTo(osc('sine', 120, t, 0.004, 0.16 * v, 0.12, out(p, w, 0)), 130, 62, t, 0.09);
      tick(t + 0.03, 0.07 * v, p, 520, 0.07, w);
    },
    chip(t, p, v, w) {
      v *= 1.8;
      tick(t, 0.17 * v, p, 1100 + rnd() * 900, 0.035, w, 3);
      osc('sine', 380 + rnd() * 160, t, 0.001, 0.05 * v, 0.04, out(p, w, 0));
    },
    crumble(t, p, v, w) {
      glideTo(osc('sine', 100, t, 0.004, 0.24 * v, 0.3, out(p, w, 0)), 115, 45, t, 0.25);
      tick(t, 0.2 * v, p, 420, 0.4, w);
      for (let i = 0; i < 6; i++) {
        tick(t + 0.03 + i * 0.05 + rnd() * 0.03, 0.17 * v * (1 - i * 0.12), p, 1700 - i * 190, 0.05, w, 2.5);
      }
    },
    recruit(t, p, v, w, k) {
      const f = hz(now.note(2 + (k % 3)) + 12);
      glideTo(osc('sine', f, t, 0.004, 0.075 * v, 0.09, out(p, w, 0)), f * 0.8, f, t, 0.05);
    },
    falling(t, p, v, w, d) {
      const e = Math.max(0.3, d);
      const o = out(p, 0.35, 0);
      const g = node('Gain', { gain: 0 }, o);
      const x = node('Oscillator', { type: 'sine' }, g);
      x.frequency.setValueAtTime(2100, t);
      x.frequency.exponentialRampToValueAtTime(480, t + e);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.07 * v, t + e * 0.9);
      g.gain.linearRampToValueAtTime(0, t + e);
      x.start(t);
      x.stop(t + e + 0.02);
      free(x, g);
      swell(t, 0.05 * v, e * 0.95, 0.05, p, 2600, 700, 0.3, 2);
    },
    boom(t, p, v, w) {
      glideTo(osc('sine', 120, t, 0.002, 0.62 * v, 0.75, out(p, 0.4, 0)), 135, 32, t, 0.35);
      kick(t, 0.4 * v);
      tick(t, 0.5 * v, p, 260, 0.9, 0.5, 0.7);
      tick(t, 0.28 * v, p, 1300, 0.28, 0.5, 0.6);
      for (let i = 0; i < 9; i++) {
        tick(
          t + 0.22 + rnd() * 0.75,
          0.07 * v * rnd(),
          Math.max(-1, Math.min(1, p + rnd() * 0.8 - 0.4)),
          700 + rnd() * 1800,
          0.05,
          0.4,
          3,
        );
      }
    }, // and bits come down
    chute(t, p, v, w) {
      v *= 2.2;
      for (let i = 0; i < 9; i++) {
        tick(t + i * 0.085, 0.05 * v * (1 - i * 0.07), p, 900 + (i % 2) * 350, 0.06, 0.4);
      }
      swell(t, 0.05 * v, 0.25, 0.7, p, 1500, 500, 0.4);
    },
    land(t, p, v, w) {
      wood(t, 150, 0.3 * v, p, 0.3);
      tick(t, 0.2 * v, p, 330, 0.12, 0.3);
      wood(t + 0.11, 210, 0.13 * v, p, 0.3);
      wood(t + 0.17, 180, 0.07 * v, p, 0.3);
    },
    crack(t, p, v, w) {
      for (let i = 0; i < 4; i++) tick(t + i * 0.022, 0.14 * v, p, 900 + i * 500, 0.03, w, 4);
      wood(t + 0.09, 240, 0.2 * v, p, 0.3);
    },
    creak(t, p, v, w) {
      each([0, 0.16], (d, i) => {
        glideTo(
          osc('triangle', 210, t + d, 0.02, 0.05 * v, 0.13, out(p, 0.2, 0)),
          190 + i * 50,
          250 + i * 40,
          t + d,
          0.12,
        );
        wood(t + d + 0.1, 170 + i * 30, 0.07 * v, p, 0.2);
      });
    }, // a wagon wheel
    turn(t, p, v, w) {
      const o = osc('triangle', 500, t, 0.02, 0.065 * v, 0.28, out(p, 0.4, 0.2));
      glideTo(o, 380, 820 + rnd() * 120, t, 0.22);
    },
    raised(t, p, v, w, k) {
      const f = k === 'castle' ? 170 : 260;
      for (let i = 0; i < 3; i++) wood(t + i * 0.11, f * (1 + i * 0.12), 0.15 * v, p, 0.3);
    }, // a rival builds
    alarm(t, p, v) {
      each([0, 0.2, 0.4], (d, i) => bell(t + d, now.root + 24 + (i % 2 ? 0 : 7), 0.045 * v, p, 0.9));
    }, // somebody is at one of your buildings
    gaining(t, p, v, w, k) {
      mallet(t, now.note(2 + k) + 12, 0.06 + 0.012 * k, p);
    }, // and you at one of theirs: a step up for every bit of the dial
    prying(t, p, v, w, k) {
      wood(t, 260 + k * 45, 0.13, p, 0.25);
      wood(t + 0.07, 300 + k * 45, 0.08, p, 0.25);
    },
  };
  const SCALE = [0, 3, 5, 7, 10];
  const SUNNY = [0, 2, 4, 7, 9];
  const TOUCH: Taps = {
    // immediate, dry and short
    gather: (t, k) =>
      osc(
        'sine',
        hz(62 + now.key + (now.piece?.major ? SUNNY : SCALE)[k % 5] + 12 * Math.min(2, Math.floor(k / 5))),
        t,
        0.002,
        0.07,
        0.07,
        out(0, 0.05, 0),
      ),
    release: (t) =>
      glideTo(
        osc('sine', 400, t, 0.002, 0.06, 0.1, out(0, 0.05, 0)),
        hz(74 + now.key),
        hz(62 + now.key),
        t,
        0.08,
      ),
    send: (t, k) => {
      glideTo(osc('triangle', 300, t, 0.004, 0.13, 0.13, out(0, 0.1, 0)), 260, 620, t, 0.1);
      tick(t, 0.08, 0, 2200, 0.09);
      for (let i = 0; i < Math.min(5, k / 8); i++) {
        tick(t + 0.05 + i * 0.045, 0.1, ((i % 3) - 1) * 0.25, 380 + i * 30, 0.06);
      }
    }, // the more there are, the more feet
    place: (t, k) => {
      glideTo(
        osc('sine', 170, t, 0.002, 0.34, 0.14, out(0, 0.1, 0)),
        k === 'castle' ? 140 : 190,
        k === 'castle' ? 48 : 70,
        t,
        0.08,
      );
      tick(t, 0.16, 0, 1500, 0.05);
      if (k === 'castle') {
        tick(t + 0.09, 0.16, 0, 420, 0.22, 0.3);
        wood(t + 0.1, 130, 0.22, 0);
      } else if (k === 'barracks') {
        for (let i = 0; i < 2; i++) wood(t + 0.1 + i * 0.1, 520 + i * 60, 0.14, 0.25);
      }
    },
    bricks: (t, k) => {
      for (let i = 0; i < Math.min(8, k); i++) {
        tick(t + i * 0.055, 0.17, ((i % 3) - 1) * 0.25, 1500 + (i % 3) * 260, 0.04, 0.15, 3);
        osc('sine', 170 + (i % 3) * 22, t + i * 0.055, 0.002, 0.14, 0.07, out(0, 0.1, 0));
      }
    }, // one knock for each piece
    card: (t, k) => {
      tick(t, 0.1, 0, 1900, 0.07);
      each([0, 2, 4], (i, j) =>
        mallet(t + 0.05 + j * 0.06, now.note(i + (k || 0)) + 12, 0.11, j * 0.25 - 0.25),
      );
    },
    button: (t) => tick(t, 0.13, 0, 2600, 0.03),
    no: (t) => {
      osc('triangle', 150, t, 0.003, 0.12, 0.09, out(0, 0, 0));
      osc('triangle', 141, t + 0.09, 0.003, 0.1, 0.1, out(0, 0, 0));
    },
    faster: (t) => each([0, 1, 2], (i) => tick(t + i * 0.04, 0.09, i * 0.25, 1500 + i * 700, 0.03)),
    slower: (t) => each([0, 1], (i) => tick(t + i * 0.07, 0.09, -i * 0.25, 2200 - i * 900, 0.04)),
    halt: (t) => {
      glideTo(osc('triangle', 300, t, 0.004, 0.09, 0.2, out(0, 0.3, 0)), 330, 150, t, 0.18);
    },
    join: (t) => {
      mallet(t, now.note(2) + 12, 0.12, -0.25);
      mallet(t + 0.11, now.note(4) + 12, 0.13, 0.25);
    },
    leave: (t) => {
      mallet(t, now.note(4) + 12, 0.1, 0.25);
      mallet(t + 0.11, now.note(1) + 12, 0.1, -0.25);
    },
    clock: (t) => {
      wood(t, 1700, 0.1, 0);
      wood(t + 0.5, 1350, 0.07, 0);
    },
    dice: (t, k) => {
      tick(t, 0.05, 0.25, 3400 + (k % 5) * 420, 0.025);
      tick(t + 0.035, 0.035, 0.25, 4200 - (k % 3) * 500, 0.02);
    },
  };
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

// ---- live player ---------------------------------------------------------------
const player: Player = { ctx: null, eng: null, on: true, n: 0, next: 0 };
const mood: Mood = { size: 0, heat: 0, day: 0, calm: false };
const counts: Record<string, number> = {};
const playing = () => player.on && player.ctx?.state === 'running';
// Everything but the score goes through here. Counted, so tests can see what was heard.
function play<Name extends AccentName>(how: 'accent', name: Name, k?: Accents[Name]): void;
function play<Name extends TouchName>(how: 'touch', name: Name, k?: Touches[Name]): void;
function play<Name extends NoiseName>(how: 'fx', name: Name, k: Hearing<Noises[Name]>): void;
function play(how: 'accent' | 'touch' | 'fx', name: string, k?: unknown): void {
  if (!player.eng || !player.on || (how !== 'accent' && !playing())) return;
  counts[name] = (counts[name] || 0) + 1;
  (player.eng as Record<typeof how, (name: string, k: unknown) => void>)[how](name, k); // the lines above have seen to it that they belong together
}
function pump() {
  if (!playing()) return; // so there is a context, and an engine
  if (player.next < player.ctx!.currentTime) player.next = player.ctx!.currentTime + 0.06;
  while (player.next < player.ctx!.currentTime + 0.16) {
    player.next += player.eng!.step(player.n++, player.next, mood);
  }
}
const live = () => {
  try {
    player.ctx!.resume()?.catch?.(() => {});
  } catch {}
};
function wake(): void {
  // browsers only allow sound after a tap or key. TypeScript does not know audioSession, which only Safari has: elsewhere this throws, and is caught
  if (!player.on || document.hidden) return;
  try {
    (navigator as Navigator & { audioSession: { type: string } }).audioSession.type = 'playback';
  } catch {} // without this an iPhone on silent plays nothing
  if (!player.ctx) {
    const A =
      globalThis.AudioContext ||
      (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return;
    try {
      player.ctx = new A();
      player.eng = engine(player.ctx, (Math.random() * 1e9) | 0);
      setInterval(pump, 40);
    } catch {
      player.ctx = null;
      return;
    }
  }
  if (player.ctx.state !== 'running') live();
}
function set(v: boolean): void {
  player.on = v;
  if (player.on) wake();
  else {
    player.ctx?.suspend();
    try {
      (navigator as Navigator & { audioSession: { type: string } }).audioSession.type = 'auto';
    } catch {}
  }
}

// ---- listening to the war ---------------------------------------------------------
// Reads the state and its events, never changes them. `ear` remembers what was true a moment ago.
let ear: Ear | null = null;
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
}; // seconds before the same noise again
const listen = (s: SeenWar): Ear => ({
  s,
  last: {},
  dial: new Map(),
  landed: new Set(s.drops.filter((d) => s.t >= d.at).map((d) => d.id)),
  hour: hourOf(s),
  band: !!s.mission?.band?.length,
  next: 0,
  near: {},
});
const hourOf = (s: SeenWar) => ((s.t / Sim.RULES.daySeconds) % 1) * 24;
/** Hears one frame of the war, as `me` or, with null, as somebody who only watches. Takes in the events of `s.ev`, so call it once for each. */
function feed(
  s: SeenWar,
  me: PlayerId | null,
  { calm = false, dt = 0.016, cam = null, W = 1000, H = 700, speed = 1 }: Listening = {},
): void {
  if (ear?.s !== s) {
    ear = listen(s);
    mood.pulse = 0;
  }
  // From here on there is an ear, and it has a clock
  ear!.now = (ear!.now || 0) + dt;
  const place = (x: number | undefined, y: number | undefined) => {
    if (!cam || x === undefined) return { pan: 0, v: 1, far: 0 }; // quieter the further off screen, or the higher up you are
    const px = ((x - cam.x) * cam.z) / (W / 2);
    const py = ((y! - cam.y) * cam.z) / (H / 2);
    const far = Math.max(0, Math.abs(px) - 1, Math.abs(py) - 1);
    return { pan: px * 0.75, v: (0.45 + 0.55 * Math.min(1, cam.z)) / (1 + far * 2.2), far };
  };
  const ready = (name: NoiseName) => ear!.now! - (ear!.last[name] ?? -9) >= (HUSH[name] || 0);
  const noise: MakeNoise = (name, x, y, more: NoiseNotes<Noises[typeof name]> = {}) => {
    const at = { ...place(x, y), ...more };
    at.v *= more.loud || 1;
    if (at.v < 0.14 || !ready(name)) return;
    ear!.last[name] = ear!.now;
    play('fx', name, at);
  };
  const war = me !== null;
  const own = (o: PlayerId) => war && o === me;
  const near = (a: Spot, b: Spot) => place(b.x, b.y).v - place(a.x, a.y).v;
  let duels = 0;
  let mine = 0;
  const fights: Spot[] = [];
  const fallen: Spot[] = [];
  const hits: Spot[] = [];
  for (const e of s.ev) {
    if (e.k === 'duel') {
      const us = !war || e.a[0] === me || e.b[0] === me;
      duels += us ? 1 : 0.25;
      if (war && us) mine++;
      fights.push(e);
      continue;
    }
    if (!player.eng || !war) continue;
    if (e.k === 'die') fallen.push(e);
    else if (e.k === 'hit') hits.push(e);
    else if (e.k === 'break') noise('crumble', e.x, e.y);
    else if (e.k === 'spawn') {
      const b = s.structs.find((b) => b.id === e.id);
      if (b && own(b.o)) noise('recruit', b.x, b.y, { k: b.id });
    } else if (e.k === 'turn') noise('turn', e.x, e.y);
    else if (e.k === 'aim') {
      noise('falling', e.x, e.y, { k: Sim.RULES.strike.delay / (speed || 1), loud: 1.2 });
    } else if (e.k === 'boom') {
      noise('boom', e.x, e.y);
      play('accent', 'boom');
    } else if (e.k === 'final') play('accent', 'final');
    else if (e.k === 'spent') play('accent', 'spent');
    else if (e.k === 'haul') {
      noise('creak', e.x, e.y, { loud: 1.3 });
      if (own(e.o)) play('accent', 'send', 20);
      else if (own(e.was)) play('accent', 'robbed', '');
    } else if (e.k === 'drop' && e.kind === 'siege') play('accent', 'call');
    else if (e.k === 'open' && e.kind === 'siege') {
      noise('crack', e.x, e.y);
      if (Sim.ally(s, e.o, me)) play('accent', 'open', 'siege');
      else play('accent', 'besieged');
    } else if (e.k === 'drop') {
      play('accent', 'drop');
      noise('chute', e.x, e.y, { loud: 1.3 });
    } else if (e.k === 'open') {
      noise('crack', e.x, e.y);
      play('accent', own(e.o) ? 'open' : 'robbed', own(e.o) ? e.kind : own(e.from) ? 'turncoat' : '');
    } else if (e.k === 'crown') {
      if (own(e.o)) play('accent', 'crown');
      else if (own(e.was)) play('accent', 'uncrown');
      else if (e.o >= 0) play('accent', 'rival');
    } else if (e.k === 'stand') {
      if (own(e.o) && s.players[me!].alive) play('accent', e.on ? 'stand' : 'held');
    } else if (e.k === 'build') {
      own(e.o)
        ? play('accent', 'build', s.structs.find((b) => b.x === e.x && b.y === e.y)?.k)
        : noise('raised', e.x, e.y, { k: s.structs.find((b) => b.x === e.x && b.y === e.y)?.k });
    } else if (e.k === 'mend') play('accent', 'mend', e.n);
    else if (e.k === 'say') {
      if (e.who) play('accent', 'say', e.who);
    } else if (e.k === 'join') play('accent', 'held');
    else if (e.k === 'betray') play('accent', 'robbed', 'turncoat');
    else if (e.k === 'out') play('accent', 'out');
    else if (e.k === 'take') {
      if (e.b === 'base') play('accent', 'base');
      if (own(e.o)) play('accent', 'rise', e.b);
      else if (own(e.was)) play('accent', 'fall');
      if (e.prize && own(e.o)) play('accent', 'prize');
    }
  }
  // A melee is a few clashes from its nearest corners, spread over the half second between rolls
  if (player.eng && war) {
    for (const [list, name, most] of [
      [fights, 'clash', 4],
      [fallen, 'fallen', 2],
      [hits, 'chip', 3],
    ] as const) {
      if (list.length && ready(name)) {
        list.sort(near);
        const loud = Math.min(1.5, 0.75 + list.length * 0.05);
        for (let i = 0; i < Math.min(most, list.length); i++) {
          const e = list[i];
          const at = place(e.x, e.y);
          if (i) ear!.last[name] = -9;
          if (at.v > 0.2) noise(name, e.x, e.y, { loud, late: i * 0.09 + Math.random() * 0.06 });
        }
      }
    }
  }
  if (mine) for (let i = 0; i < Math.min(3, mine); i++) play('touch', 'dice', player.n + i);
  if (player.eng && war && !calm) watch(s, me, noise);
  if (ear!.now! >= ear!.next) {
    ear!.next = ear!.now! + 0.25;
    survey(s, me, cam, W, H);
  }
  const raid = war && s.structs.some((b) => b.o === me && b.capBy >= 0) ? 0.45 : 0;
  mood.pulse = Math.min(1, (mood.pulse || 0) * Math.exp(-dt / 2.4) + duels * 0.09);
  const want = Math.max(raid, mood.pulse);
  mood.heat += (want - mood.heat) * Math.min(1, dt * (want > mood.heat ? 2 : 0.5));
  mood.size = Math.min(1, s.troops.length / 260);
  mood.day = s.day;
  mood.calm = calm;
}
// Things that have no event of their own: dials filling, crates touching down, the time of day, a rival on the move
function watch(s: SeenWar, me: PlayerId, noise: MakeNoise) {
  const dial = (
    id: StructId | DropId,
    who: PlayerId,
    cap: number,
    parts: number,
    x: number,
    y: number,
    name: 'gaining' | 'prying',
  ) => {
    const was = ear!.dial.get(id);
    const k = who === me ? Math.floor(cap * parts) : -1;
    if (k !== was) {
      ear!.dial.set(id, k);
      if (k > 0 && k > (was ?? k)) noise(name, x, y, { k });
    }
  };
  for (const b of s.structs) {
    if (b.o === me && b.capBy >= 0) noise('alarm', b.x, b.y, { v: 1, far: 0 });
    dial(b.id, b.capBy, b.cap, 6, b.x, b.y, 'gaining');
  }
  for (const d of s.drops) {
    if (s.t < d.at) continue;
    if (!ear!.landed.has(d.id)) {
      ear!.landed.add(d.id);
      noise('land', d.x, d.y, { loud: d.k === 'siege' ? 2 : 1.3 });
      if (d.k === 'siege') noise('boom', d.x, d.y, { loud: 0.4 });
    }
    dial(d.id, d.mixed ? -1 : d.capBy, d.cap, 7, d.x, d.y, 'prying');
  }
  for (const d of s.drops) {
    if (d.k === 'wagon' && d.cap >= 1 && d.capBy >= 0 && !d.mixed && !d.bar) {
      noise('creak', d.x, d.y, { v: 0.6 });
    }
  }
  const h = hourOf(s);
  const band = !!s.mission?.band?.length;
  if (ear!.hour < Sim.RULES.evening && h >= Sim.RULES.evening) play('accent', 'dusk');
  ear!.hour = h;
  if (band !== ear!.band) {
    ear!.band = band;
    play('accent', band ? 'muster' : 'march');
  }
}
// Where the camera is, what is on the march there, and which set of pieces suits the war
function survey(s: SeenWar, me: PlayerId | null, cam: Listening['cam'], W: number, H: number) {
  const h = hourOf(s);
  const alive = s.players.reduce((n, p) => n + +p.alive, 0);
  const p: SeenWar['players'][number] | undefined = s.players[me!]; // undefined for somebody who only watches
  mood.night = Math.max(0, Math.min(1, h < 12 ? 1 - h / 1.5 : (h - Sim.RULES.evening) / 1.5));
  mood.air = me === null ? 0.5 : 1;
  mood.set =
    p?.stand && p.alive
      ? 'stand'
      : Campaign.isMissionWar(s)
        ? Campaign.tune(s) in SETS
          ? Campaign.tune(s)
          : 'war'
        : me !== null && s.players.length > 2 && alive === 2 && p!.alive
          ? 'last'
          : 'war';
  mood.march = mood.water = mood.wood = 0;
  if (!cam || me === null) return;
  const rx = W / 2 / cam.z;
  const ry = H / 2 / cam.z;
  const zoom = Math.min(1, cam.z);
  const reach = Math.min(rx, ry);
  let feet = 0;
  for (const t of s.troops) if (t.moving && Math.abs(t.x - cam.x) < rx && Math.abs(t.y - cam.y) < ry) feet++;
  mood.march = Math.min(1, feet / 45) * zoom;
  if (s.river.length || s.lakes.length || s.coast.length) {
    mood.water =
      Math.max(
        0,
        1 -
          (Sim.deep(s, cam.x, cam.y)
            ? 0
            : Math.min(Sim.riverDist(s, cam.x, cam.y), Sim.shoreDist(s, cam.x, cam.y))) /
            (reach + 60),
      ) * zoom;
  }
  for (const [x, y, r] of s.woods) {
    mood.wood = Math.max(
      mood.wood,
      zoom * (1 - (Math.sqrt((x - cam.x) ** 2 + (y - cam.y) ** 2) - r) / (reach + 60)),
    );
  }
  mood.wood = Math.max(0, Math.min(1, mood.wood));
}
if (globalThis.document) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) player.ctx?.suspend();
    else if (player.ctx) wake();
  });
} // never the first start: that needs a tap
/** All sound of the game. It has one set of ears and one orchestra, whatever war is on. */
export const Music = {
  /** Starts the sound, or starts it again. Only does something after a tap or key. */
  wake,
  /** Sound on, or off. */
  set,
  feed,
  engine,
  /** How often each sound has been heard. */
  counts,
  /** An answer in tune, on the next beat. */
  accent: <Name extends AccentName>(a: Name, k?: Accents[Name]) => play('accent', a, k),
  /** The player's own hand, at once. */
  touch: <Name extends TouchName>(a: Name, k?: Touches[Name]) => play('touch', a, k),
  /** Whether sound is running, as the browser says it, or `none` before the first tap. */
  get state(): AudioContextState | 'none' {
    return player.ctx ? player.ctx.state : 'none';
  },
  /** Steps of music played so far. */
  get steps(): number {
    return player.n;
  },
};
