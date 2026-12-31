// Renders music and sounds without playing them, and measures what comes out. All of it runs in the page: music.test.ts installs it there.
import type { Mood, NoiseName, TouchName, AccentName } from '../../../src/music/types.ts';

// What to render: the state of the war as the score wants it, and more for the tests.
export interface Scene extends Partial<Mood> {
  // Every accent in turn, one each 24 steps.
  accents?: boolean;
  // A single accent, at this step (64 if missing) and with this detail.
  only?: AccentName;
  at?: number;
  detail?: number | string;
  // Only what that accent adds to the music.
  alone?: boolean;
  // A day of the war lasts so many seconds.
  days?: number;
}
// A sound by itself, without any music.
export interface Single {
  touch?: TouchName;
  fx?: NoiseName;
}
export type Rendered = Scene | Single;

// The left and the right channel.
export interface Samples {
  left: Float32Array;
  right: Float32Array;
}
// Volumes are shares of the loudest there can be, unless they are in dB.
export interface Reading {
  peak: number;
  // Loudness of the whole, and of its loudest tenth of a second, in dB.
  loudness: number;
  loudest: number;
  // How far the middle of the wave is from 0.
  offset: number;
  // How many samples are no number, and how many are cut off at the top.
  bad: number;
  clipped: number;
  // How different the two channels are.
  width: number;
  // The longest silence, in seconds.
  silence: number;
  // How long rendering took, in ms.
  took: number;
  // The pieces that were heard.
  songs: string[];
  // The samples as base64, 16 bits each and left and right in turn. Empty unless asked for.
  pcm: string;
}
export type Measure = (what: Rendered, seconds: number, withSamples?: boolean) => Promise<Reading>;

// The samples of what was rendered, and the pieces that were heard in it.
export type Render = (what: Rendered, seconds: number) => Promise<{ samples: Samples; songs: string[] }>;

// Goes first, as measuring needs it.
export function installRender() {
  const RATE = 44100;
  type Engine = ReturnType<typeof Music.engine>;
  const isSingle = (what: Rendered): what is Single => 'touch' in what || 'fx' in what;

  function playSingle(engine: Engine, { touch, fx }: Single) {
    if (touch) engine.touch(touch, 3);
    if (fx) engine.fx(fx, { k: fx === 'falling' ? 1.9 : 3 });
  }

  // Writes the score of a scene a second ahead, as in the live game.
  function playScene(context: OfflineAudioContext, engine: Engine, scene: Scene, seconds: number) {
    const mood: Mood & Scene = { size: 0, heat: 0, day: 0, ...scene };
    const accents = engine.names.accent as AccentName[];
    const songs = new Set<string>();
    let steps = 0;
    let time = 0.05;
    let answered = 0;
    const writeUntil = (until: number) => {
      while (time < Math.min(until, seconds - 1)) {
        if (mood.accents && steps % 24 === 0) {
          engine.accent(accents[answered % accents.length]);
          answered += 1;
        }
        // The tests give each accent a detail of the kind it takes, which the types cannot see through the list of names.
        if (mood.only && steps === (mood.at ?? 64)) engine.accent(mood.only, mood.detail as undefined);
        if (mood.days) mood.day = Math.floor(time / mood.days);
        time += engine.step(steps, time, mood);
        steps += 1;
        if (engine.song) songs.add(engine.song);
      }
    };
    writeUntil(1.2);
    for (let second = 1; second < seconds; second++) {
      void context.suspend(second).then(() => {
        writeUntil(second + 1.2);
        return context.resume();
      });
    }
    return songs;
  }

  self.render = async (what, seconds) => {
    const context = new OfflineAudioContext(2, seconds * RATE, RATE);
    const engine = Music.engine(context, 11);
    let songs = new Set<string>();
    if (isSingle(what)) playSingle(engine, what);
    else songs = playScene(context, engine, what, seconds);
    const sound = await context.startRendering();
    const samples: Samples = { left: sound.getChannelData(0), right: sound.getChannelData(1) };
    return { samples, songs: [...songs] };
  };
}

export function installMeasure() {
  // Written again, as what runs in the page can only use what is inside it.
  const isSingle = (what: Rendered): what is Single => 'touch' in what || 'fx' in what;
  const inDecibels = (volume: number) => 20 * Math.log10(volume || 1e-9);

  // Takes the music away, which is the same for every accent, so it is rendered once.
  async function takeMusicAway({ left, right }: Samples, scene: Scene, seconds: number) {
    self.withoutAccent ??= self.render({ ...scene, only: undefined }, seconds).then(({ samples }) => samples);
    const music = await self.withoutAccent;
    for (let i = 0; i < left.length; i++) {
      left[i] -= music.left[i];
      right[i] -= music.right[i];
    }
  }

  function measureAll({ left, right }: Samples) {
    let peak = 0;
    let squares = 0;
    let sum = 0;
    let bad = 0;
    let clipped = 0;
    let differences = 0;
    for (let i = 0; i < left.length; i++) {
      const a = left[i];
      const b = right[i];
      if (!Number.isFinite(a + b)) bad += 1;
      if (Math.abs(a) > 0.99) clipped += 1;
      peak = Math.max(peak, Math.abs(a), Math.abs(b));
      squares += (a * a + b * b) / 2;
      sum += a;
      differences += (a - b) ** 2;
    }
    const n = left.length;
    return {
      peak,
      bad,
      clipped,
      loudness: inDecibels(Math.sqrt(squares / n)),
      offset: sum / n,
      width: Math.sqrt(differences / n),
    };
  }

  // Goes through it by the tenth of a second, without the last `leftOut` seconds.
  function measureTenths({ left, right }: Samples, leftOut: number) {
    const tenth = 4410;
    const end = left.length - leftOut * tenth * 10;
    let loudest = 0;
    let longest = 0;
    let silent = 0;
    for (let start = 0; start + tenth < end; start += tenth) {
      let squares = 0;
      for (let i = start; i < start + tenth; i++) squares += left[i] ** 2 + right[i] ** 2;
      const loudness = Math.sqrt(squares / tenth / 2);
      loudest = Math.max(loudest, loudness);
      silent = loudness < 0.0015 ? silent + 1 : 0;
      longest = Math.max(longest, silent);
    }
    return { loudest: inDecibels(loudest), silence: longest / 10 };
  }

  function asText({ left, right }: Samples) {
    const both = new Int16Array(left.length * 2);
    for (let i = 0; i < left.length; i++) {
      both[2 * i] = left[i] * 32767;
      both[2 * i + 1] = right[i] * 32767;
    }
    const bytes = new Uint8Array(both.buffer);
    const most = 32768;
    let text = '';
    for (let i = 0; i < bytes.length; i += most) text += String.fromCharCode(...bytes.subarray(i, i + most));
    return btoa(text);
  }

  self.measure = async (what, seconds, withSamples = false) => {
    const began = performance.now();
    const { samples, songs } = await self.render(what, seconds);
    if (!isSingle(what) && what.alone) await takeMusicAway(samples, what, seconds);
    // No score is written for the last second of a scene.
    const leftOut = isSingle(what) ? 0 : 1;
    return {
      ...measureAll(samples),
      ...measureTenths(samples, leftOut),
      took: performance.now() - began,
      songs,
      pcm: withSamples ? asText(samples) : '',
    };
  };
}
