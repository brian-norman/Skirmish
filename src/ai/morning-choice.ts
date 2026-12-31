// What the computer takes in the morning.
import * as Sim from '../sim.ts';
import { rnd } from '../sim.ts';
import type { Piece, Player, State } from '../sim/types.ts';
import type { Brain } from './types.ts';

export function chooseMorningPiece(s: State, p: Player, L: Brain) {
  const have = (k: Piece) => s.structs.filter((b) => b.o === p.id && b.k === k).length;
  const want = {
    barracks: 3 - have('barracks') * 0.35,
    castle: 1.9 - have('castle') * 0.8,
    wall: 1,
    strike: 1.7,
  };
  for (const k in L.want) want[k as Piece] += L.want[k as Piece]!; // the keys of a `Taste` are pieces
  const [a, b] = p.offer!; // `step` has seen it
  Sim.choose(s, p.id, want[a] + rnd(s) >= want[b] + rnd(s) ? 0 : 1);
}
