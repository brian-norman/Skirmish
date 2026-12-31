// When each computer thinks, and in which order it does things.
import * as Sim from '../sim.ts';
import { rnd } from '../sim.ts';
import { aimAirstrike } from './airstrikes.ts';
import { dealTemper, withSharpness, withTemper } from './brain.ts';
import { buildFromTray } from './building.ts';
import { giveOrders } from './command.ts';
import { LEVELS } from './levels.ts';
import { MINDS } from './minds.ts';
import { chooseMorningPiece } from './morning-choice.ts';
import { TEMPERS } from './tempers.ts';
import type { State } from '../sim/types.ts';
import type { Brain } from './types.ts';

/** Deal everyone theirs before the first step, for a page that wants to introduce them. step would do the same. */
export const meet = (s: State): void => {
  for (const p of s.players) if (p.ai && p.alive) dealTemper(s, p);
};

/**
 * Lets every computer in the war decide and give its orders, if it is time for it. Call it after each `Sim.step`, with the same `dt`. `level` is a
 * key of `LEVELS`.
 */
export function step(s: State, dt: number, level: string = 'normal'): void {
  if (s.over !== null) return;
  const quiet = Sim.tale(s) || s.coach || s.scripted;
  const V: Brain = quiet
    ? { ...LEVELS[level], ...LEVELS[level].mission }
    : s.mission
      ? { ...LEVELS[level], ...LEVELS[level].real }
      : LEVELS[level];
  const c = (s.clocks ||= s.players.map(() => rnd(s) * V.think)); // in the state, so a war handed to someone else goes on exactly alike
  for (const p of s.players) {
    if (p.ai && p.alive) {
      if (V.temper) dealTemper(s, p);
      const due = (c[p.id] -= dt) <= 0;
      if (!due && !p.offer) continue;
      const own: Brain = p.mind
        ? { ...withSharpness(V, p.sharp || 1), ...(!s.mission?.real && MINDS[p.mind]) }
        : V; // in a `real` mission everyone plays by their temper
      const L = V.temper && Object.hasOwn(TEMPERS, p.temper!) ? withTemper(own, TEMPERS[p.temper!]!) : own;
      if (p.offer) chooseMorningPiece(s, p, L);
      if (due) {
        c[p.id] = L.think * (0.8 + rnd(s) * 0.4);
        buildFromTray(s, p, L);
        if (p.inv.strike > 0 && rnd(s) < L.aim) aimAirstrike(s, p, L);
        giveOrders(s, p, L);
      }
    }
  }
}
