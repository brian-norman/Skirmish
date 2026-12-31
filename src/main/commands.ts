// What the player does to the war, and whether they can right now.
import { Net } from '../net.ts';
import * as Sim from '../sim.ts';
import type { Command } from '../sim/types.ts';
import { $ } from './elements.ts';
import { learning, session } from './state.ts';

/** Places are sent in tenths, which is finer than anybody can point. */
export const roundToTenth = (v: number) => Math.round(v * 10) / 10;

/**
 * Every command goes through here: straight into the war, or out to the room first. Returns whether it was taken. On the first war and the
 * practice map, time goes on again after it.
 */
export const giveCommand = (cmd: Command) => {
  const l = learning.lesson || learning.coach;
  const done = session.online ? Net.send(cmd) : Sim.apply(session.state, session.mySeat, cmd);
  if (l && done) l.waits = false;
  return done;
};

/** Whether the map takes no orders just now, because the menu, the rules or a dialog is up. A war alone stands still meanwhile. */
export const isMapFrozen = () =>
  session.demo || !$('rules').hidden || !$('paused').hidden || !$('dawn').hidden || !$('end').hidden;
