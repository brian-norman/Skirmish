// Small wars on empty ground, for tests that look at one part of the simulation.
import { blank } from '../../../src/sim/world/blank.ts';
import type { Bridge, Outline, Point, State } from '../../../src/sim/types.ts';

export const WIDTH = 1000;
export const HEIGHT = 800;

/** A flat, dry and empty map of 1000 by 800, with this many players and nothing of theirs. */
export const emptyWar = (players = 2) => blank({ players, w: WIDTH, h: HEIGHT, human: false });

/** The same, played in teams: a side for each player. */
export function teamWar(...teams: number[]) {
  const war = emptyWar(teams.length);
  war.teams = true;
  teams.forEach((team, pid) => (war.players[pid].team = team));
  return war;
}

/** A lake from (400, 300) to (600, 500), in the middle of the map. */
export const LAKE: Outline = [
  [400, 300],
  [600, 300],
  [600, 500],
  [400, 500],
];
/** A river straight down the middle of the map, 32 wide on either side of x = 500. */
export const RIVER: Point[] = [
  [500, 0],
  [500, 800],
];
/** A bridge over it, from (454, 400) to (546, 400). */
export const BRIDGE: Bridge = [500, 400, 1, 0];

export function withLake(war: State) {
  war.lakes = [LAKE];
  return war;
}
export function withRiver(war: State, ...bridges: Bridge[]) {
  war.river = RIVER;
  war.bridges = bridges;
  return war;
}
