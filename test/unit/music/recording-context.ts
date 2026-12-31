// An audio context that makes no sound, but writes down everything that is asked of it, in order and to the last digit. What a browser would
// play follows from nothing else, so two versions of the music that leave the same recording sound the same.
//
// It has the parts that the music uses (`Parts` in src/music/types.ts). Every part has a number, 0 for the way out to the speakers, and
// something that can change while it sounds goes by the number of its part and its name: '12.gain'.
import { createHash } from 'node:crypto';
import type { Parts } from '../../../src/music/types.ts';

/** One thing that was asked: what, of which part or parameter, and the rest as it was given. */
export type Entry = [call: string, target: string, ...values: (string | number | boolean)[]];

/** The way out to the speakers. */
export const DESTINATION = '0';

/** What a parameter can be told to do later. All are written down alike. */
type Automation =
  | 'setValueAtTime'
  | 'linearRampToValueAtTime'
  | 'exponentialRampToValueAtTime'
  | 'setTargetAtTime'
  | 'cancelScheduledValues';

/** Something about a part that can change while it sounds. The music tells these from plain settings by asking whether they are an `AudioParam`. */
export class RecordedParam {
  readonly name: string;
  private readonly entries: Entry[];
  private current: number;

  constructor(entries: Entry[], name: string, initial: number) {
    this.entries = entries;
    this.name = name;
    this.current = initial;
  }
  get value() {
    return this.current;
  }
  set value(value: number) {
    this.current = value;
    this.entries.push(['value', this.name, value]);
  }
  private automate(call: Automation, values: number[]) {
    this.entries.push([call, this.name, ...values]);
    return this;
  }
  setValueAtTime(...values: number[]) {
    return this.automate('setValueAtTime', values);
  }
  linearRampToValueAtTime(...values: number[]) {
    return this.automate('linearRampToValueAtTime', values);
  }
  exponentialRampToValueAtTime(...values: number[]) {
    return this.automate('exponentialRampToValueAtTime', values);
  }
  setTargetAtTime(...values: number[]) {
    return this.automate('setTargetAtTime', values);
  }
  cancelScheduledValues(...values: number[]) {
    return this.automate('cancelScheduledValues', values);
  }
}

/** A buffer of samples. */
export class RecordedBuffer {
  readonly numberOfChannels: number;
  readonly length: number;
  readonly sampleRate: number;
  private readonly channels: Float32Array[];

  constructor(channels: number, length: number, sampleRate: number) {
    this.numberOfChannels = channels;
    this.length = length;
    this.sampleRate = sampleRate;
    this.channels = Array.from({ length: channels }, () => new Float32Array(length));
  }
  getChannelData(channel: number) {
    return this.channels[channel];
  }
}

/** A few letters that stand for these samples. */
function fingerprint(...channels: Float32Array[]) {
  const hash = createHash('sha256');
  for (const samples of channels) hash.update(new Uint8Array(samples.buffer));
  return `samples ${hash.digest('hex').slice(0, 16)}`;
}

/** The parameters of each kind of part, with what they are before anybody sets them. */
const PARAMETERS: Record<keyof Parts, Record<string, number>> = {
  Gain: { gain: 1 },
  WaveShaper: {},
  DynamicsCompressor: { threshold: -24, knee: 30, ratio: 12, attack: 0.003, release: 0.25 },
  BiquadFilter: { frequency: 350, detune: 0, Q: 1, gain: 0 },
  Convolver: {},
  Delay: { delayTime: 0 },
  StereoPanner: { pan: 0 },
  Oscillator: { frequency: 440, detune: 0 },
  BufferSource: { playbackRate: 1, detune: 0 },
};

/** The plain settings of each kind of part. Whatever is written to one is written down. */
const SETTINGS: Record<keyof Parts, string[]> = {
  Gain: [],
  WaveShaper: ['curve', 'oversample'],
  DynamicsCompressor: [],
  BiquadFilter: ['type'],
  Convolver: ['buffer', 'normalize'],
  Delay: [],
  StereoPanner: [],
  Oscillator: ['type', 'onended'],
  BufferSource: ['buffer', 'loop', 'onended'],
};

/** A part of the audio graph. */
class RecordedNode {
  /** Its number. */
  readonly id: string;
  /** When it falls silent for good, on the clock of the context. */
  endsAt = Infinity;
  private readonly context: RecordingContext;

  constructor(context: RecordingContext, kind: keyof Parts | 'destination') {
    this.context = context;
    this.id = context.nextId();
    if (kind === 'destination') return;
    context.entries.push(['create', this.id, kind]);
    for (const [name, initial] of Object.entries(PARAMETERS[kind])) {
      const param = new RecordedParam(context.entries, `${this.id}.${name}`, initial);
      Object.defineProperty(this, name, { value: param }); // no other can be put in its place, as in a browser
    }
    for (const name of SETTINGS[kind]) this.addSetting(name);
  }
  private addSetting(name: string) {
    let current: unknown = null;
    Object.defineProperty(this, name, {
      get: () => current,
      set: (value: unknown) => {
        current = value;
        this.context.entries.push(['set', this.id, name, this.context.describe(value)]);
      },
    });
  }
  connect(to: RecordedNode | RecordedParam) {
    this.context.entries.push(['connect', this.id, to instanceof RecordedParam ? to.name : to.id]);
    return to;
  }
  disconnect() {
    this.context.entries.push(['disconnect', this.id]);
  }
  start(...values: number[]) {
    this.context.entries.push(['start', this.id, ...values]);
  }
  stop(at: number) {
    this.context.entries.push(['stop', this.id, at]);
    this.endsAt = at;
    this.context.playing.push(this);
  }
}

interface Options {
  /** How many samples a second. Fewer than a browser has are quicker to fill, and nothing but the noise depends on it. */
  sampleRate?: number;
  /** Whether it is running from the start. A browser waits for a tap. */
  state?: AudioContextState;
  /** What `resume` does: start it, fail, or throw at once. */
  onResume?: 'run' | 'reject' | 'throw';
}

/** The context. Give it to the music as `context.asAudioContext`. */
export class RecordingContext {
  /** All that was asked so far. Whoever has read it may empty it. */
  readonly entries: Entry[] = [];
  readonly sampleRate: number;
  readonly destination: RecordedNode;
  state: AudioContextState;
  /** What `resume` does from now on. */
  onResume: NonNullable<Options['onResume']>;
  /** How often anybody looked at the clock. */
  clockReads = 0;
  /** The sources that have a moment to stop, and have not come to it. */
  playing: RecordedNode[] = [];
  private now = 0;
  private nodesMade = 0;
  private readonly fingerprints = new Map<unknown, string>();

  constructor({ sampleRate = 8000, state = 'running', onResume = 'run' }: Options = {}) {
    this.sampleRate = sampleRate;
    this.state = state;
    this.onResume = onResume;
    this.destination = new RecordedNode(this, 'destination');
  }
  /** The same, as the compiler wants it. */
  get asAudioContext() {
    return this as unknown as AudioContext;
  }
  get currentTime() {
    this.clockReads++;
    return this.now;
  }
  nextId() {
    return String(this.nodesMade++);
  }
  /** A setting as text or a number. Samples are read when they are first used, and must not change afterwards. */
  describe(value: unknown): string | number | boolean {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
    if (typeof value === 'function') return 'function';
    let text = this.fingerprints.get(value);
    if (!text) {
      text = 'something else';
      if (value instanceof Float32Array) text = fingerprint(value);
      if (value instanceof RecordedBuffer) {
        text = fingerprint(
          ...Array.from({ length: value.numberOfChannels }, (_, i) => value.getChannelData(i)),
        );
      }
      this.fingerprints.set(value, text);
    }
    return text;
  }
  /** Lets time go by. Sources that come to their end say so, the first one first. A context that does not run stands still. */
  advance(seconds: number) {
    if (this.state !== 'running') return;
    this.now += seconds;
    const ended = this.playing.filter((node) => node.endsAt <= this.now);
    if (!ended.length) return;
    this.playing = this.playing.filter((node) => node.endsAt > this.now);
    ended.sort((a, b) => a.endsAt - b.endsAt);
    for (const node of ended) (node as unknown as { onended: (() => void) | null }).onended?.();
  }

  resume() {
    this.entries.push(['resume', 'context']);
    if (this.onResume === 'throw') throw new Error('No sound here');
    if (this.onResume === 'reject') return Promise.reject(new Error('No sound yet'));
    this.state = 'running';
    return Promise.resolve();
  }
  suspend() {
    this.entries.push(['suspend', 'context']);
    this.state = 'suspended';
    return Promise.resolve();
  }
  close() {
    this.entries.push(['close', 'context']);
    this.state = 'closed';
    return Promise.resolve();
  }

  createBuffer(channels: number, length: number, sampleRate: number) {
    this.entries.push(['createBuffer', 'context', channels, length, sampleRate]);
    return new RecordedBuffer(channels, length, sampleRate);
  }
  createGain() {
    return new RecordedNode(this, 'Gain');
  }
  createWaveShaper() {
    return new RecordedNode(this, 'WaveShaper');
  }
  createDynamicsCompressor() {
    return new RecordedNode(this, 'DynamicsCompressor');
  }
  createBiquadFilter() {
    return new RecordedNode(this, 'BiquadFilter');
  }
  createConvolver() {
    return new RecordedNode(this, 'Convolver');
  }
  createDelay() {
    return new RecordedNode(this, 'Delay');
  }
  createStereoPanner() {
    return new RecordedNode(this, 'StereoPanner');
  }
  createOscillator() {
    return new RecordedNode(this, 'Oscillator');
  }
  createBufferSource() {
    return new RecordedNode(this, 'BufferSource');
  }
}
