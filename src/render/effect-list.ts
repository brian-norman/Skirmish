// What is fading on the map just now: how the events of the war become effects, movements and shaking. layers/effects.ts draws them.
import type { SeenEvent, SeenWar } from '../seen.ts';
import { TAU } from './maths.ts';
import { beat, lunge, motion, rattle } from './motion.ts';
import type { Effect, Frame } from './types.ts';

// What is fading on the map just now. The newest are at the end.
export const fx: Effect[] = [];
// Takes this frame's events in, as effects, little movements and shaking.
export function absorb(s: SeenWar, view: Frame) {
  const now = view.now;
  for (const e of s.ev) {
    if (!view.calm) {
      if (e.k === 'duel') {
        lunge.set(e.a[3], [now, e.ux, e.uy]);
        lunge.set(e.b[3], [now, -e.ux, -e.uy]);
      } else if (e.k === 'hit') rattle.set(e.id, now);
      else if (e.k === 'spawn') beat.set(e.id, now);
    }
    if (e.k === 'duel') {
      // one pair of dice to a patch of ground, or a melee vanishes under them. Of those rolled at once, golden ones are shown first
      const near = (q: Effect) => q.k === 'duel' && Math.abs(q.x - e.x) < 44 && Math.abs(q.y - e.y) < 40;
      if (e.trump) {
        for (let i = fx.length - 1; i >= 0; i--) {
          if (fx[i].t === now && !fx[i].trump && near(fx[i])) fx.splice(i, 1);
        }
      }
      if (fx.length < 260 && !fx.some((q) => near(q) && now - q.t < q.d * 0.8)) {
        fx.push({ ...e, t: now, d: 0.48 });
      }
    } else if (e.k === 'die') {
      if (fx.length < 360) fx.push({ ...e, t: now, d: 0.4 });
    } else if (e.k === 'hit') {
      if (fx.length < 200) fx.push({ ...e, t: now, d: 0.2 });
    } else if (e.k === 'take' || e.k === 'break' || e.k === 'build') {
      fx.push({ ...e, t: now, d: e.k === 'take' ? 0.9 : 0.5 });
    } else if (e.k === 'stand' && e.on) fx.push({ ...e, t: now, d: 1 });
    else if (e.k === 'boom' || e.k === 'open') fx.push({ ...e, t: now, d: e.k === 'boom' ? 0.8 : 1.6 });
    else if (e.k === 'turn') fx.push({ ...e, t: now, d: 0.7 });
    else if (e.k === 'out') fx.push({ ...e, o: e.by, t: now, d: 1.5 });
    // Weight: how hard the ground shakes, less when it is somebody else's trouble off screen.
    if (view.me === null || view.calm || e.x === undefined) continue;
    const seen =
      Math.abs(e.x - view.cam.x) < view.W / 2 / view.cam.z + 80 &&
      Math.abs(e.y! - view.cam.y) < view.H / 2 / view.cam.z + 80;
    const mine = e.o === view.me || e.was === view.me;
    const hit =
      e.k === 'out'
        ? 16
        : e.k === 'boom'
          ? 11
          : e.k === 'take' && e.b === 'base'
            ? 12
            : e.k === 'take' && mine
              ? 4
              : e.k === 'break'
                ? 2
                : 0;
    if (hit) motion.shake = Math.min(18, Math.max(motion.shake, hit * (seen ? 1 : 0.25)));
    if ((e.k === 'take' && e.b === 'base' && seen) || e.k === 'out') burst(e, e.k === 'out' ? 54 : 30, now);
  }
}
// `n` bits fly off where a building was taken or somebody is out
function burst(e: Extract<SeenEvent, { k: 'take' | 'out' }>, n: number, now: number) {
  for (let i = 0; i < n && fx.length < 420; i++) {
    const a = Math.random() * TAU;
    const v = 90 + Math.random() * (n > 40 ? 420 : 230);
    fx.push({
      k: 'bit',
      x: e.x,
      y: e.y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      r: 3 + Math.random() * 6,
      o: i % 3 && e.k === 'out' ? e.who : e.k === 'out' ? e.by : e.o,
      t: now,
      d: 0.7 + Math.random() * 0.6,
    });
  }
}
