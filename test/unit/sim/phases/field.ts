// An empty field on which the tests of the phases set up small scenes by hand, and dice that fall as they are told.
import * as Sim from '../../../../src/sim.ts';
import type { EventKind, GameEvent, PlayerId, State, Troop } from '../../../../src/sim.ts';
import { rollDie } from '../../../../src/sim/chance.ts';
import { fillTroopGrid } from '../../../../src/sim/troop-grid.ts';

/** Seconds in one step. */
export const STEP = 1 / 30;
/** Steps in a second. */
export const SECOND = 30;

/** Open ground without anything on it, where nothing comes down. `teams`: a side for each player. */
export function openField(players = 2, teams?: number[]): State {
  const s = Sim.blank({ players, w: 1400, h: 1000, human: false });
  s.nextDrop = 1e9;
  if (teams) {
    s.teams = true;
    for (const player of s.players) player.team = teams[player.id];
  }
  return s;
}

/** Makes this a mission of the campaign with rules of its own. */
export const makeScriptedMission = (s: State) => Object.assign(s, { mission: { id: 'bridge' } });

/** A troop with whatever else is to be known about it. Without that it stands idle at its post and faces right. */
export function addTroopWith(
  s: State,
  owner: PlayerId,
  x: number,
  y: number,
  more: Partial<Troop> = {},
): Troop {
  return Object.assign(Sim.addTroop(s, owner, x, y), { a: 0, ...more });
}

/** So many troops in a row, all within a few steps of each other. */
export const addTroops = (s: State, owner: PlayerId, count: number, x: number, y: number) =>
  Array.from({ length: count }, (_, i) => addTroopWith(s, owner, x + i, y));

/** Runs one phase as `step` does, with the grid of troops filled just before it. */
export function run(s: State, phase: (s: State, dt: number) => void, seconds = STEP) {
  fillTroopGrid(s);
  phase(s, seconds);
}

/** Every event of one kind that has happened. */
export const eventsOf = <Kind extends EventKind>(s: State, kind: Kind) =>
  s.ev.filter((event): event is Extract<GameEvent, { k: Kind }> => event.k === kind);

/** Finds a place in the random numbers from which the next dice fall like this, and goes there. */
export function loadDice(s: State, ...rolls: number[]) {
  for (let rng = 0; ; rng++) {
    s.rng = rng;
    if (rolls.every((roll) => rollDie(s) === roll)) {
      s.rng = rng;
      return;
    }
  }
}
