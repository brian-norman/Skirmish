// Picking up troops, and sending them.
import { Music } from '../music.ts';
import * as Render from '../render.ts';
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { Troop } from '../sim/types.ts';
import * as Lesson from '../tutorial.ts';
import { wx, wy } from './camera.ts';
import { act, r1 } from './commands.ts';
import { $ } from './elements.ts';
import { buzz } from './haptics.ts';
import { slip } from './lesson-card.ts';
import { camera, hand, learning, session, view, viewport } from './state.ts';
import { did } from './tips.ts';
import type { MapPress } from './types.ts';

export const release = () => {
  if (view.sel.size) Music.touch('release');
  view.sel = new Set();
};
export const selectAll = () => {
  hand.tool = null;
  const all = session.state.troops.filter((t) => t.o === session.mySeat);
  view.sel = new Set(all.map((t) => t.id));
  Render.hop(all, view.now);
  Music.touch('gather', 7);
  buzz(10);
  did(0);
};
const HOLD = 0.17;
export function send(p: MapPress) {
  const x = r1(wx(p.x));
  const y = r1(wy(p.y));
  if (Sim.offMap(session.state, x, y)) {
    slip('off');
    Music.touch('no');
    buzz([10, 40, 10]);
    return;
  } // they stay selected, for another try
  const b = Sim.structAt(session.state, x, y);
  const dry = Sim.ashore(session.state, x, y);
  const at = b || { x: dry[0], y: dry[1] };
  const go = session.state.troops.filter((t) => view.sel.has(t.id));
  const n = go.length || 1;
  if (!act(['go', x, y, n === Sim.troopCount(session.state, session.mySeat) ? '*' : Sim.pack(view.sel)])) {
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
  did(1);
}
// A quick tap on your own troops picks up the bunch around the finger. On empty ground it points at Select all.
export const touched = (p: MapPress) => {
  const X = wx(p.x);
  const Y = wy(p.y);
  return session.state.troops.filter(
    (t) => t.o === session.mySeat && Math.hypot(t.x - X, t.y - Y) < (p.touch ? 26 : 14) / camera.z,
  );
};
export function touchTroops(p: MapPress) {
  const mine = session.state.troops.filter((t) => t.o === session.mySeat);
  const hit = touched(p);
  if (!hit.length) {
    if (!mine.length) return;
    if (!view.goal) slip('tap');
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
  did(0);
}
export function gather(dt: number) {
  if (!hand.press || hand.press.wall) return;
  if (hand.press.mode === 'wait' && view.now - hand.press.t > 0.05) {
    view.touch = { x: hand.press.x, y: hand.press.y, t: hand.press.t };
  }
  if (
    hand.press.mode === 'wait' &&
    view.now - hand.press.t > HOLD &&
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
  const X = wx(hand.press.x);
  const Y = wy(hand.press.y);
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

export function wireSelection() {
  $('selChip').onclick = release;
  $('allBtn').onclick = selectAll;
}
