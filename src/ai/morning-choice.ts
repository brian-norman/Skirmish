// What the computer takes in the morning.
import * as Sim from '../sim.ts';
import type { Offer, Piece, Player, State, StructKind } from '../sim/types.ts';
import type { Brain } from './types.ts';

/** Takes whichever of the two pieces it fancies more, give or take some chance. The more buildings of a kind it has, the less it wants another. */
export function chooseMorningPiece(s: State, player: Player, offer: Offer, brain: Brain) {
  const countOf = (kind: StructKind) =>
    s.structs.filter((struct) => struct.o === player.id && struct.k === kind).length;
  const want = {
    barracks: 3 - countOf('barracks') * 0.35,
    castle: 1.9 - countOf('castle') * 0.8,
    wall: 1,
    strike: 1.7,
  };
  for (const [piece, more] of Object.entries(brain.want ?? {}) as [Piece, number][]) want[piece] += more;
  const first = want[offer[0]] + Sim.rnd(s);
  const second = want[offer[1]] + Sim.rnd(s);
  Sim.choose(s, player.id, first >= second ? 0 : 1);
}
