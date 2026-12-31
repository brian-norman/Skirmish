// Which part of the map is on the screen, and who decides: the player, the menu, a new war or the card. camera-maths.ts has the numbers.
import type { Point } from '../sim/types.ts';
import {
  ROOM_ROUND_MAP,
  cameraToShow,
  flightAt,
  placeOnMap,
  withinLimits,
  zoomAtHome,
  zoomToWholeMap,
  zoomedAround,
} from './camera-maths.ts';
import { $ } from './elements.ts';
import { camera, cameraMotion, hand, learning, session, view, viewport } from './state.ts';

/** From a place on the screen to one on the map, across. */
export const mapX = (x: number) => placeOnMap(camera, viewport, x, 0)[0];

/** And down. */
export const mapY = (y: number) => placeOnMap(camera, viewport, 0, y)[1];

/** The zoom at which the whole map just fits the window. */
export const zoomToFit = () => zoomToWholeMap(viewport, session.state);

/** Never too near or too far, and with the middle of the screen always on the map. */
export function keepCameraOnMap() {
  Object.assign(camera, withinLimits(camera, viewport, session.state));
}

/** After so many moves of the map while one card is up, the coach takes it that the learner knows how. */
const MOVES_TO_LEARN = 7;

/** The player has moved the map, so it no longer flies home by itself, and the coach takes note. */
export const playerMovedMap = () => {
  cameraMotion.opening = null;
  const { coach } = learning;
  if (!coach) return;
  coach.way++;
  if (coach.way > MOVES_TO_LEARN) coach.looked = true;
};

/** Zooms so many times nearer, with this place on the screen staying where it is. */
export function zoomAt(x: number, y: number, times: number) {
  cameraMotion.glideTo = cameraMotion.fling = null;
  playerMovedMap();
  Object.assign(camera, zoomedAround(camera, viewport, session.state, { x, y, times }));
}

/** More pixels of the canvas than this for one of the screen cannot be told apart, and only take time. */
const SHARPEST = 2;

/** Makes the canvas as large as the window, and shows the same part of the map in it. */
export function fitCanvasToWindow() {
  viewport.width = innerWidth;
  viewport.height = innerHeight;
  view.top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--st')) || 0;
  viewport.pixelRatio = Math.min(devicePixelRatio || 1, SHARPEST);
  $('map').width = viewport.width * viewport.pixelRatio;
  $('map').height = viewport.height * viewport.pixelRatio;
  if (!session.state) return; // the page is only just loading
  if (session.demo) showDemoBesideMenu();
  else if (cameraMotion.opening && !cameraMotion.opening.from) showWholeMap();
  else keepCameraOnMap();
}

/** On a screen up to this width the menu is at the bottom, and otherwise at the left. As in style.css. */
const NARROW_PX = 640;
/** The most room that the menu takes, in pixels and as a share of the screen. */
const MENU_WIDTH_PX = 430;
const MENU_WIDTH = 0.46;
const MENU_HEIGHT = 0.86;
/** On a narrow screen the live battle is no further away than this. */
const BATTLE_FURTHEST = 0.5;

/** Moves the camera so that the live battle, or the mission's map, is clear of the menu. */
export function showDemoBesideMenu() {
  const isNarrow = viewport.width <= NARROW_PX;
  const menuWidth = isNarrow ? 0 : Math.min(MENU_WIDTH_PX, viewport.width * MENU_WIDTH);
  const menuHeight = isNarrow ? Math.min(viewport.height * MENU_HEIGHT, heightOfMenu()) : 0;
  const { w, h } = session.state;
  if (session.state.mission) {
    // A map to look over before playing it: all of it, in the space that is left
    const top = view.top || 0;
    camera.z = Math.min(
      (viewport.width - menuWidth) / (w + ROOM_ROUND_MAP),
      (viewport.height - menuHeight - top) / (h + ROOM_ROUND_MAP),
    );
    camera.x = w / 2 - menuWidth / 2 / camera.z;
    camera.y = h / 2 + (menuHeight - top) / 2 / camera.z;
    return;
  }
  camera.z = isNarrow
    ? Math.max(BATTLE_FURTHEST, (viewport.height - menuHeight) / h)
    : Math.max((viewport.width - menuWidth) / w, viewport.height / h);
  camera.x = w / 2 - menuWidth / 2 / camera.z;
  camera.y = h / 2 + menuHeight / 2 / camera.z;
}

/** Of the page of the menu that is up. The others have no height. */
const heightOfMenu = () =>
  $('menu').offsetHeight ||
  $('friends').offsetHeight ||
  $('rules').offsetHeight ||
  $('campaign').offsetHeight;

/** Moves the camera so that all of the map is on the screen. */
export function showWholeMap() {
  camera.z = zoomToFit();
  camera.x = session.state.w / 2;
  camera.y = session.state.h / 2;
  keepCameraOnMap();
}

/** How long the flight home takes, and how long an order puts it off, in seconds. */
const FLIGHT_SECONDS = 1.5;
const PUT_OFF_SECONDS = 0.8;

/** Whether the player is doing something on the map, or about to. */
const isHandBusy = () => hand.press || hand.pinch || hand.tool || view.ghost || view.sel.size;

/** Goes from the whole map to our base, a little every frame. Only while there is an `opening`. */
export function flyHome(seconds: number) {
  const { opening } = cameraMotion;
  if (!opening) return;
  if (isHandBusy()) {
    cameraMotion.opening = { till: Math.max(opening.till, view.now + PUT_OFF_SECONDS), from: null, at: 0 };
    return;
  }
  if (view.now < opening.till) return;
  opening.from ||= { ...camera };
  opening.at = view.calm ? 1 : Math.min(1, opening.at + seconds / FLIGHT_SECONDS);
  centreOnHome();
  if (opening.at === 1) cameraMotion.opening = null;
  else Object.assign(camera, flightAt(opening.from, { ...camera }, opening.at));
}

/** Moves the camera to our base, near enough to play. */
export function centreOnHome() {
  const base = session.state.structs.find((struct) => struct.k === 'base' && struct.o === session.mySeat);
  camera.z = zoomAtHome(viewport, session.state);
  if (base) {
    camera.x = base.x;
    camera.y = base.y;
  }
  keepCameraOnMap();
}

/** Forgets whatever was moving it. */
export function stopCamera() {
  cameraMotion.opening = null;
  cameraMotion.fling = cameraMotion.wheelZoom = null;
  cameraMotion.glideTo = null;
}

/** The height up to which a phone counts as lying on its side, in pixels. As in style.css. */
const LYING_PX = 480;

/** The room the card takes at the left, on a phone on its side. 0 on any other screen. */
export const cardRoomAtSide = () =>
  viewport.height <= LYING_PX && viewport.width > viewport.height
    ? Math.min(290, viewport.width * 0.36) + 24
    : 0;

/** Has the camera glide to where all these places are in the space between the clock and the card. */
export function glideToShow(places: Point[]) {
  const left = cardRoomAtSide();
  cameraMotion.glideTo = cameraToShow(places, viewport, session.state, {
    left,
    top: left ? 24 : Math.min(152, viewport.height * 0.2),
    bottom: Math.min(288, viewport.height * 0.45),
  });
}

/** Asks whether to leave out what only moves for show, and follows the size of the window. */
export function wireCamera() {
  view.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  addEventListener('resize', fitCanvasToWindow);
}
