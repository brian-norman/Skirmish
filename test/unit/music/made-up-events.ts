// Events of the war as the simulation tells them, for tests of who hears what. All are in the middle of the small map.
import type { SeenEvent } from '../../../src/seen.ts';
import { NOBODY } from '../../../src/sim.ts';
import type { DropKind, PlayerId, StructKind } from '../../../src/sim/types.ts';

const PLACE = { x: 500, y: 400 };

/** A clash between troops of these two. */
export const duel = (first: PlayerId, second: PlayerId): SeenEvent => ({
  k: 'duel',
  ...PLACE,
  a: [first, 6, 0, 1],
  b: [second, 3, 0, 2],
  ux: 1,
  uy: 0,
  w: 0,
  trump: false,
});

/** A building goes from `was` to `o`. `prize`: how many troops that brought for robbing the crown. */
export const taking = (owner: PlayerId, was: PlayerId, kind: StructKind, prize = 0): SeenEvent => ({
  k: 'take',
  id: 1,
  ...PLACE,
  o: owner,
  was,
  b: kind,
  prize,
});

/** A crate is announced. */
export const announcing = (kind: DropKind): SeenEvent => ({ k: 'drop', ...PLACE, kind });

/** Somebody opens a crate. `from`: whose troops changed sides by it. */
export const opening = (owner: PlayerId, kind: DropKind, from = NOBODY): SeenEvent => ({
  k: 'open',
  ...PLACE,
  o: owner,
  kind,
  n: 5,
  from,
});
