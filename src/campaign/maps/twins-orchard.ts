// The twins' orchard, with the Mason's house to the west, the Beekeeper's to the east and the wall between them: the map of `honey` and `orchard`. Changing it changes both.
import type { Point, Segment, State } from '../../sim/types.ts';
import { grove } from './landscape.ts';

/** The player's base, south of the Mason's house. */
export const PLAYER_LODGE: Point = [240, 930];

/** The Beekeeper's base, east of the wall. */
export const APIARY: Point = [1180, 440];

/** The Beekeeper's hives. */
export const HIVES: Point[] = [
  [930, 230],
  [930, 650],
  [1240, 790],
  [1510, 600],
  [1450, 230],
];

/** How far to the right the wall stands, and how long each piece of it is. */
const WALL_X = 730;
const WALL_PIECE = 40;

/** The old wall between the twins, from north to south, with a gap in the middle. */
export const orchardWall = (): Segment[] =>
  [
    [80, 330],
    [400, 720],
  ].flatMap(([top, bottom]) =>
    Array.from({ length: Math.round((bottom - top) / WALL_PIECE) }, (_, i) => ({
      x1: WALL_X,
      y1: top + i * WALL_PIECE,
      x2: WALL_X,
      y2: top + WALL_PIECE + i * WALL_PIECE,
    })),
  );

/** Lays out the hills and the woods. */
export function layOrchard(s: State) {
  s.hills = [
    [1230, 610, 80],
    [420, 640, 85],
  ];
  s.woods = [
    ...grove(820, 860, 50),
    ...grove(1060, 210, 42),
    ...grove(1390, 420, 45),
    ...grove(1420, 930, 50),
    ...grove(560, 440, 42),
  ];
}
