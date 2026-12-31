// The parts of a browser that the music uses (src/music/player.ts), pretended, with an audio context that writes down what it is asked.
import { vi } from 'vitest';
import { RecordedParam, RecordingContext } from './recording-context.ts';

interface PageOptions {
  /** Whether a context may sound from the start. A browser that has seen no tap makes one that sleeps. */
  state?: AudioContextState;
  onResume?: RecordingContext['onResume'];
  hidden?: boolean;
  /** This browser has no audio at all. */
  isDeaf?: boolean;
}

/** Puts a page there. `vi.unstubAllGlobals` takes it away. */
export function pretendPage({
  state = 'running',
  onResume,
  hidden = false,
  isDeaf = false,
}: PageOptions = {}) {
  const contexts: RecordingContext[] = [];
  const timers: (() => void)[] = [];
  const onVisibility: (() => void)[] = [];
  const audioSession = { type: 'auto' };
  const document = {
    hidden,
    addEventListener: (_: string, listener: () => void) => void onVisibility.push(listener),
  };
  // A constructor may give another object than its own, which `new` then answers with
  const AudioContext = function () {
    const context = new RecordingContext({ state, onResume });
    contexts.push(context);
    return context;
  };
  vi.stubGlobal('AudioParam', RecordedParam);
  vi.stubGlobal('document', document);
  vi.stubGlobal('navigator', { audioSession });
  vi.stubGlobal('AudioContext', isDeaf ? undefined : AudioContext);
  vi.stubGlobal('setInterval', (timer: () => void) => timers.push(timer));

  return {
    contexts,
    audioSession,
    /** Lets so many seconds go by, with every timer called as often as a browser does. */
    pass(seconds: number) {
      for (let gone = 0; gone < seconds; gone += 0.04) {
        for (const context of contexts) context.advance(0.04);
        for (const timer of timers) timer();
      }
    },
    /** Looks at another page, or comes back to this one. */
    show(isShown: boolean) {
      document.hidden = !isShown;
      for (const listener of onVisibility) listener();
    },
  };
}

/** The music as a page that was just opened has it. */
export async function freshMusic() {
  vi.resetModules();
  const { Music } = await import('../../../src/music.ts');
  return Music;
}
