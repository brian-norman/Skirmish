// The part of frames.ts that runs in the page. Playwright sends the function there as text, so it can use nothing from outside itself but what
// the page has, `Sim` and `__game` among it (src/debug.ts).
import type { State } from '../../../src/sim/types.ts';

declare global {
  interface Window {
    /** The browser's own requestAnimationFrame. */
    realFrame?: typeof requestAnimationFrame;
    /** The next frame of the game, which it has asked for. */
    nextFrame: FrameRequestCallback;
  }
}

/** What the camera does. */
export type Motion = 'still' | 'pan' | 'zoom';
interface Scene {
  /** The war, in JSON. */
  war: string;
  motion: Motion;
  hour: number;
  frames: number;
}

/** Shows a war at some hour and draws this many frames of it. Returns how long each took in milliseconds, the shortest first. */
export async function measureFrames({ war, motion, hour, frames }: Scene): Promise<number[]> {
  /** Frames at the start that do not count, while the ground is painted. */
  const WARM_UP = 20;
  const s: State = Sim.fit(JSON.parse(war));
  const day = Math.floor(s.t / Sim.RULES.daySeconds);
  s.t = (day + hour / 24) * Sim.RULES.daySeconds;
  s.day = day;

  const realFrame = (self.realFrame ||= self.requestAnimationFrame.bind(self));
  // From here on we say when a frame is due.
  self.requestAnimationFrame = (callback) => {
    self.nextFrame = callback;
    return 0;
  };
  const frameOfBrowser = () => new Promise((resolve) => realFrame(resolve));
  await frameOfBrowser();
  await frameOfBrowser();

  __game.begin(s, 'normal');
  const g = document.querySelector<HTMLCanvasElement>('#map')!.getContext('2d')!; // the game draws on it
  const base = s.structs.find((struct) => struct.k === 'base')!; // nobody is out without the war being over
  const wholeMap = Math.min(innerWidth / (s.w + 60), innerHeight / (s.h + 60));
  const close = Math.min(1.15, Math.max(0.62, Math.min(innerWidth, innerHeight) / 760));

  const aim = (progress: number) => {
    const { cam } = __game;
    cam.z = close;
    cam.x = s.w / 2;
    cam.y = s.h / 2;
    if (motion === 'zoom') {
      cam.z = wholeMap * Math.pow(close / wholeMap, 0.5 - 0.5 * Math.cos(progress * Math.PI * 2));
    } else if (motion === 'pan') {
      cam.x = s.w * (0.2 + 0.6 * progress);
    } else {
      cam.x = base.x;
      cam.y = base.y;
    }
  };

  const times: number[] = [];
  for (let i = -WARM_UP; i < frames; i++) {
    aim(Math.max(0, i) / frames);
    const began = performance.now();
    self.nextFrame(began);
    // Asking for a pixel waits until all are drawn.
    g.getImageData(0, 0, 1, 1);
    if (i >= 0) times.push(performance.now() - began);
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
  return times.sort((a, b) => a - b);
}
