// What the player does to the war, and whether they can right now.
import { Net } from '../net.ts';
import * as Sim from '../sim.ts';
import type { Command } from '../sim/types.ts';
import { $ } from './elements.ts';
import { learning, session } from './state.ts';

// Every command goes through here: straight into the game, or out to the room first.
export const roundToTenth = (v: number) => Math.round(v * 10) / 10;
export const giveCommand = (cmd: Command) => {
  const l = learning.lesson || learning.coach;
  const done = session.online ? Net.send(cmd) : Sim.apply(session.state, session.mySeat, cmd);
  if (l && done) l.waits = false;
  return done;
};
export const isMapFrozen = () =>
  session.demo || !$('rules').hidden || !$('paused').hidden || !$('dawn').hidden || !$('end').hidden;
