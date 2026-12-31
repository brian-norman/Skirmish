// Where the camera goes, in numbers: how far it may, what fits on the screen, and how it speeds up and slows down. Knows nothing of the page.
import type { Camera } from '../render/types.ts';
import type { Point } from '../sim/types.ts';
import type { Fling, Pinch } from './types.ts';

/** The size of the window, in pixels. */
interface Screen {
  readonly width: number;
  readonly height: number;
}
/** The size of the map. */
interface Land {
  readonly w: number;
  readonly h: number;
}

/** From a place on the screen to one on the map. */
export const placeOnMap = (camera: Camera, screen: Screen, x: number, y: number): Point => [
  (x - screen.width / 2) / camera.z + camera.x,
  (y - screen.height / 2) / camera.z + camera.y,
];

// ---- limits -----------------------------------------------------------------------------------

/** What stays free round the map when all of it is on the screen: this much of it, both sides together. */
export const ROOM_ROUND_MAP = 60;
/** A little further away than the whole map. */
const FURTHEST = 0.85;
const NEAREST = 2.6;

/** The zoom at which the whole map just fits the screen. */
export const zoomToWholeMap = (screen: Screen, land: Land) =>
  Math.min(screen.width / (land.w + ROOM_ROUND_MAP), screen.height / (land.h + ROOM_ROUND_MAP));

/** Never too near or too far, and with the middle of the screen always on the map. */
export const withinLimits = (camera: Camera, screen: Screen, land: Land): Camera => ({
  x: Math.max(0, Math.min(land.w, camera.x)),
  y: Math.max(0, Math.min(land.h, camera.y)),
  z: Math.max(zoomToWholeMap(screen, land) * FURTHEST, Math.min(NEAREST, camera.z)),
});

/** Zoomed so many times nearer, within the limits, with this place on the screen staying where it is. */
export function zoomedAround(
  camera: Camera,
  screen: Screen,
  land: Land,
  { x, y, times }: { x: number; y: number; times: number },
): Camera {
  const [mapX, mapY] = placeOnMap(camera, screen, x, y);
  const zoom = withinLimits({ ...camera, z: camera.z * times }, screen, land).z;
  const moved = {
    x: mapX - (x - screen.width / 2) / zoom,
    y: mapY - (y - screen.height / 2) / zoom,
    z: zoom,
  };
  return withinLimits(moved, screen, land);
}

// ---- what to show -----------------------------------------------------------------------------

/** On a screen with a shorter side of this many pixels, home is shown at zoom 1. */
const USUAL_SIDE = 760;
const HOME_NEAREST = 1.15;
const HOME_FURTHEST = 0.62;

/** The zoom for playing at home: near enough to play, but never further away than the whole map. */
export const zoomAtHome = (screen: Screen, land: Land) =>
  Math.max(
    zoomToWholeMap(screen, land),
    Math.min(HOME_NEAREST, Math.max(HOME_FURTHEST, Math.min(screen.width, screen.height) / USUAL_SIDE)),
  );

/** What is covered at each side of the screen, in pixels. */
interface Covered {
  left: number;
  top: number;
  bottom: number;
}

/** No nearer than this, however close together the places are. */
const NEAREST_TO_SHOW = 1.25;
/** Pixels to the left and right of the places, both together. */
const ROOM_ROUND_PLACES = 40;

/** The camera that has all these places in the part of the screen that is not covered. */
export function cameraToShow(places: Point[], screen: Screen, land: Land, covered: Covered): Camera {
  const xs = places.map((place) => place[0]);
  const ys = places.map((place) => place[1]);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  const zoom = Math.max(
    zoomToWholeMap(screen, land) * FURTHEST,
    Math.min(
      NEAREST_TO_SHOW,
      (screen.width - covered.left - ROOM_ROUND_PLACES) / (right - left),
      (screen.height - covered.top - covered.bottom) / (bottom - top),
    ),
  );
  return {
    z: zoom,
    x: (left + right) / 2 - covered.left / 2 / zoom,
    y: (top + bottom) / 2 + (covered.bottom - covered.top) / 2 / zoom,
  };
}

// ---- moving by itself -------------------------------------------------------------------------

/** Closer in zoom than this, a flight is only a move, and goes evenly. */
const SAME_ZOOM = 0.05;

/** Where the camera is on its way between two views. share: how much of the time has gone. */
export function flightAt(from: Camera, to: Camera, share: number): Camera {
  const eased = share * share * (3 - 2 * share);
  // An even zoom, and one spot on the screen stays put while the rest grows away from it
  const zoom = from.z * Math.pow(to.z / from.z, eased);
  const isMove = Math.abs(to.z / from.z - 1) < SAME_ZOOM;
  const left = isMove ? 1 - eased : (1 / zoom - 1 / to.z) / (1 / from.z - 1 / to.z);
  return { x: to.x + (from.x - to.x) * left, y: to.y + (from.y - to.y) * left, z: zoom };
}

/** How quickly things come to rest, a second. */
const FLING_SLOWS = 4.4;
const WHEEL_SLOWS = 16;
const GLIDE_SLOWS = 5;

/** The share of the way that is left which something slowing down goes in this time. */
const shareGone = (rate: number, seconds: number) => 1 - Math.exp(-seconds * rate);

/** How much of the zoom that is still to come from the mouse wheel comes now: a share. */
export const wheelShare = (seconds: number) => shareGone(WHEEL_SLOWS, seconds);

/** How much of the way that is left the camera glides now: a share. */
export const glideShare = (seconds: number) => shareGone(GLIDE_SLOWS, seconds);

/** Slower than this, in pixels a second, the map is let go of without a fling, and one that is under way ends. */
const SLOWEST_FLICK = 90;
const SLOWEST_FLING = 14;
/** And none is faster. */
const FASTEST_FLING = 3200;

/** The fling that a map keeps when it is let go of at this speed, or null when it was hardly moving. */
export function flingFrom(speed: Fling): Fling | null {
  const pixels = Math.hypot(speed.x, speed.y);
  if (pixels <= SLOWEST_FLICK) return null;
  const share = Math.min(1, FASTEST_FLING / pixels);
  return { x: speed.x * share, y: speed.y * share };
}

/** What is left of a fling after this time. */
export function slowedFling(fling: Fling, seconds: number): Fling {
  const share = Math.exp(-seconds * FLING_SLOWS);
  return { x: fling.x * share, y: fling.y * share };
}

/** Whether a fling is too slow to go on. */
export const isAtRest = (fling: Fling) => Math.hypot(fling.x, fling.y) < SLOWEST_FLING;

/** The shortest time between two moves of a finger that counts, in seconds, so that the speed never goes through the roof. */
const SHORTEST_MOVE = 0.004;
/** How much a second of moving counts against the speed until then. */
const SPEED_FOLLOWS = 18;

/** How fast a finger moves the map, evened out over its last moves. speed: until now. x, y: what it has just moved, in this many seconds. */
export function smoothedSpeed(speed: Fling, x: number, y: number, seconds: number): Fling {
  const time = Math.max(SHORTEST_MOVE, seconds);
  const share = Math.min(1, time * SPEED_FOLLOWS);
  return {
    x: speed.x * (1 - share) + (x / time) * share,
    y: speed.y * (1 - share) + (y / time) * share,
  };
}

// ---- two fingers ------------------------------------------------------------------------------

/** How far apart two fingers are on the screen, and the place between them. */
export const pinchOf = (a: { x: number; y: number }, b: { x: number; y: number }): Pinch => ({
  d: Math.hypot(a.x - b.x, a.y - b.y),
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

/** How many times nearer two fingers bring the map by moving apart. */
export const pinchZoom = (before: Pinch, after: Pinch) => after.d / (before.d || 1);
