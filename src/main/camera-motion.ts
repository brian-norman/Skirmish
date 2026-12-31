// The camera moves by itself: what is left of a fling, the wheel, the keys that are down and a glide. Every frame.
import { glideShare, isAtRest, slowedFling, wheelShare } from './camera-maths.ts';
import { keepCameraOnMap, playerMovedMap, zoomAt } from './camera.ts';
import { $ } from './elements.ts';
import { camera, cameraMotion, hand, view } from './state.ts';

/** The map keeps some speed when it is let go of, until that is used up or it comes to the edge. */
export function moveByFling(seconds: number) {
  const { fling } = cameraMotion;
  if (!fling) return;
  camera.x -= (fling.x * seconds) / camera.z;
  camera.y -= (fling.y * seconds) / camera.z;
  const slowed = slowedFling(fling, seconds);
  const { x, y } = camera;
  keepCameraOnMap();
  if (camera.x !== x) slowed.x = 0;
  if (camera.y !== y) slowed.y = 0;
  cameraMotion.fling = isAtRest(slowed) ? null : slowed;
}

/** With less zoom than this still to come, the wheel has done its work. */
const WHEEL_AT_REST = 0.002;

/** The mouse wheel zooms in smoothly. */
export function zoomByWheel(seconds: number) {
  const { wheelZoom } = cameraMotion;
  if (!wheelZoom) return;
  const zoom = wheelZoom.k * wheelShare(seconds);
  zoomAt(wheelZoom.x, wheelZoom.y, Math.exp(zoom));
  wheelZoom.k -= zoom;
  if (Math.abs(wheelZoom.k) < WHEEL_AT_REST) cameraMotion.wheelZoom = null;
}

/** Keys that move the map stop whatever else was moving it. With the morning cards or the end on the screen they are let go of. */
export function takeOverWithKeys() {
  if (!$('dawn').hidden || !$('end').hidden) hand.panKeysDown.clear();
  if (!hand.panKeysDown.size) return;
  cameraMotion.glideTo = cameraMotion.fling = null;
  playerMovedMap();
}

/** How fast the keys move the map, in pixels a second. */
const KEY_SPEED = 700;

/** Moves the map for the keys that are down. */
export function moveByKeys(seconds: number) {
  const keys = hand.panKeysDown;
  if (!keys.size) return;
  const step = (KEY_SPEED * seconds) / camera.z;
  if (keys.has('w') || keys.has('arrowup')) camera.y -= step;
  if (keys.has('a') || keys.has('arrowleft')) camera.x -= step;
  if (keys.has('s') || keys.has('arrowdown')) camera.y += step;
  if (keys.has('d') || keys.has('arrowright')) camera.x += step;
  keepCameraOnMap();
}

/** A glide is over when what is left of it is less than this: across and down together in map units, and in zoom. */
const GLIDE_AT_REST = { way: 1, zoom: 0.004 };

/** Goes on to where the camera glides to, or is there at once with reduced motion. */
export function glide(seconds: number) {
  const { glideTo } = cameraMotion;
  if (!glideTo) return;
  const share = view.calm ? 1 : glideShare(seconds);
  camera.x += (glideTo.x - camera.x) * share;
  camera.y += (glideTo.y - camera.y) * share;
  camera.z += (glideTo.z - camera.z) * share;
  const way = Math.abs(glideTo.x - camera.x) + Math.abs(glideTo.y - camera.y);
  const zoom = Math.abs(glideTo.z - camera.z);
  if (way < GLIDE_AT_REST.way && zoom < GLIDE_AT_REST.zoom) cameraMotion.glideTo = null;
}
