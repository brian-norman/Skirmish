// The rival's part: they sleep while you learn, and come for a visit once a day after that.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import { closest, dist, FOE, foes, home, ME, mine } from './finding.ts';
import { learning } from './progress.ts';
import type { State, Struct } from '../sim/types.ts';

const DAY = RULES.daySeconds;

const QUIET = 70; // seconds of war before the first crate
const FIRST = 2;
const VISIT = 0.4;
const BAND = 5;
const MORE = 3; // from this day (0 is the first) the rival comes once a day at this time, with so many, and so many more each day

/** The rival's part, after Sim.step. They sleep while you learn, and the clock stops well before the first morning. Then they wake up, and come for a visit. */
function step(s: State): void {
  const q = s.coach;
  if (!q || s.over !== null) return;
  if (learning(s)) {
    s.t = Math.min(s.t, DAY * 0.55);
    return;
  }
  if (!q.free) {
    q.free = s.t || 0.01;
    s.players[FOE].ai = true;
    s.nextDrop = s.t + QUIET;
  }
  if (s.day === 1 && s.players[ME].offer && !q.card) {
    q.card = true;
    s.players[ME].offer = ['barracks', 'castle'];
  }
  if (s.day >= FIRST && s.day > (q.visit || 0) && s.t > Math.max((s.day + VISIT) * DAY, q.free + 20)) {
    const b: Struct | undefined = home(s, FOE);
    const to =
      b &&
      closest(
        s.structs.filter((x) => x.o === ME),
        b,
      );
    if (!to) return;
    if (mine(s).some((t) => dist(t, b) < 260)) {
      q.visit = s.day;
      return;
    } // you are at their door
    const idle = foes(s)
      .filter((t) => !t.moving)
      .sort((a, c) => dist(a, to) - dist(c, to) || a.id - c.id);
    const n = Math.min(BAND + MORE * (s.day - FIRST), idle.length - 6); // somebody stays at home
    if (n >= BAND) {
      q.visit = s.day;
      Sim.order(
        s,
        FOE,
        idle.slice(0, n).map((t) => t.id),
        to.x,
        to.y,
      );
    }
  }
}

export { step };
