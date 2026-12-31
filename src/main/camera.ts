// Which part of the map is on the screen: from the screen to the map, and the ways the camera moves.
import type { Point } from '../sim/types.ts';
import { $ } from './elements.ts';
import { camera, cameraMotion, hand, learning, session, view, viewport } from './state.ts';

/** From a place on the screen to one on the map, across. */
export const mapX = (x: number) => (x - viewport.width / 2) / camera.z + camera.x;

/** And down. */
export const mapY = (y: number) => (y - viewport.height / 2) / camera.z + camera.y;

/** The zoom at which the whole map just fits the window. */
export const zoomToFit = () =>
  Math.min(viewport.width / (session.state.w + 60), viewport.height / (session.state.h + 60));

/** Never too near or too far, and with the middle of the screen always on the map. */
export function keepCameraOnMap() {
  camera.z = Math.max(zoomToFit() * 0.85, Math.min(2.6, camera.z));
  camera.x = Math.max(0, Math.min(session.state.w, camera.x));
  camera.y = Math.max(0, Math.min(session.state.h, camera.y));
}

/** The player has moved the map, so it no longer flies home by itself, and the coach takes note. */
export const playerMovedMap = () => {
  cameraMotion.opening = null;
  if (learning.coach && ++learning.coach.way > 7) learning.coach.looked = true;
};

/** Zooms by `k` times, with this place on the screen staying where it is. */
export function zoomAt(x: number, y: number, k: number) {
  cameraMotion.glideTo = cameraMotion.fling = null;
  playerMovedMap();
  const a = mapX(x);
  const b = mapY(y);
  camera.z *= k;
  keepCameraOnMap();
  camera.x = a - (x - viewport.width / 2) / camera.z;
  camera.y = b - (y - viewport.height / 2) / camera.z;
  keepCameraOnMap();
}

/** Makes the canvas as large as the window, and shows the same part of the map in it. */
export function fitCanvasToWindow() {
  viewport.width = innerWidth;
  viewport.height = innerHeight;
  view.top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--st')) || 0;
  viewport.pixelRatio = Math.min(devicePixelRatio || 1, 2);
  $('map').width = viewport.width * viewport.pixelRatio;
  $('map').height = viewport.height * viewport.pixelRatio;
  if (session.state) {
    session.demo
      ? showDemoBesideMenu()
      : cameraMotion.opening && !cameraMotion.opening.from
        ? showWholeMap()
        : keepCameraOnMap();
  }
}

/** Moves the camera so that the live battle, or the mission's map, is clear of the menu. */
export function showDemoBesideMenu() {
  // keep the live battle, or the mission's map, clear of the menu panel
  const tall = viewport.width <= 640;
  const mw = tall ? 0 : Math.min(430, viewport.width * 0.46);
  const mh = tall
    ? Math.min(
        viewport.height * 0.86,
        $('menu').offsetHeight ||
          $('friends').offsetHeight ||
          $('rules').offsetHeight ||
          $('campaign').offsetHeight,
      )
    : 0;
  if (session.state.mission) {
    // a map to look over before playing it: all of it, in the space that is left
    const top = view.top || 0;
    camera.z = Math.min(
      (viewport.width - mw) / (session.state.w + 60),
      (viewport.height - mh - top) / (session.state.h + 60),
    );
    camera.x = session.state.w / 2 - mw / 2 / camera.z;
    camera.y = session.state.h / 2 + (mh - top) / 2 / camera.z;
    return;
  }
  camera.z = tall
    ? Math.max(0.5, (viewport.height - mh) / session.state.h)
    : Math.max((viewport.width - mw) / session.state.w, viewport.height / session.state.h);
  camera.x = session.state.w / 2 - mw / 2 / camera.z;
  camera.y = session.state.h / 2 + mh / 2 / camera.z;
}

/** Moves the camera so that all of the map is on the screen. */
export function showWholeMap() {
  camera.z = zoomToFit();
  camera.x = session.state.w / 2;
  camera.y = session.state.h / 2;
  keepCameraOnMap();
}

/** Goes from the whole map to our base, a little every frame. Only while there is an `opening`. */
export function flyHome(dt: number) {
  // only while there is an `opening`
  if (hand.press || hand.pinch || hand.tool || view.ghost || view.sel.size) {
    cameraMotion.opening = { till: Math.max(cameraMotion.opening!.till, view.now + 0.8), from: null, at: 0 };
    return;
  }
  if (view.now < cameraMotion.opening!.till) return;
  const a = (cameraMotion.opening!.from ||= { ...camera });
  cameraMotion.opening!.at = view.calm ? 1 : Math.min(1, cameraMotion.opening!.at + dt / 1.5);
  centreOnHome();
  const b = { ...camera };
  const k = cameraMotion.opening!.at * cameraMotion.opening!.at * (3 - 2 * cameraMotion.opening!.at);
  if (cameraMotion.opening!.at === 1) {
    cameraMotion.opening = null;
    return;
  }
  camera.z = a.z * Math.pow(b.z / a.z, k); // an even zoom, and one spot on the screen stays put while the rest grows away from it
  const left = Math.abs(b.z / a.z - 1) < 0.05 ? 1 - k : (1 / camera.z - 1 / b.z) / (1 / a.z - 1 / b.z);
  camera.x = b.x + (a.x - b.x) * left;
  camera.y = b.y + (a.y - b.y) * left;
}

/** Moves the camera to our base, near enough to play. */
export function centreOnHome() {
  const b = session.state.structs.find((b) => b.k === 'base' && b.o === session.mySeat);
  camera.z = Math.max(
    zoomToFit(),
    Math.min(1.15, Math.max(0.62, Math.min(viewport.width, viewport.height) / 760)),
  );
  if (b) {
    camera.x = b.x;
    camera.y = b.y;
  }
  keepCameraOnMap();
}

/** Forgets whatever was moving it. */
export function stopCamera() {
  cameraMotion.opening = null;
  cameraMotion.fling = cameraMotion.wheelZoom = null;
  cameraMotion.glideTo = null;
}

/** The room the card takes at the left, on a phone on its side. 0 on any other screen. */
export const cardRoomAtSide = () =>
  viewport.height <= 480 && viewport.width > viewport.height ? Math.min(290, viewport.width * 0.36) + 24 : 0;

/** Has the camera glide to where all these points are in the space between the clock and the card. */
export function glideToShow(pts: Point[]) {
  // fit these points into the space between the clock and the tutorial card
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const side = cardRoomAtSide();
  const top = side ? 24 : Math.min(152, viewport.height * 0.2);
  const bot = Math.min(288, viewport.height * 0.45);
  const z = Math.max(
    zoomToFit() * 0.85,
    Math.min(1.25, (viewport.width - side - 40) / (x1 - x0), (viewport.height - top - bot) / (y1 - y0)),
  );
  cameraMotion.glideTo = { z, x: (x0 + x1) / 2 - side / 2 / z, y: (y0 + y1) / 2 + (bot - top) / 2 / z };
}

/** Asks whether to leave out what only moves for show, and follows the size of the window. */
export function wireCamera() {
  view.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  addEventListener('resize', fitCanvasToWindow);
}
