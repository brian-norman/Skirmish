// Keeping the lesson from coming to a dead end.
import * as Sim from '../sim.ts';
import { lengthOf, ME, places, RED } from './places.ts';
import { gatherAtLeast, rivalBase, rivalsAway } from './scene.ts';
import { STEPS } from './steps.ts';
import type { State, Troop } from '../sim/types.ts';

/** Keeps the lesson from coming to a dead end, whatever the learner does. `i`: which of `STEPS` they are at. */
export function care(s: State, i: number): void {
  if (STEPS[i].id !== 'take') {
    const b = rivalBase(s);
    b.capBy = -1;
    b.cap = 0;
  } // taking the base would end the lesson early
  for (const b of s.structs) {
    if (b.o === ME && b.capBy === RED) {
      b.capBy = -1;
      b.cap = 0;
    }
  }
  if (s.troops.filter((t) => t.o === ME).length < 6) gatherAtLeast(s, 10);
  if (STEPS[i].id === 'charge') return; // that camp is meant to sit still
  if (s.at !== i) {
    s.at = i;
    s.from = s.t;
  }
  const out = rivalsAway(s);
  if (out.length && out.length < 4 && s.t - s.from! > 30) {
    Sim.order(
      s,
      RED,
      out.map((t) => t.id),
      ...places.foe,
    );
    return;
  } // the last of a raid that drags on go home
  const idle = out.filter((t) => !t.moving && lengthOf(t.x - t.tx, t.y - t.ty) < 30);
  if (idle.length && !(s.t < s.hunt!)) {
    // a raider with nothing to do comes looking for you, at once the first time, when `hunt` is not there yet
    s.hunt = s.t + 4;
    const r = idle[0];
    let n: Troop | null = null;
    let d = 1e9;
    for (const t of s.troops) {
      if (t.o === ME && lengthOf(t.x - r.x, t.y - r.y) < d) {
        d = lengthOf(t.x - r.x, t.y - r.y);
        n = t;
      }
    }
    if (n) {
      Sim.order(
        s,
        RED,
        idle.map((t) => t.id),
        n.x,
        n.y,
      );
    }
  }
}
