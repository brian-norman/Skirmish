// Shared setup for staged battle tests (battles.test.ts and terrain-battles.test.ts).
// N=1000 fights each battle that many times.
import { expect } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import type { PlayerId, Point, State } from '../../../src/sim.ts';
import { addCopies, inDisc, levelWar, send, STEP } from '../../support/staged-war.ts';

export const TIMES = Number(process.env.N) || 160;
/** No battle lasts longer, in steps. */
export const LONGEST = 2400;
export const EAST = 0;
export const WEST = Math.PI;

export interface Army {
  owner: PlayerId;
  count: number;
  at: Point;
  facing: number;
  /** Where they run. Missing for those who hold their ground. */
  goal?: Point;
}

export interface Battle {
  name: string;
  armies: Army[];
  /** How often player 0 has to win, in percent: at least and at most. */
  wins: [least: number, most: number];
  land?: Partial<State>;
  isInDoubleTime?: boolean;
}

/** Where most defenders stand, and most attackers go. */
export const POST: Point = [700, 550];

export const attack = (count: number, from: Point, goal = POST): Army => ({
  owner: 0,
  count,
  at: from,
  facing: EAST,
  goal,
});

/** They look west, where most attacks come from. */
export const defence = (count: number, at = POST): Army => ({ owner: 1, count, at, facing: WEST });

/** An empty country with the troops it began with. Each round of a battle has a seed of its own. */
export function battlefield(round: number): State {
  const s = levelWar({ players: 2, seed: round * 7 + 1 });
  s.walls = [];
  s.structs = [];
  return s;
}

export const bothStand = (s: State) => Sim.troopCount(s, 0) > 0 && Sim.troopCount(s, 1) > 0;

/** Fights a battle once. Returns how many of player 0 are left, and of player 1. */
function fight({ armies, land, isInDoubleTime }: Battle, round: number) {
  const s = battlefield(round);
  const [model] = s.troops;
  s.troops = [];
  Object.assign(s, land);
  if (isInDoubleTime) s.players[0].rush = 1e9;
  for (const { owner, count, at, facing, goal } of armies) {
    const army = addCopies(s, model, owner, inDisc(count, at), { a: facing });
    if (goal) send(s, owner, army, goal);
  }

  for (let step = 0; step < LONGEST && bothStand(s); step++) {
    Sim.step(s, STEP);
    s.ev.length = 0;
  }
  return [Sim.troopCount(s, 0), Sim.troopCount(s, 1)];
}

/** How often player 0 wins a battle, in percent, and how many they have left then. One that is not decided counts half. */
function fightOften(battle: Battle) {
  let won = 0;
  let left = 0;
  for (let round = 0; round < TIMES; round++) {
    const [ours, theirs] = fight(battle, round);
    if (ours > 0 && theirs === 0) {
      won++;
      left += ours;
    } else if (ours > 0) {
      won += 0.5;
    }
  }
  return { percent: Math.round((won / TIMES) * 100), left: left / Math.max(1, won) };
}

export function expectWins(battle: Battle) {
  const { percent, left } = fightOften(battle);
  const [least, most] = battle.wins;
  const result = `won ${percent}% (${least} to ${most} wanted), with ${left.toFixed(1)} left`;
  expect(percent, result).toBeGreaterThanOrEqual(least);
  expect(percent, result).toBeLessThanOrEqual(most);
}
