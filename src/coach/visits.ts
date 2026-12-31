// The rival's part: they sleep while you learn, and come for a visit once a day after that.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import { nearestTo, distance, FOE, rivalTroops, baseOf, ME, myTroops } from './finding.ts';
import { learning } from './progress.ts';
import type { State, Struct } from '../sim/types.ts';

const DAY_SECONDS = RULES.daySeconds;

const FIRST_CRATE_AFTER = 70; // seconds of war before the first crate
const FIRST_VISIT_DAY = 2;
const VISIT_TIME = 0.4;
const FIRST_BAND = 5;
const MORE_EACH_DAY = 3; // from this day (0 is the first) the rival comes once a day at this time, with so many, and so many more each day

/** The rival's part, after Sim.step. They sleep while you learn, and the clock stops well before the first morning. Then they wake up, and come for a visit. */
export function step(s: State): void {
  const q = s.coach;
  if (!q || s.over !== null) return;
  if (learning(s)) {
    s.t = Math.min(s.t, DAY_SECONDS * 0.55);
    return;
  }
  if (!q.free) {
    q.free = s.t || 0.01;
    s.players[FOE].ai = true;
    s.nextDrop = s.t + FIRST_CRATE_AFTER;
  }
  if (s.day === 1 && s.players[ME].offer && !q.card) {
    q.card = true;
    s.players[ME].offer = ['barracks', 'castle'];
  }
  if (
    s.day >= FIRST_VISIT_DAY &&
    s.day > (q.visit || 0) &&
    s.t > Math.max((s.day + VISIT_TIME) * DAY_SECONDS, q.free + 20)
  ) {
    const b: Struct | undefined = baseOf(s, FOE);
    const to =
      b &&
      nearestTo(
        s.structs.filter((x) => x.o === ME),
        b,
      );
    if (!to) return;
    if (myTroops(s).some((t) => distance(t, b) < 260)) {
      q.visit = s.day;
      return;
    } // you are at their door
    const idle = rivalTroops(s)
      .filter((t) => !t.moving)
      .sort((a, c) => distance(a, to) - distance(c, to) || a.id - c.id);
    const n = Math.min(FIRST_BAND + MORE_EACH_DAY * (s.day - FIRST_VISIT_DAY), idle.length - 6); // somebody stays at home
    if (n >= FIRST_BAND) {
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
