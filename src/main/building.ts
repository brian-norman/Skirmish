// Putting a piece from the tray on the map: drag it there, or tap to take it in hand and then use the map.
import { Music } from '../music.ts';
import { icon } from '../render.ts';
import type { PieceGhost } from '../render/types.ts';
import * as Sim from '../sim.ts';
import type { Piece, Point } from '../sim/types.ts';
import { clampCam, wx, wy } from './camera.ts';
import { act, r1 } from './commands.ts';
import { $ } from './elements.ts';
import { buzz } from './haptics.ts';
import { slip } from './lesson-card.ts';
import { KIT } from './pieces.ts';
import { camera, hand, session, view, viewport } from './state.ts';
import { did } from './tips.ts';
import { extend, layWalls, setOut } from './walls.ts';

// Only with a piece in hand, and not for walls.
export function ghostAt(x: number, y: number, touch?: boolean) {
  // fingers hide what is under them, so lift the piece above the touch
  const sy = y - (touch ? 56 : 0);
  const X = wx(x);
  const Y = wy(sy);
  view.ghost = {
    k: hand.tool as PieceGhost['k'],
    x: X,
    y: Y,
    sx: x,
    sy,
    why: Sim.blockedAt(session.state, session.mySeat, hand.tool as PieceGhost['k'], X, Y),
  };
}
export function drop() {
  const G = view.ghost;
  view.ghost = null;
  if (G && G.k !== 'wall' && !G.why && act(['put', G.k, r1(G.x), r1(G.y)])) {
    Music.touch('place', G.k);
    buzz(22);
    if (G.k === 'barracks') did(2);
    hand.tool = null;
  } else if (G?.why) {
    slip('spot', G.why);
    Music.touch('no');
    buzz([10, 40, 10]);
  }
}
// Carrying a building to the edge of the screen moves the map along.
/** Since when it has been there, or 0. */
let edgeSince = 0;
export function edge(dt: number) {
  const G = view.ghost;
  if (!G || G.sx === undefined || (!hand.fingers.size && !hand.fromTray)) {
    edgeSince = 0;
    return;
  }
  const M = 46;
  const y0 = view.top! + 70;
  const v = (520 * dt) / camera.z;
  const x = G.sx;
  const y = G.sy;
  const H1 = viewport.height - 150;
  const dx = x < M ? -1 : x > viewport.width - M ? 1 : 0;
  const dy = y < y0 ? -1 : y > H1 && G.k !== 'wall' && !hand.fromTray ? 1 : 0;
  if (!dx && !dy) {
    edgeSince = 0;
    return;
  }
  if (!edgeSince) edgeSince = view.now;
  if (view.now - edgeSince < 0.25) return; // passing by is not asking
  camera.x += dx * v;
  camera.y += dy * v;
  clampCam();
  if (G.k !== 'wall') {
    const X = wx(x);
    const Y = wy(y);
    view.ghost = { ...G, x: X, y: Y, why: Sim.blockedAt(session.state, session.mySeat, G.k, X, Y) };
  } else if (hand.press?.nodes) extend(x, y);
}

export function wireTray() {
  $('tray').innerHTML = (Object.keys(KIT) as Piece[]) // it has no others
    .map(
      (k) =>
        `<button type="button" data-k="${k}" id="t-${k}">${icon(k)}<span>${KIT[k].name}</span><b>0</b></button>`,
    )
    .join('');
  for (const b of $('tray').children) {
    // drag from the tray, or tap to arm and then use the map
    let from: Point | null = null;
    let out = false;
    const k = b.dataset.k;
    b.onpointerdown = (e) => {
      if (b.disabled) return;
      b.setPointerCapture(e.pointerId);
      from = [e.clientX, e.clientY];
      out = false;
    };
    b.onpointermove = (e) => {
      if (!from) return;
      if (!out && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 14) {
        out = hand.fromTray = true;
        hand.tool = k;
        buzz(8);
        Music.touch('button');
      }
      if (!out) return;
      const over = b.getBoundingClientRect().top > e.clientY;
      if (k !== 'wall') {
        over ? ghostAt(e.clientX, e.clientY, e.pointerType === 'touch') : (view.ghost = null);
        return;
      }
      if (over && !hand.press) {
        hand.press = { wall: true, tray: true, ...setOut(e.clientX, e.clientY, e.pointerType === 'touch') };
      }
      if (hand.press) extend(e.clientX, e.clientY);
    };
    b.onpointerup = () => {
      if (!from) return;
      from = null;
      hand.fromTray = false;
      if (!out) {
        hand.tool = hand.tool === k ? null : k;
        return;
      }
      if (k === 'wall') {
        if (hand.press) layWalls();
        hand.press = null;
      } else drop();
      hand.tool = null;
    };
    b.onpointercancel = () => {
      from = null;
      hand.fromTray = false;
      hand.press = null;
      view.ghost = null;
      hand.tool = null;
    };
    b.onclick = (e) => {
      if (e.detail === 0 && !b.disabled) hand.tool = hand.tool === k ? null : k;
    };
  }
}
