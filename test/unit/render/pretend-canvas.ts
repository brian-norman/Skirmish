// A canvas that draws nothing and remembers what it was asked, and frames to draw on it.
import type { SeenWar } from '../../../src/seen.ts';
import { LIGHT_PALETTE } from '../../../src/render/palette.ts';
import { setStage } from '../../../src/render/stage.ts';
import type { Frame } from '../../../src/render/types.ts';

/** One thing a canvas was asked to do, with the colours it had by then. */
export interface CanvasCall {
  name: string;
  args: unknown[];
  strokeStyle: unknown;
  fillStyle: unknown;
}

/** A canvas context that keeps a list of all calls. Whatever is set on it stays set, as on a real one. */
export function pretendCanvas() {
  const calls: CanvasCall[] = [];
  const settings: Record<string, unknown> = { globalAlpha: 1 };
  const context = new Proxy(settings, {
    get: (_, name: string) => {
      if (name in settings) return settings[name];
      return (...args: unknown[]) => {
        calls.push({ name, args, strokeStyle: settings.strokeStyle, fillStyle: settings.fillStyle });
        return { width: 50 }; // what measureText answers, and nobody asks of the others
      };
    },
  }) as unknown as CanvasRenderingContext2D;
  return { g: context, calls, called: (name: string) => calls.filter((call) => call.name === name) };
}

/** A frame of player 0 on a screen of 800 by 600, with (500, 400) in the middle and a pixel to each map unit. */
export const frame = (changes: Partial<Frame> = {}): Frame => ({
  cam: { x: 500, y: 400, z: 1 },
  me: 0,
  now: 100,
  lerp: 1,
  night: false,
  calm: false,
  sel: new Set(),
  gather: null,
  ghost: null,
  pings: [],
  W: 800,
  H: 600,
  dpr: 1,
  ...changes,
});

/** What the layers of such a frame are given, and the canvas they draw on. */
export function pretendStage(war: SeenWar, changes: Partial<Frame> = {}) {
  const canvas = pretendCanvas();
  return { ...canvas, stage: setStage(canvas.g, war, frame(changes), LIGHT_PALETTE) };
}
