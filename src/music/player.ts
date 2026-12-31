// The orchestra of this page: starting it, keeping it a little ahead of the clock, and handing it what is to be heard.
//
// Browsers only allow sound after a tap or a key. The first of those makes the audio context, and each one after it wakes the context if it has gone
// to sleep.
import { createEngine } from './engine.ts';
import type {
  AccentName,
  Accents,
  Engine,
  Hearing,
  Mood,
  NoiseName,
  Noises,
  TouchName,
  Touches,
} from './types.ts';

/** How often the next steps are written down, in milliseconds. */
const WRITE_EVERY = 40;
/** How far ahead they are written, and how soon the music goes on after it fell behind, in seconds. */
const WRITE_AHEAD = 0.16;
const CATCH_UP = 0.06;
/** Seeds are whole numbers up to this one. */
const SEEDS = 1e9;

interface Orchestra {
  /** Null until the first tap or key. `engine` comes and goes with it. */
  context: AudioContext | null;
  engine: Engine | null;
  /** The player wants sound. */
  isWanted: boolean;
  /** The next step to play, and when it begins. */
  step: number;
  nextStepAt: number;
  /** What the score goes by. Whoever listens to the war keeps it up to date (listening.ts). */
  mood: Mood;
}

/** The orchestra of this page. There is only ever one. */
export const orchestra: Orchestra = {
  context: null,
  engine: null,
  isWanted: true,
  step: 0,
  nextStepAt: 0,
  mood: { size: 0, heat: 0, day: 0, calm: false },
};

/** How often each sound has been heard. */
export const counts: Record<string, number> = {};

const count = (name: string) => {
  counts[name] = (counts[name] || 0) + 1;
};

const isRunning = () => orchestra.context?.state === 'running';

/** An answer in tune, on the next step. It is kept for later while the context sleeps. */
export function playAccent<Name extends AccentName>(name: Name, detail?: Accents[Name]): void {
  if (!orchestra.engine || !orchestra.isWanted) return;
  count(name);
  orchestra.engine.accent(name, detail);
}

/** The player's own hand, at once. */
export function playTouch<Name extends TouchName>(name: Name, detail?: Touches[Name]): void {
  if (!orchestra.engine || !orchestra.isWanted || !isRunning()) return;
  count(name);
  orchestra.engine.touch(name, detail);
}

/** A noise from the map. */
export function playNoiseOf<Name extends NoiseName>(name: Name, how: Hearing<Noises[Name]>): void {
  if (!orchestra.engine || !orchestra.isWanted || !isRunning()) return;
  count(name);
  orchestra.engine.fx(name, how);
}

/** Writes down the steps of the next moment. After a pause it goes on from now, and does not hurry after what was missed. */
function writeAhead(): void {
  const { context, engine, isWanted, mood } = orchestra;
  if (!context || !engine || !isWanted || !isRunning()) return;
  if (orchestra.nextStepAt < context.currentTime) orchestra.nextStepAt = context.currentTime + CATCH_UP;
  while (orchestra.nextStepAt < context.currentTime + WRITE_AHEAD) {
    orchestra.nextStepAt += engine.step(orchestra.step++, orchestra.nextStepAt, mood);
  }
}

/** Asks the context to go on. A browser may refuse, at once or later, until there is another tap. */
function resume(context: AudioContext): void {
  try {
    context.resume()?.catch?.(() => {});
  } catch {}
}

/**
 * Tells an iPhone what the sound is for: without 'playback' one on silent plays nothing. TypeScript does not know audioSession, which only Safari has.
 * Elsewhere this throws, and is caught.
 */
function setAudioSession(type: 'playback' | 'auto'): void {
  try {
    (navigator as Navigator & { audioSession: { type: string } }).audioSession.type = type;
  } catch {}
}

/** Makes the audio context and all that plays on it. Leaves both null in a browser without any. */
function start(): void {
  const Context =
    globalThis.AudioContext ||
    (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return;
  try {
    orchestra.context = new Context();
    orchestra.engine = createEngine(orchestra.context, (Math.random() * SEEDS) | 0);
    setInterval(writeAhead, WRITE_EVERY);
  } catch {
    orchestra.context = null;
  }
}

/** Starts the sound, or starts it again. Only does something after a tap or key. */
export function wake(): void {
  if (!orchestra.isWanted || document.hidden) return;
  setAudioSession('playback');
  if (!orchestra.context) start();
  const { context } = orchestra;
  if (context && context.state !== 'running') resume(context);
}

/** Sound on, or off. */
export function setSound(isWanted: boolean): void {
  orchestra.isWanted = isWanted;
  if (isWanted) return wake();
  orchestra.context?.suspend();
  setAudioSession('auto');
}

// Nobody wants to hear a page they cannot see. Coming back to it is never the first start: that needs a tap.
if (globalThis.document) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) orchestra.context?.suspend();
    else if (orchestra.context) wake();
  });
}
