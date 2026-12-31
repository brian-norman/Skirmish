// The map under a finger or a mouse: hold to gather, tap to send, drag to pan, pinch or wheel to zoom.
import { Music } from '../music.ts';
import * as Lesson from '../tutorial.ts';
import { drop, ghostAt } from './building.ts';
import { clampCam, looked, zoomAt } from './camera.ts';
import { frozen } from './commands.ts';
import { $ } from './elements.ts';
import { buzz } from './haptics.ts';
import { slip } from './lesson-card.ts';
import { news } from './news.ts';
import { rules } from './rules-page.ts';
import { release, send, touchTroops, touched } from './selection.ts';
import { camera, cameraMotion, hand, learning, session, view } from './state.ts';
import { did } from './tips.ts';
import { extend, hoverWall, layWalls, setOut } from './walls.ts';

function lift(e: PointerEvent, cancelled?: boolean) {
  if (!hand.fingers.delete(e.pointerId)) return;
  $('map').classList.remove('pan');
  if (hand.pinch) {
    hand.pinch = null; // lifting one finger of two carries on as a drag
    if (hand.fingers.size === 1) {
      const [q] = hand.fingers.values();
      hand.press = {
        x: q.x,
        y: q.y,
        sx: q.x,
        sy: q.y,
        t: performance.now() / 1000,
        mode: 'pan',
        touch: true,
      };
      $('map').classList.add('pan');
    } else hand.fingers.clear();
    return;
  }
  const p = hand.press;
  hand.press = null;
  if (!p) return;
  if (cancelled) {
    view.gather = view.ghost = null;
    return;
  }
  if (p.mode === 'build' && hand.tool === 'wall' && !p.drew) {
    // a tap draws nothing, so with troops to send or to pick up it was meant for them
    view.ghost = null;
    if (view.sel.size || touched(p).length) {
      hand.tool = null;
      p.mode = 'wait';
    } else return news('Drag to draw a wall');
  }
  if (p.mode === 'build' && hand.tool) hand.tool === 'wall' ? layWalls() : drop();
  else if (p.mode === 'pan') {
    if (p.at && performance.now() / 1000 - p.at < 0.07 && Math.hypot(p.vx!, p.vy!) > 90 && !view.calm) {
      const v = Math.min(1, 3200 / Math.hypot(p.vx!, p.vy!));
      cameraMotion.fling = { x: p.vx! * v, y: p.vy! * v }; // set together with `at`
    }
  } else if (p.mode === 'gather') {
    view.gather = null;
    if (view.sel.size) did(0);
  } else if (p.mode === 'wait' && learning.lesson && Lesson.STEPS[learning.lesson.i].still) {
    // a staged fight plays by itself
  } else if (p.mode === 'wait') view.sel.size ? send(p) : touchTroops(p);
}

export function wirePointer() {
  $('map').oncontextmenu = (e) => {
    e.preventDefault();
    if (view.sel.size) slip('free');
    release();
    hand.tool = null;
  };
  $('map').onpointerdown = (e) => {
    if (!session.demo && !$('rules').hidden) return rules(false); // the map beside them is a way back to it
    if (frozen()) return;
    cameraMotion.glideTo = cameraMotion.fling = null;
    $('map').setPointerCapture(e.pointerId);
    hand.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (hand.fingers.size === 2) {
      hand.press = null;
      view.gather = view.ghost = null;
      const [a, b] = [...hand.fingers.values()];
      hand.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      return;
    }
    if (hand.fingers.size > 1 || e.button === 2) return;
    hand.press = {
      x: e.clientX,
      y: e.clientY,
      sx: e.clientX,
      sy: e.clientY,
      t: performance.now() / 1000,
      mode: e.button === 1 ? 'pan' : hand.tool ? 'build' : 'wait',
      touch: e.pointerType === 'touch',
    };
    if (hand.press.mode === 'build' && session.state.players[session.mySeat].alive) {
      if (hand.tool === 'wall') {
        Object.assign(hand.press, setOut(e.clientX, e.clientY, hand.press.touch));
        extend(e.clientX, e.clientY);
      } else ghostAt(e.clientX, e.clientY, hand.press.touch);
    }
  };
  $('map').onpointermove = (e) => {
    const p = hand.fingers.get(e.pointerId);
    if (!p) {
      if (!hand.tool || e.pointerType !== 'mouse' || frozen()) return;
      return hand.tool === 'wall' ? hoverWall(e.clientX, e.clientY) : ghostAt(e.clientX, e.clientY);
    } // a piece in hand shows under the mouse, walls too
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (hand.pinch && hand.fingers.size === 2) {
      const [a, b] = [...hand.fingers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const x = (a.x + b.x) / 2;
      const y = (a.y + b.y) / 2;
      camera.x -= (x - hand.pinch.x) / camera.z;
      camera.y -= (y - hand.pinch.y) / camera.z;
      zoomAt(x, y, d / (hand.pinch.d || 1));
      hand.pinch = { d, x, y };
      return;
    }
    if (!hand.press) return;
    hand.press.x = e.clientX;
    hand.press.y = e.clientY;
    if (
      hand.press.mode === 'wait' &&
      Math.hypot(hand.press.x - hand.press.sx, hand.press.y - hand.press.sy) > (hand.press.touch ? 11 : 6)
    ) {
      hand.press.mode = 'pan';
      slip('drag');
      $('map').classList.add('pan');
      camera.x -= (hand.press.x - hand.press.sx - dx) / camera.z;
      camera.y -= (hand.press.y - hand.press.sy - dy) / camera.z;
    }
    if (hand.press.mode === 'pan') {
      camera.x -= dx / camera.z;
      camera.y -= dy / camera.z;
      clampCam();
      looked();
      const t = performance.now() / 1000;
      const d = Math.max(0.004, t - (hand.press.at || t - 0.016));
      const k = Math.min(1, d * 18);
      hand.press.vx = (hand.press.vx || 0) * (1 - k) + (dx / d) * k;
      hand.press.vy = (hand.press.vy || 0) * (1 - k) + (dy / d) * k;
      hand.press.at = t;
    } else if (hand.press.mode === 'build' && hand.tool) {
      hand.tool === 'wall'
        ? extend(hand.press.x, hand.press.y)
        : ghostAt(hand.press.x, hand.press.y, hand.press.touch);
    }
  };
  $('map').onpointerup = (e) => lift(e);
  $('map').onpointercancel = (e) => lift(e, true);
  $('map').addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (frozen()) return;
      const k = -e.deltaY * (e.deltaMode ? 0.05 : e.ctrlKey ? 0.01 : 0.0016);
      if (view.calm || e.ctrlKey) zoomAt(e.clientX, e.clientY, Math.exp(k));
      else cameraMotion.wheelZoom = { x: e.clientX, y: e.clientY, k: (cameraMotion.wheelZoom?.k || 0) + k };
    },
    { passive: false },
  );
  // Buttons answer the moment they are touched. (Safari only shows :active if something listens for touches.)
  document.addEventListener('touchstart', () => {}, { passive: true });
  document.addEventListener('pointerdown', (e) => {
    cameraMotion.fling = cameraMotion.wheelZoom = null;
    const b = (e.target as Element).closest?.<HTMLButtonElement>('button,label'); // a label has no `disabled`
    if (b && !b.disabled) {
      Music.touch('button');
      buzz(6);
    }
  });
  document.addEventListener('gesturestart', (e) => {
    if (!session.demo) e.preventDefault();
  }); // no page zoom in the middle of a war
}
