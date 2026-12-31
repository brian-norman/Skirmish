// When each computer thinks, and in which order it does things.
import * as Sim from '../sim.ts';
import type { Player, State } from '../sim/types.ts';
import { aimAirstrike } from './airstrikes.ts';
import { brainOf, dealTemper, settingsFor } from './brain.ts';
import { buildFromTray } from './building.ts';
import { giveOrders } from './command.ts';
import { chooseMorningPiece } from './morning-choice.ts';
import type { Brain } from './types.ts';

/** Deal everyone theirs before the first step, for a page that wants to introduce them. step would do the same. */
export const meet = (s: State): void => {
  for (const player of s.players) if (player.ai && player.alive) dealTemper(s, player);
};

/** Does everything that a computer does each time it thinks, but for the morning's choice. */
function act(s: State, player: Player, brain: Brain) {
  buildFromTray(s, player, brain);
  if (player.inv.strike > 0 && Sim.rnd(s) < brain.aim) aimAirstrike(s, player, brain);
  giveOrders(s, player, brain);
}

/**
 * Lets every computer in the war decide and give its orders, if it is time for it. Call it after each `Sim.step`, with the same `dt`. `level` is a
 * key of `LEVELS`.
 */
export function step(s: State, dt: number, level: string = 'normal'): void {
  if (s.over !== null) return;
  const settings = settingsFor(s, level);
  // In the state, so a war handed to someone else goes on exactly alike
  const clocks = (s.clocks ||= s.players.map(() => Sim.rnd(s) * settings.think));
  for (const player of s.players) {
    if (!player.ai || !player.alive) continue;
    if (settings.temper) dealTemper(s, player);
    clocks[player.id] -= dt;
    const due = clocks[player.id] <= 0;
    if (!due && !player.offer) continue;
    const brain = brainOf(s, player, settings);
    if (player.offer) chooseMorningPiece(s, player, player.offer, brain);
    if (due) {
      clocks[player.id] = brain.think * (0.8 + Sim.rnd(s) * 0.4);
      act(s, player, brain);
    }
  }
}
