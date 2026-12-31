// Who has which building, and how many troops somebody has at a place.
import { ally } from '../sim.ts';
import type { PlayerId, State } from '../sim/types.ts';
import { lengthOf } from './geometry.ts';
import { FOE, ME } from './seats.ts';
import type { Spot } from './types.ts';

/** How many troops somebody has within `radius` of a place. */
export const troopsNear = (s: State, owner: PlayerId, x: number, y: number, radius: number) =>
  s.troops.filter((troop) => troop.o === owner && lengthOf(troop.x - x, troop.y - y) < radius).length;

/** Somebody's base, the foe's if nobody is named. None once it has fallen. */
export const baseOf = (s: State, owner: PlayerId = FOE) =>
  s.structs.find((struct) => struct.k === 'base' && struct.o === owner);

/** Does this very player have the building that stands exactly here? */
export const ownsBuildingAt = (s: State, owner: PlayerId, [x, y]: Spot) =>
  s.structs.some((struct) => struct.o === owner && struct.x === x && struct.y === y);

/** Does the player or a friend have the building that stands exactly here? */
export const weOwnBuildingAt = (s: State, [x, y]: Spot) =>
  s.structs.some((struct) => struct.x === x && struct.y === y && ally(s, struct.o, ME));
