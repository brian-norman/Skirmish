// The map under a finger or a mouse: hold to gather, tap to send, drag to pan, pinch or wheel to zoom.
import { Music } from '../music.ts';
import * as Lesson from '../tutorial.ts';
import { placePiece, showGhost } from './building.ts';
import { flingFrom, pinchOf, pinchZoom, smoothedSpeed } from './camera-maths.ts';
import { keepCameraOnMap, playerMovedMap, zoomAt } from './camera.ts';
import { isMapFrozen } from './commands.ts';
import { $ } from './elements.ts';
import { forgetFinger } from './empty-hand.ts';
import { buzz } from './haptics.ts';
import { noteSlip } from './lesson-card.ts';
import { showNews } from './news.ts';
import { toggleRules } from './rules-page.ts';
import { clearSelection, sendTroops, pickUpTroops, troopsUnderFinger } from './selection.ts';
import { camera, cameraMotion, hand, learning, session, view } from './state.ts';
import { finishTip } from './tips.ts';
import type { MapPress, Pinch } from './types.ts';
import { extendLine, previewWall, layWalls, startLine } from './walls.ts';

/** Which button of the mouse it is, as `PointerEvent.button` says it. A finger is 0. */
const MIDDLE_BUTTON = 1;
const RIGHT_BUTTON = 2;

/** Pixels that a finger or a mouse moves before it drags the map. Until then it is still a tap. */
const DRAG_PX = { finger: 11, mouse: 6 };

/** A finger that stops for longer than this before it lets go of the map does not fling it, in seconds. */
const FLICK_SECONDS = 0.07;
/** How long the first move of the map is taken to have lasted, in seconds: about a frame. */
const FIRST_MOVE_SECONDS = 0.016;

/** How much a wheel zooms for each pixel or line that it scrolls. Browsers say that ctrl is down when two fingers pinch on a touchpad. */
const WHEEL_ZOOM = { pixel: 0.0016, line: 0.05, pinch: 0.01 };

/** How long the hand feels a button, in milliseconds. */
const BUTTON_BUZZ = 6;

/** The place of `TIPS` that is done by gathering troops. */
const TIP_GATHER = 0;

/** The page's clock. */
const seconds = () => performance.now() / 1000;

/** A finger or button that has just come down here. */
const newPress = (x: number, y: number, mode: MapPress['mode'], touch: boolean): MapPress => ({
  x,
  y,
  sx: x,
  sy: y,
  t: seconds(),
  mode,
  touch,
});

// ---- down ------------------------------------------------------------------------------------------

/** What a button does that comes down on the map. */
function modeOf(button: number): MapPress['mode'] {
  if (button === MIDDLE_BUTTON) return 'pan';
  return hand.tool ? 'build' : 'wait';
}

/** A second finger is down: whatever the first was doing is off. */
function startPinch() {
  forgetFinger();
  const [a, b] = hand.fingers.values();
  hand.pinch = pinchOf(a, b);
}

/** The piece in hand, or a line of walls, begins where the finger came down. */
function startBuilding(press: MapPress) {
  if (hand.tool === 'wall') {
    Object.assign(press, startLine(press.x, press.y, press.touch));
    extendLine(press.x, press.y);
  } else {
    showGhost(press.x, press.y, press.touch);
  }
}

/** A finger or button comes down on the map. A second finger makes it a pinch, and any after that count for nothing. */
function putFingerDown(event: PointerEvent) {
  if (!session.demo && !$('rules').hidden) return toggleRules(false); // the map beside them is a way back to it
  if (isMapFrozen()) return;
  cameraMotion.glideTo = cameraMotion.fling = null;
  $('map').setPointerCapture(event.pointerId);
  hand.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (hand.fingers.size === 2) return startPinch();
  if (hand.fingers.size > 1 || event.button === RIGHT_BUTTON) return;
  const press = newPress(event.clientX, event.clientY, modeOf(event.button), event.pointerType === 'touch');
  hand.press = press;
  if (press.mode === 'build' && session.state.players[session.mySeat].alive) startBuilding(press);
}

// ---- moving ----------------------------------------------------------------------------------------

/** A piece in hand shows under the mouse, walls too. */
function hover(event: PointerEvent) {
  if (!hand.tool || event.pointerType !== 'mouse' || isMapFrozen()) return;
  if (hand.tool === 'wall') previewWall(event.clientX, event.clientY);
  else showGhost(event.clientX, event.clientY);
}

/** Moves the map along with the hand, by this many pixels. */
function dragCamera(dx: number, dy: number) {
  camera.x -= dx / camera.z;
  camera.y -= dy / camera.z;
}

/** Two fingers move the map, and zoom around the place between them. */
function movePinch(before: Pinch) {
  const [a, b] = hand.fingers.values();
  const pinch = pinchOf(a, b);
  dragCamera(pinch.x - before.x, pinch.y - before.y);
  zoomAt(pinch.x, pinch.y, pinchZoom(before, pinch));
  hand.pinch = pinch;
}

/** A tap becomes a drag once it has gone far enough, and then the map catches up with it. dx, dy: what the finger has just moved. */
function startPanning(press: MapPress, dx: number, dy: number) {
  const [wayX, wayY] = [press.x - press.sx, press.y - press.sy];
  if (Math.hypot(wayX, wayY) <= (press.touch ? DRAG_PX.finger : DRAG_PX.mouse)) return;
  press.mode = 'pan';
  noteSlip('drag');
  $('map').classList.add('pan');
  dragCamera(wayX - dx, wayY - dy);
}

/** Moves the map along with a finger, and keeps an eye on how fast that is. */
function pan(press: MapPress, dx: number, dy: number) {
  dragCamera(dx, dy);
  keepCameraOnMap();
  playerMovedMap();
  const now = seconds();
  const since = now - (press.at || now - FIRST_MOVE_SECONDS);
  const speed = smoothedSpeed({ x: press.vx || 0, y: press.vy || 0 }, dx, dy, since);
  press.vx = speed.x;
  press.vy = speed.y;
  press.at = now;
}

/** A finger, or the mouse, has moved on the map. */
function moveFinger(event: PointerEvent) {
  const finger = hand.fingers.get(event.pointerId);
  if (!finger) return hover(event);
  const dx = event.clientX - finger.x;
  const dy = event.clientY - finger.y;
  finger.x = event.clientX;
  finger.y = event.clientY;
  if (hand.pinch && hand.fingers.size === 2) return movePinch(hand.pinch);

  const { press } = hand;
  if (!press) return;
  press.x = event.clientX;
  press.y = event.clientY;
  if (press.mode === 'wait') startPanning(press, dx, dy);
  if (press.mode === 'pan') {
    pan(press, dx, dy);
  } else if (press.mode === 'build' && hand.tool) {
    if (hand.tool === 'wall') extendLine(press.x, press.y);
    else showGhost(press.x, press.y, press.touch);
  }
}

// ---- up --------------------------------------------------------------------------------------------

/** Lifting one finger of two carries on as a drag. */
function endPinch() {
  hand.pinch = null;
  if (hand.fingers.size !== 1) {
    hand.fingers.clear();
    return;
  }
  const [finger] = hand.fingers.values();
  hand.press = newPress(finger.x, finger.y, 'pan', true);
  $('map').classList.add('pan');
}

/** A tap sends the troops that are picked up, or picks some up. A staged fight plays by itself. */
function tapMap(press: MapPress) {
  if (learning.lesson && Lesson.STEPS[learning.lesson.i].still) return;
  if (view.sel.size) sendTroops(press);
  else pickUpTroops(press);
}

/** A tap draws nothing, so with troops to send or to pick up it was meant for them. */
function tapWithWalls(press: MapPress) {
  view.ghost = null;
  if (!view.sel.size && !troopsUnderFinger(press).length) return showNews('Drag to draw a wall');
  hand.tool = null;
  tapMap(press);
}

/** Builds what was drawn or carried, if it was more than a tap. */
function finishBuilding(press: MapPress) {
  if (!hand.tool) return;
  if (hand.tool !== 'wall') placePiece();
  else if (press.drew) layWalls();
  else tapWithWalls(press);
}

/** The map keeps some of its speed when it is let go of in the middle of a move. */
function letGoOfMap(press: MapPress) {
  if (!press.at || seconds() - press.at >= FLICK_SECONDS || view.calm) return;
  const fling = flingFrom({ x: press.vx ?? 0, y: press.vy ?? 0 });
  if (fling) cameraMotion.fling = fling;
}

/** The ring goes, and those it has caught stay picked up. */
function finishGathering() {
  view.gather = null;
  if (view.sel.size) finishTip(TIP_GATHER);
}

/**
 * A finger or button has been lifted, and only now is it clear what it was: a tap, a line of walls, a building, or a flick of the map.
 * isCancelled: the browser took it away, so it counts for nothing.
 */
function liftFinger(event: PointerEvent, isCancelled: boolean) {
  if (!hand.fingers.delete(event.pointerId)) return;
  $('map').classList.remove('pan');
  if (hand.pinch) return endPinch();
  const { press } = hand;
  hand.press = null;
  if (!press) return;
  if (isCancelled) view.gather = view.ghost = null;
  else if (press.mode === 'build') finishBuilding(press);
  else if (press.mode === 'pan') letGoOfMap(press);
  else if (press.mode === 'gather') finishGathering();
  else if (press.mode === 'wait') tapMap(press);
}

// ---- the rest of a mouse ---------------------------------------------------------------------------

/** The right button puts everything back. */
function letGoOfAll(event: Event) {
  event.preventDefault();
  if (view.sel.size) noteSlip('free');
  clearSelection();
  hand.tool = null;
}

/** How much the wheel zooms for each step that it says it has gone. */
function wheelStep(event: WheelEvent) {
  if (event.deltaMode) return WHEEL_ZOOM.line;
  return event.ctrlKey ? WHEEL_ZOOM.pinch : WHEEL_ZOOM.pixel;
}

/** Zooms with the wheel, smoothly (`cameraMotion.wheelZoom`), but at once on a touchpad, which is smooth by itself. */
function turnWheel(event: WheelEvent) {
  event.preventDefault();
  if (isMapFrozen()) return;
  const zoom = -event.deltaY * wheelStep(event);
  if (view.calm || event.ctrlKey) {
    zoomAt(event.clientX, event.clientY, Math.exp(zoom));
    return;
  }
  const stillToCome = cameraMotion.wheelZoom?.k || 0;
  cameraMotion.wheelZoom = { x: event.clientX, y: event.clientY, k: stillToCome + zoom };
}

// ---- everywhere on the page ------------------------------------------------------------------------

/** Buttons answer the moment they are touched, and any touch stops the map. */
function answerTouch(event: PointerEvent) {
  cameraMotion.fling = cameraMotion.wheelZoom = null;
  const button = (event.target as Element).closest?.<HTMLButtonElement>('button,label'); // a label has no `disabled`
  if (button && !button.disabled) {
    Music.touch('button');
    buzz(BUTTON_BUZZ);
  }
}

/** No page zoom in the middle of a war. */
function keepPageZoom(event: Event) {
  if (!session.demo) event.preventDefault();
}

/** Listens to the map, and gives every button of the page its answer to a touch. */
export function wirePointer() {
  const map = $('map');
  map.oncontextmenu = letGoOfAll;
  map.onpointerdown = putFingerDown;
  map.onpointermove = moveFinger;
  map.onpointerup = (event) => liftFinger(event, false);
  map.onpointercancel = (event) => liftFinger(event, true);
  map.addEventListener('wheel', turnWheel, { passive: false });
  document.addEventListener('touchstart', () => {}, { passive: true }); // Safari only shows :active if something listens for touches
  document.addEventListener('pointerdown', answerTouch);
  document.addEventListener('gesturestart', keepPageZoom);
}
