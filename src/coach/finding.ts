// Who is who in the first war, and how to find things on its map.
import type { CoachedWar, PlayerId, Point, State, Struct } from '../sim/types.ts';
import type { LearnerView } from './types.ts';

export const lengthOf = (x: number, y: number) => Math.sqrt(x * x + y * y);
export const ME = 0;
export const FOE = 1;

export const boxAround = ([x, y]: Point, r: number): Point[] => [
  [x - r, y - r],
  [x + r, y + r],
];
/** Whatever stands somewhere. */
type Place = { x: number; y: number };
export const placeOf = (b: Place): Point => [b.x, b.y];
// Theirs stands until the war is over and yours until you lose, so only `next` and `step` have to look whether it is there.
export const baseOf = (s: State, o: PlayerId) => s.structs.find((b) => b.k === 'base' && b.o === o) as Struct;
export const myTroops = (s: State) => s.troops.filter((t) => t.o === ME);
export const rivalTroops = (s: State) => s.troops.filter((t) => t.o === FOE);
export const areHeadingFor = (s: State, [x, y]: Point, r: number, n = 1) =>
  myTroops(s).filter((t) => lengthOf(t.tx - x, t.ty - y) < r).length >= n;
// It can change hands, but it always stands
export const firstBarracks = (s: CoachedWar) =>
  s.structs.find((b) => b.k === 'barracks' && b.x === s.coach.post[0] && b.y === s.coach.post[1])!;
export const distance = (a: Place, b: Place) => lengthOf(a.x - b.x, a.y - b.y);
export const nearestTo = <T extends Place>(list: T[], to: Place) =>
  list.reduce<T | null>((m, b) => (!m || distance(b, to) < distance(m, to) ? b : m), null);
export const selectAndTap = (e: LearnerView) => (e.sel ? 'Tap' : 'Select all your troops, then tap');
export const nameOf = (b: Struct) => (b.k === 'base' ? 'base' : b.k);
