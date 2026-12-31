// What the player does to the war, and whether they can right now.
import { Net } from '../net.ts';
import * as Sim from '../sim.ts';
import type { Command } from '../sim/types.ts';
import { Stats } from '../stats.ts';
import { $ } from './elements.ts';
import { learning, session } from './state.ts';

export { roundToTenth } from './places.ts';

/**
 * Every command goes through here: straight into the war, or out to the room first. Returns whether it was taken. On the first war and the
 * practice map, time goes on again after it. The statistics count it, unless it is the choice of a morning card, which they have apart.
 */
export const giveCommand = (command: Command) => {
  const card = learning.lesson || learning.coach;
  const isTaken = session.online ? Net.send(command) : Sim.apply(session.state, session.mySeat, command);
  if (card && isTaken) card.waits = false;
  if (isTaken && command[0] !== 'pick') Stats.act(session.warStats);
  return isTaken;
};

/** Whether the map takes no orders just now, because the menu, the rules or a dialog is up. A war alone stands still meanwhile. */
export const isMapFrozen = () =>
  session.demo || !$('rules').hidden || !$('paused').hidden || !$('dawn').hidden || !$('end').hidden;
