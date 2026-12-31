// Small missions made by hand, for the tests of what all missions share.
import * as Sim from '../../../src/sim.ts';
import type { EventKind, GameEvent, MissionWar, PlayerId, State, Troop } from '../../../src/sim.ts';
import type { CharacterId } from '../../../src/campaign.ts';
import { DAY } from '../../../src/campaign/time.ts';

/** An empty field, 2000 by 2000, that counts as the mission `crates`. Player 0 is a person, and the others have the minds in `cast`. */
export function smallMission(cast: CharacterId[] = ['magpie']): MissionWar<'crates'> {
  const war = Sim.blank({ players: 1 + cast.length, w: 2000, h: 2000, seed: 5 });
  cast.forEach((who, i) => (war.players[i + 1].mind = who));
  return Object.assign(war, { mission: { id: 'crates' as const, said: [], n: 0, at: 0 } });
}

/** Moves the clock to an hour of a day. Nothing happens on the way. */
export function setClock(s: State, day: number, hour: number) {
  s.day = day;
  s.t = (day + hour / 24) * DAY;
}

/** So many idle troops in a row, a step apart, the first of them at (x, y). */
export const addRow = (s: State, owner: PlayerId, count: number, x: number, y: number): Troop[] =>
  Array.from({ length: count }, (_, i) => Sim.addTroop(s, owner, x + i, y));

/** Whoever has been sent to a place, or to somewhere round it. */
export const sentTo = (s: State, x: number, y: number, within = 90) =>
  s.troops.filter((troop) => troop.moving && Math.hypot(troop.tx - x, troop.ty - y) < within);

export const idsOf = (list: { id: number }[]) => list.map(({ id }) => id);

/** Every event of one kind that has happened. */
export const eventsOf = <Kind extends EventKind>(s: State, kind: Kind) =>
  s.ev.filter((event): event is Extract<GameEvent, { k: Kind }> => event.k === kind);

/** All that has been said, in order. */
export const saidIn = (s: State) => eventsOf(s, 'say').map((event) => event.text);
