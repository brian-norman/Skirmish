// Who has which building, and how many troops somebody has at a place.
import { ally } from '../sim.ts';
import type { PlayerId, State } from '../sim/types.ts';
import { lengthOf } from './geometry.ts';
import { FOE, ME } from './seats.ts';
import type { Spot } from './types.ts';

export const troopsNear = (s: State, o: PlayerId, x: number, y: number, r: number) =>
  s.troops.reduce((n, t) => n + +(t.o === o && lengthOf(t.x - x, t.y - y) < r), 0);

export const baseOf = (s: State, o: PlayerId = FOE) => s.structs.find((b) => b.k === 'base' && b.o === o);

export const ownsBuildingAt = (s: State, o: PlayerId, [x, y]: Spot) =>
  s.structs.some((b) => b.o === o && b.x === x && b.y === y);

export const weOwnBuildingAt = (s: State, [x, y]: Spot) =>
  s.structs.some((b) => b.x === x && b.y === y && ally(s, b.o, ME));
