// What more than one part of the page needs to know, by concern. types.ts says what each field is.
import type { Camera, View } from '../render/types.ts';
import type { CameraMotion, Hand, Learning, Messages, Session, Viewport } from './types.ts';

/** The war on the screen. `returnToMenu` puts the first one into `state` before anything but `fitCanvasToWindow` needs it. */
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

/** The window. */
export const viewport: Viewport = { width: 0, height: 0, pixelRatio: 1 };

/** Which part of the map is on the screen. The same object for as long as the page is open. */
export const camera: Camera = { x: 0, y: 0, z: 1 };

/** What moves the camera besides a finger. */
export const cameraMotion: CameraMotion = { glideTo: null, fling: null, wheelZoom: null, opening: null };

/** What the player is doing on the map. */
export const hand: Hand = {
  tool: null,
  press: null,
  fromTray: false,
  fingers: new Map(),
  pinch: null,
  panKeysDown: new Set(),
};

/** The first war or the practice map, while one is played. */
export const learning: Learning = { lesson: null, coach: null };

/** What is waiting to be told. */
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
