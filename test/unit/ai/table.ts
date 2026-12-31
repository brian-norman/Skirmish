// Small wars made by hand, for the tests of the computer players.
import * as Sim from '../../../src/sim.ts';
import type { State, Struct, StructKind, Troop } from '../../../src/sim.ts';
import type { Brain } from '../../../src/ai.ts';

/** An empty field, 2000 by 2000, with computers only. */
export function field({ players = 2, seed = 5 } = {}): State {
  return Sim.blank({ players, w: 2000, h: 2000, seed, human: false });
}

export const building = (s: State, kind: StructKind, owner: number, x: number, y: number): Struct =>
  Sim.addStruct(s, kind, owner, x, y);

/** So many troops at one place, a step apart. They face each other's backs, and are idle. */
export function troops(s: State, owner: number, count: number, x: number, y: number): Troop[] {
  return Array.from({ length: count }, (_, i) =>
    Sim.addTroop(s, owner, x + (i % 5) * 5, y + Math.floor(i / 5) * 5),
  );
}

/** Two bases far apart, one for each player. */
export function duel(seed?: number): State {
  const s = field({ seed });
  building(s, 'base', 0, 300, 1000);
  building(s, 'base', 1, 1700, 1000);
  return s;
}

/** Somebody without any habits, who is ready for anything. Say what matters for the test. */
export const brain = (habits: Partial<Brain> = {}): Brain => ({
  think: 1,
  nerve: 1,
  guard: 0,
  firstRaid: 0,
  share: 0,
  loot: 1,
  aim: 1,
  crowd: 3,
  wing: 0,
  flee: 0,
  fronts: 1,
  grudge: 1,
  temper: false,
  ...habits,
});

/** Where everyone of a player has been sent, without those who stay. */
export const marching = (s: State, owner: number) =>
  s.troops.filter((troop) => troop.o === owner && troop.moving);

/** Whether a troop is on its way to a place, or to somewhere round it. */
export const isGoingTo = (troop: Troop, { x, y }: { x: number; y: number }, within = 80) =>
  troop.moving && Math.hypot(troop.tx - x, troop.ty - y) < within;
