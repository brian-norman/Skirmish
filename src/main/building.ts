// Putting a piece from the tray on the map: drag it there, or tap to take it in hand and then use the map.
import { Music } from '../music.ts';
import { icon } from '../render.ts';
import type { Ghost, PieceGhost } from '../render/types.ts';
import * as Sim from '../sim.ts';
import type { Piece, Point } from '../sim/types.ts';
import { keepCameraOnMap, mapX, mapY } from './camera.ts';
import { giveCommand, roundToTenth } from './commands.ts';
import { $ } from './elements.ts';
import type { PieceButton } from './elements.ts';
import { buzz } from './haptics.ts';
import { KIT } from './pieces.ts';
import { distance } from './places.ts';
import { refuse } from './refusal.ts';
import { camera, hand, session, view, viewport } from './state.ts';
import { finishTip } from './tips.ts';
import { extendLine, layWalls, startLine } from './walls.ts';

/** Fingers hide what is under them, so a piece is lifted this many pixels above the touch. */
const LIFT_PX = 56;

/** How long the hand feels it, in milliseconds. */
const PLACED_BUZZ = 22;
const TAKEN_BUZZ = 8;

/** The place of `TIPS` that is done by putting down a barracks. */
const TIP_BARRACKS = 2;

/** A piece at this place on the screen, and whether it can stand there. */
function ghostAt(kind: PieceGhost['k'], sx: number, sy: number): PieceGhost {
  const x = mapX(sx);
  const y = mapY(sy);
  return { k: kind, x, y, sx, sy, why: Sim.blockedAt(session.state, session.mySeat, kind, x, y) };
}

/** Shows the piece in hand where it would go. Only with a piece in hand, and not for walls. */
export function showGhost(x: number, y: number, touch?: boolean) {
  view.ghost = ghostAt(hand.tool as PieceGhost['k'], x, y - (touch ? LIFT_PX : 0));
}

/** Builds the piece in hand where it is shown, if it can stand there. */
export function placePiece() {
  const { ghost } = view;
  view.ghost = null;
  if (!ghost) return;
  if (ghost.why) return refuse('spot', ghost.why);
  if (ghost.k === 'wall') return;
  if (!giveCommand(['put', ghost.k, roundToTenth(ghost.x), roundToTenth(ghost.y)])) return;
  Music.touch('place', ghost.k);
  buzz(PLACED_BUZZ);
  if (ghost.k === 'barracks') finishTip(TIP_BARRACKS);
  hand.tool = null;
}

// ---- at the edge of the screen --------------------------------------------------------------------

/** So near to the edge a piece moves the map along, in pixels. At the top and bottom, the clock and the tray come before the edge. */
const EDGE_PX = 46;
const CLOCK_PX = 70;
const TRAY_PX = 150;
/** How fast, in pixels a second. */
const EDGE_SPEED = 520;
/** Passing by is not asking: it has to stay there for so many seconds. */
const EDGE_SECONDS = 0.25;

/** Since when a piece has been carried at the edge of the screen, or 0. */
let atEdgeSince = 0;

/** -1 before the first place, 1 after the last, and 0 between them. */
function sideOf(place: number, first: number, last: number) {
  if (place < first) return -1;
  return place > last ? 1 : 0;
}

/** Which way the map has to go for a piece carried here. Walls and what comes from the tray pass the bottom without asking for anything. */
function wayFromEdge(ghost: Ghost, x: number, y: number): Point {
  const canGoDown = ghost.k !== 'wall' && !hand.fromTray;
  const top = (view.top ?? 0) + CLOCK_PX;
  const bottom = canGoDown ? viewport.height - TRAY_PX : Infinity;
  return [sideOf(x, EDGE_PX, viewport.width - EDGE_PX), sideOf(y, top, bottom)];
}

/** Carrying a building to the edge of the screen moves the map along. */
export function panAtEdge(seconds: number) {
  const { ghost } = view;
  if (!ghost || ghost.sx === undefined || (!hand.fingers.size && !hand.fromTray)) {
    atEdgeSince = 0;
    return;
  }
  const { sx, sy } = ghost;
  const [dx, dy] = wayFromEdge(ghost, sx, sy);
  if (!dx && !dy) {
    atEdgeSince = 0;
    return;
  }
  if (!atEdgeSince) atEdgeSince = view.now;
  if (view.now - atEdgeSince < EDGE_SECONDS) return;
  const step = (EDGE_SPEED * seconds) / camera.z;
  camera.x += dx * step;
  camera.y += dy * step;
  keepCameraOnMap();
  if (ghost.k !== 'wall') view.ghost = ghostAt(ghost.k, sx, sy);
  else if (hand.press?.nodes) extendLine(sx, sy);
}

// ---- the tray -------------------------------------------------------------------------------------

/** Pixels that a finger moves before it drags the piece out. Until then it is still a tap. */
const DRAG_PX = 14;

/** Takes this piece in hand, or puts it back if it is there already. */
const toggleTool = (kind: Piece) => {
  hand.tool = hand.tool === kind ? null : kind;
};

/** A piece is pulled out of the tray. */
function takeFromTray(kind: Piece) {
  hand.fromTray = true;
  hand.tool = kind;
  buzz(TAKEN_BUZZ);
  Music.touch('button');
}

/** A piece out of the tray is moved to this place on the screen. isOverMap: above the tray. */
function carryPiece(kind: Piece, x: number, y: number, isOverMap: boolean, touch: boolean) {
  if (kind !== 'wall') {
    if (isOverMap) showGhost(x, y, touch);
    else view.ghost = null;
    return;
  }
  if (isOverMap && !hand.press) hand.press = { wall: true, tray: true, ...startLine(x, y, touch) };
  if (hand.press) extendLine(x, y);
}

/** A piece out of the tray is let go of. */
function dropPiece(kind: Piece) {
  if (kind === 'wall') {
    if (hand.press) layWalls();
    hand.press = null;
  } else {
    placePiece();
  }
  hand.tool = null;
}

/** Lets one button of the tray be dragged from, or tapped to take the piece in hand and then use the map. */
function connectPiece(button: PieceButton) {
  const kind = button.dataset.k;
  /** Where the finger came down, while it is. */
  let from: Point | null = null;
  let isOut = false;

  button.onpointerdown = (event) => {
    if (button.disabled) return;
    button.setPointerCapture(event.pointerId);
    from = [event.clientX, event.clientY];
    isOut = false;
  };
  button.onpointermove = (event) => {
    if (!from) return;
    if (!isOut && distance([event.clientX, event.clientY], from) > DRAG_PX) {
      isOut = true;
      takeFromTray(kind);
    }
    if (!isOut) return;
    const isOverMap = button.getBoundingClientRect().top > event.clientY;
    carryPiece(kind, event.clientX, event.clientY, isOverMap, event.pointerType === 'touch');
  };
  button.onpointerup = () => {
    if (!from) return;
    from = null;
    hand.fromTray = false;
    if (isOut) dropPiece(kind);
    else toggleTool(kind);
  };
  button.onpointercancel = () => {
    from = null;
    hand.fromTray = false;
    hand.press = null;
    view.ghost = null;
    hand.tool = null;
  };
  button.onclick = (event) => {
    const isByKeyboard = event.detail === 0; // a tap has been dealt with above
    if (isByKeyboard && !button.disabled) toggleTool(kind);
  };
}

/** Makes the buttons of the tray, and connects them. */
export function wireTray() {
  const kinds = Object.keys(KIT) as Piece[]; // it has no others
  $('tray').innerHTML = kinds
    .map(
      (kind) =>
        `<button type="button" data-k="${kind}" id="t-${kind}">${icon(kind)}<span>${KIT[kind].name}</span><b>0</b></button>`,
    )
    .join('');
  for (const button of $('tray').children) connectPiece(button);
}
