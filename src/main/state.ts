// What more than one part of the page needs to know, by concern. types.ts says what each field is.
import type { Camera, View } from '../render/types.ts';
import type { CameraMotion, Hand, Learning, Messages, Session, Viewport } from './types.ts';

/** The war on the screen. `toMenu` puts the first one into `state` before anything but `resize` needs it. */
export const session = {
  level: 'normal',
  demo: true,
  speed: 1,
  timeOwed: 0,
  mySeat: 0,
  online: null,
  warStats: null,
  endShown: false,
  endShownForAll: false,
} as Session;
export const viewport: Viewport = { width: 0, height: 0, pixelRatio: 1 };
export const camera: Camera = { x: 0, y: 0, z: 1 };
export const cameraMotion: CameraMotion = { glideTo: null, fling: null, wheelZoom: null, opening: null };
export const hand: Hand = {
  tool: null,
  press: null,
  fromTray: false,
  fingers: new Map(),
  pinch: null,
  panKeysDown: new Set(),
};
export const learning: Learning = { lesson: null, coach: null };
export const messages: Messages = { notes: [], untilLookedOver: null, hintSince: 0 };
/** What render.ts is told about how the player looks at the war. */
export const view: View = {
  cam: camera,
  sel: new Set(),
  pings: [],
  me: null,
  gather: null,
  ghost: null,
  night: false,
  lerp: 1,
  now: 0,
  calm: false,
};
