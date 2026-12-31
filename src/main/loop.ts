// The main loop: every frame moves the war on, and then everything that shows it.
import * as AI from '../ai.ts';
import * as Campaign from '../campaign.ts';
import * as Coach from '../coach.ts';
import { Music } from '../music.ts';
import { Net } from '../net.ts';
import * as Render from '../render.ts';
import type { SeenEvent } from '../seen.ts';
import * as Sim from '../sim.ts';
import type { CoachedWar, TroopId } from '../sim/types.ts';
import { Stats } from '../stats.ts';
import * as Lesson from '../tutorial.ts';
import { panAtEdge } from './building.ts';
import { keepCameraOnMap, flyHome, playerMovedMap, zoomAt } from './camera.ts';
import { isMapFrozen } from './commands.ts';
import { $ } from './elements.ts';
import { showEnd, weHaveWon } from './end-screen.ts';
import { updateCoach } from './first-war.ts';
import { buzz } from './haptics.ts';
import { updateGoal, updateHud } from './hud.ts';
import { showMorning } from './morning.ts';
import { reportEvents } from './news.ts';
import { updateOnlineWar } from './online-war.ts';
import { updateLesson } from './practice.ts';
import { saveWar } from './saves.ts';
import { growGatherRing } from './selection.ts';
import { camera, cameraMotion, hand, learning, messages, session, view, viewport } from './state.ts';
import { prefs } from './storage.ts';
import { finishTip, noteSurroundings, showHint } from './tips.ts';
import { stayAwake } from './wake-lock.ts';
import { looseEnds } from './walls.ts';
import { STEP_SECONDS, returnToMenu } from './war.ts';

const context = $('map').getContext('2d')!;
/** When to look again for what is new to the player (`noteSurroundings`). */
let nextLookAt = 0;
/** Whether the device asks for dark colours. */
const darkColours = matchMedia('(prefers-color-scheme: dark)');
/** When the last frame was. */
let lastFrameAt = 0;
/** When the war was last saved. */
let lastSaveAt = 0;
/** Until when a solo war holds its breath. */
let slowMotionUntil = 0;

/** Big moments land in the hand too, and solo wars hold their breath for a blink. */
function feelBigMoments() {
  for (const e of session.state.ev as SeenEvent[]) {
    const mine = e.o === session.mySeat || e.was === session.mySeat || e.by === session.mySeat;
    if (e.k === 'out' || (e.k === 'take' && e.b === 'base' && mine)) {
      buzz(e.was === session.mySeat ? [50, 50, 90] : [30, 40, 60]);
      if (!session.online && !view.calm && !learning.lesson) slowMotionUntil = view.now + 0.4;
    } else if (e.k === 'boom') {
      if (Math.hypot(e.x - camera.x, e.y - camera.y) * camera.z < Math.max(viewport.width, viewport.height)) {
        buzz(45);
      }
    } else if (e.k === 'take' && mine) buzz(e.o === session.mySeat ? 25 : [20, 40, 20]);
    else if (e.k === 'open' && e.o === session.mySeat) buzz([15, 40, 25]);
    else if (e.k === 'betray' || (e.k === 'join' && e.x !== undefined)) {
      buzz([30, 50, 90]);
      if (!view.calm) slowMotionUntil = view.now + 0.4;
    } else if (e.k === 'final' || (e.k === 'drop' && e.kind === 'siege')) buzz([30, 50, 30]);
    else if (e.k === 'stand' && e.on && e.o === session.mySeat) buzz([40, 60, 40, 60, 40]);
  }
}

/**
 * One frame: moves the war on by the time that has passed, then the camera, and shows it all. The events of the war are read by everyone who
 * wants them, and thrown away at the end.
 */
function runFrame() {
  const now = performance.now() / 1000;
  const dt = Math.min(0.1, now - lastFrameAt);
  lastFrameAt = now;
  view.now = now;
  view.night = darkColours.matches;
  if (session.online) {
    if (!session.online.cut) {
      view.lerp = Net.drive(session.state, dt, () => {
        if (session.state.ev.some((e) => e.k === 'take' && e.o === session.mySeat)) finishTip(3);
      });
      if (session.online && !session.online.cut) updateOnlineWar();
    }
  } else if (
    !isMapFrozen() ||
    (session.demo && !session.state.mission) ||
    ($('end').hidden === false && session.state.over === null)
  ) {
    session.timeOwed +=
      dt *
      (session.demo || (session.endShown && !session.speed) ? 1 : session.speed) *
      (now < slowMotionUntil ? 0.22 : 1) *
      ((learning.lesson || learning.coach)?.waits || learning.lesson?.halt
        ? 0
        : learning.lesson
          ? Lesson.STEPS[learning.lesson.i].pace || 1
          : learning.coach
            ? Coach.pace(session.state as CoachedWar)
            : 1);
    while (session.timeOwed >= STEP_SECONDS) {
      session.timeOwed -= STEP_SECONDS;
      if (learning.lesson) session.state.players[session.mySeat].offer = null; // no mornings here
      Sim.step(session.state, STEP_SECONDS);
      AI.step(session.state, STEP_SECONDS, session.demo ? 'hard' : session.level);
      if (session.state.mission) Campaign.step(session.state, STEP_SECONDS);
      if (session.state.coach) Coach.step(session.state);
      if (!session.demo) {
        if (session.state.ev.some((e) => e.k === 'take' && e.o === session.mySeat)) finishTip(3);
        if (session.state.players[session.mySeat].offer && !learning.lesson) {
          showMorning();
          session.timeOwed = 0;
          break;
        }
      }
      if (session.state.over !== null) {
        session.timeOwed = 0;
        break;
      }
    }
  }
  if (!session.online) view.lerp = Math.min(1, session.timeOwed / STEP_SECONDS);
  if (!session.demo && !learning.lesson) {
    Stats.watch(
      session.warStats,
      session.state,
      session.mySeat,
      $('paused').hidden && (session.online || (session.speed && $('rules').hidden)) ? dt : 0,
    );
  }
  if (session.demo) {
    if (
      !session.state.mission &&
      (session.state.over !== null || session.state.day > 25) &&
      $('rules').hidden
    ) {
      returnToMenu();
    }
  } else {
    if (view.sel.size) {
      const live = new Set<TroopId>();
      for (const t of session.state.troops) if (view.sel.has(t.id)) live.add(t.id);
      view.sel = live;
    }
    if (!$('dawn').hidden || !$('end').hidden) hand.panKeysDown.clear();
    if (hand.panKeysDown.size) {
      cameraMotion.glideTo = cameraMotion.fling = null;
      playerMovedMap();
    }
    if (cameraMotion.fling) {
      camera.x -= (cameraMotion.fling.x * dt) / camera.z;
      camera.y -= (cameraMotion.fling.y * dt) / camera.z;
      const k = Math.exp(-dt * 4.4);
      cameraMotion.fling.x *= k;
      cameraMotion.fling.y *= k;
      const x = camera.x;
      const y = camera.y;
      keepCameraOnMap();
      if (camera.x !== x) cameraMotion.fling.x = 0;
      if (camera.y !== y) cameraMotion.fling.y = 0;
      if (Math.hypot(cameraMotion.fling.x, cameraMotion.fling.y) < 14) cameraMotion.fling = null;
    }
    if (cameraMotion.wheelZoom) {
      const w = cameraMotion.wheelZoom;
      const k = w.k * (1 - Math.exp(-dt * 16));
      zoomAt(w.x, w.y, Math.exp(k));
      w.k -= k;
      cameraMotion.wheelZoom = Math.abs(w.k) < 0.002 ? null : w;
    }
    panAtEdge(dt);
    view.ends = hand.tool === 'wall' ? looseEnds() : null;
    view.touch = null;
    if (
      view.goal &&
      (now - view.goal.t > 45 ||
        (now - view.goal.t > 0.6 &&
          session.state.troops.reduce((n, t) => n + +(t.moving && view.goal!.ids.has(t.id)), 0) <=
            view.goal.ids.size * 0.15))
    ) {
      view.goal = null;
    }
    if (hand.panKeysDown.size) {
      const v = (700 * dt) / camera.z;
      if (hand.panKeysDown.has('w') || hand.panKeysDown.has('arrowup')) camera.y -= v;
      if (hand.panKeysDown.has('a') || hand.panKeysDown.has('arrowleft')) camera.x -= v;
      if (hand.panKeysDown.has('s') || hand.panKeysDown.has('arrowdown')) camera.y += v;
      if (hand.panKeysDown.has('d') || hand.panKeysDown.has('arrowright')) camera.x += v;
      keepCameraOnMap();
    }
    if (cameraMotion.glideTo) {
      const k = view.calm ? 1 : 1 - Math.exp(-dt * 5);
      for (const c of ['x', 'y', 'z'] as const) camera[c] += (cameraMotion.glideTo[c] - camera[c]) * k;
      if (
        Math.abs(cameraMotion.glideTo.x - camera.x) + Math.abs(cameraMotion.glideTo.y - camera.y) < 1 &&
        Math.abs(cameraMotion.glideTo.z - camera.z) < 0.004
      ) {
        cameraMotion.glideTo = null;
      }
    }
    if (cameraMotion.opening) flyHome(dt);
    if (messages.untilLookedOver && !(cameraMotion.opening && !cameraMotion.opening.from)) {
      const all = messages.untilLookedOver;
      messages.untilLookedOver = null;
      showHint();
      all.forEach((f) => f());
    }
    growGatherRing(dt);
    updateHud();
    if (session.state.mission) updateGoal();
    if (session.state.over !== null) $('lesson').hidden = true;
    else if (learning.lesson) updateLesson();
    else if (learning.coach) updateCoach();
    if (hand.tool && !session.state.players[session.mySeat].inv[hand.tool]) hand.tool = null;
    if (!hand.tool && !hand.press) view.ghost = null;
    if (!learning.lesson && !session.endShown && now > nextLookAt) {
      nextLookAt = now + 0.4;
      noteSurroundings();
    }
    if (learning.coach && !$('lesson').hidden) messages.hintSince = now;
    else if (messages.notes.length) {
      if (now - messages.hintSince > 11) {
        messages.notes.shift();
        showHint();
      }
    } else if (prefs.tips >= 4 && now - messages.hintSince > 14) finishTip(prefs.tips);
    if (
      !session.endShown &&
      !session.online?.cut &&
      (!session.state.players[session.mySeat].alive || session.state.over !== null)
    ) {
      showEnd(weHaveWon());
    } else if (
      session.endShown &&
      session.state.over !== null &&
      ($('end').hidden || ((session.online || session.state.teams) && !session.endShownForAll)) &&
      !session.online?.cut
    ) {
      showEnd(weHaveWon());
    }
    if (now - lastSaveAt > 5) {
      lastSaveAt = now;
      saveWar();
    }
    if (session.state.ev.length) feelBigMoments();
  }
  stayAwake();
  view.pings = view.pings.filter((p) => now - p.t < 0.7);
  if (!session.demo && !learning.lesson && session.state.ev.length) reportEvents();
  Music.feed(session.state, view.me, {
    dt,
    cam: camera,
    W: viewport.width,
    H: viewport.height,
    speed: session.online ? 1 : session.speed,
    calm: session.demo
      ? !!session.state.mission
      : (!session.online && (!session.speed || !$('rules').hidden)) || !$('dawn').hidden || !$('end').hidden,
  });
  Render.draw(context, session.state, {
    ...view,
    W: viewport.width,
    H: viewport.height,
    dpr: viewport.pixelRatio,
  });
  session.state.ev.length = 0;
  requestAnimationFrame(runFrame);
}

/** Runs the first frame, and each asks for the next. */
export function startLoop() {
  lastFrameAt = performance.now() / 1000;
  requestAnimationFrame(runFrame);
}
