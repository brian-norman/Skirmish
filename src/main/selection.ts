// Picking up troops, and sending them.
import { Music } from '../music.ts';
import * as Render from '../render.ts';
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { Troop } from '../sim/types.ts';
import * as Lesson from '../tutorial.ts';
import { mapX, mapY } from './camera.ts';
import { giveCommand, roundToTenth } from './commands.ts';
import { $ } from './elements.ts';
import { buzz } from './haptics.ts';
import { noteSlip } from './lesson-card.ts';
import { camera, hand, learning, session, view, viewport } from './state.ts';
import { finishTip } from './tips.ts';
import type { MapPress } from './types.ts';

/** Lets go of the troops that are picked up. */
export const clearSelection = () => {
  if (view.sel.size) Music.touch('release');
  view.sel = new Set();
};

/** Picks up everyone. */
export const selectAll = () => {
  hand.tool = null;
  const all = session.state.troops.filter((t) => t.o === session.mySeat);
  view.sel = new Set(all.map((t) => t.id));
  Render.hop(all, view.now);
  Music.touch('gather', 7);
  buzz(10);
  finishTip(0);
};

/** From when on a finger that stays where it is gathers troops, and is no longer a tap. */
const HOLD_SECONDS = 0.17;

/** Sends the troops that are picked up to where the finger came down. */
export function sendTroops(p: MapPress) {
  const x = roundToTenth(mapX(p.x));
  const y = roundToTenth(mapY(p.y));
  if (Sim.offMap(session.state, x, y)) {
    noteSlip('off');
    Music.touch('no');
    buzz([10, 40, 10]);
    return;
  } // they stay selected, for another try
  const b = Sim.structAt(session.state, x, y);
  const dry = Sim.ashore(session.state, x, y);
  const at = b || { x: dry[0], y: dry[1] };
  const go = session.state.troops.filter((t) => view.sel.has(t.id));
  const n = go.length || 1;
  if (
    !giveCommand(['go', x, y, n === Sim.troopCount(session.state, session.mySeat) ? '*' : Sim.pack(view.sel)])
  ) {
    return;
  }
  view.pings.push({ x: at.x, y: at.y, t: view.now });
  view.trail = {
    x0: go.reduce((q, t) => q + t.x, 0) / n,
    y0: go.reduce((q, t) => q + t.y, 0) / n,
    x: at.x,
    y: at.y,
    t: view.now,
  };
  view.goal = {
    x: at.x,
    y: at.y,
    r: Math.max(16, b ? RULES[b.k].r + 14 : Math.sqrt(n * 58) + 10),
    t: view.now,
    ids: view.sel,
  };
  view.sel = new Set(); // an order lets go of the troops, so the next tap starts afresh
  Render.hop(go, view.now);
  Music.touch('send', go.length);
  buzz(14);
  Music.accent('send', go.length);
  finishTip(1);
}

/** Our troops under this finger, or near enough. */
export const troopsUnderFinger = (p: MapPress) => {
  const X = mapX(p.x);
  const Y = mapY(p.y);
  return session.state.troops.filter(
    (t) => t.o === session.mySeat && Math.hypot(t.x - X, t.y - Y) < (p.touch ? 26 : 14) / camera.z,
  );
};

/** A quick tap on your own troops picks up the bunch around the finger. On empty ground it points at Select all. */
export function pickUpTroops(p: MapPress) {
  const mine = session.state.troops.filter((t) => t.o === session.mySeat);
  const hit = troopsUnderFinger(p);
  if (!hit.length) {
    if (!mine.length) return;
    if (!view.goal) noteSlip('tap');
    Music.touch('no');
    const b = $('allBtn');
    b.classList.remove('wiggle');
    void b.offsetWidth;
    b.classList.add('wiggle');
    return;
  }
  const got = new Set(hit);
  const todo = [...hit];
  while (todo.length) {
    const a = todo.pop()!;
    for (const t of mine) {
      if (!got.has(t) && Math.hypot(t.x - a.x, t.y - a.y) < 34) {
        got.add(t);
        todo.push(t);
      }
    }
  }
  view.sel = new Set([...got].map((t) => t.id));
  Render.hop([...got], view.now);
  Music.touch('gather', 4);
  buzz(10);
  finishTip(0);
}

/** While a finger is held down, a ring grows round it and picks up our troops inside. Called every frame. */
export function growGatherRing(dt: number) {
  if (!hand.press || hand.press.wall) return;
  if (hand.press.mode === 'wait' && view.now - hand.press.t > 0.05) {
    view.touch = { x: hand.press.x, y: hand.press.y, t: hand.press.t };
  }
  if (
    hand.press.mode === 'wait' &&
    view.now - hand.press.t > HOLD_SECONDS &&
    !(learning.lesson && Lesson.STEPS[learning.lesson.i].still)
  ) {
    hand.press.mode = 'gather';
    hand.press.r = 16;
  }
  if (hand.press.mode !== 'gather') return;
  hand.press.r = Math.min(
    Math.max(viewport.width, viewport.height) * 0.7,
    hand.press.r! + (90 + hand.press.r! * 1.1) * dt,
  ); // 16 since it became a ring
  view.gather = { sx: hand.press.x, sy: hand.press.y, r: hand.press.r };
  const X = mapX(hand.press.x);
  const Y = mapY(hand.press.y);
  const R = hand.press.r / camera.z;
  const had = (hand.press.got ||= new Set());
  const fresh: Troop[] = [];
  view.sel = new Set();
  for (const t of session.state.troops) {
    if (t.o === session.mySeat && Math.hypot(t.x - X, t.y - Y) < R) {
      view.sel.add(t.id);
      if (!had.has(t.id)) {
        had.add(t.id);
        fresh.push(t);
      }
    }
  }
  if (fresh.length) {
    Render.hop(fresh, view.now);
    hand.press.pop = view.now;
    if (view.now - (hand.press.tick || 0) > 0.055) {
      hand.press.tick = view.now;
      Music.touch('gather', (hand.press.count = (hand.press.count ?? -1) + 1));
      buzz(6);
    }
  }
  view.gather.t = hand.press.pop;
}

/** Connects the two buttons above the tray. */
export function wireSelection() {
  $('selChip').onclick = clearSelection;
  $('allBtn').onclick = selectAll;
}
