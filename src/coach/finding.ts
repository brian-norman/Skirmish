// Who is who in the first war, and how to find things on its map.
import type { CoachedWar, PlayerId, Point, State, Struct, Troop } from '../sim/types.ts';
import type { LearnerView } from './types.ts';

/** The learner. */
export const ME = 0;
/** The rival. */
export const FOE = 1;

/** Whatever stands somewhere. */
export interface Place {
  x: number;
  y: number;
}

/** How long the way (x, y) is. `Math.hypot` may differ between browsers, so it is worked out here. */
export const lengthOf = (x: number, y: number) => Math.sqrt(x * x + y * y);
/** How far apart two places are. */
export const distance = (a: Place, b: Place) => lengthOf(a.x - b.x, a.y - b.y);
/** Whichever of these is nearest to a place, the first of them if several are, or null when there are none. */
export const nearestTo = <Item extends Place>(list: Item[], place: Place) =>
  list.reduce<Item | null>(
    (nearest, item) => (!nearest || distance(item, place) < distance(nearest, place) ? item : nearest),
    null,
  );

/** Where something stands, as a point. */
export const pointOf = (place: Place): Point => [place.x, place.y];
/** Two corners of the square round a place, for the camera to show it all. */
export const boxAround = ([x, y]: Point, radius: number): Point[] => [
  [x - radius, y - radius],
  [x + radius, y + radius],
];

/** Somebody's base, if it still stands. */
export const findBase = (s: State, owner: PlayerId): Struct | undefined =>
  s.structs.find((struct) => struct.k === 'base' && struct.o === owner);
/**
 * Somebody's base. Theirs stands until the war is over and yours until you lose, so only `next` and `step` have to look whether it is there
 * (`findBase`).
 */
export const baseOf = (s: State, owner: PlayerId): Struct => findBase(s, owner)!;
/** The grey barracks that the basics are about. It can change hands, but it always stands. */
export const firstBarracks = (s: CoachedWar): Struct =>
  s.structs.find(
    (struct) => struct.k === 'barracks' && struct.x === s.coach.post[0] && struct.y === s.coach.post[1],
  )!;

/** The learner's troops. */
export const myTroops = (s: State): Troop[] => s.troops.filter((troop) => troop.o === ME);
/** The rival's troops. */
export const rivalTroops = (s: State): Troop[] => s.troops.filter((troop) => troop.o === FOE);
/** Whether so many of the learner's troops, or one, are within `radius` of a place, or will be when they get where they are going. */
export const areHeadingFor = (s: State, [x, y]: Point, radius: number, count = 1) =>
  myTroops(s).filter((troop) => lengthOf(troop.tx - x, troop.ty - y) < radius).length >= count;

/** What a card tells the learner to do before the name of a place. */
export const selectAndTap = (view: LearnerView) => (view.sel ? 'Tap' : 'Select all your troops, then tap');
