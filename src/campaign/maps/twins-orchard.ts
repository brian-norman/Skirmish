// The twins' orchard with the wall through it, the map of `honey` and `orchard`. Changing it changes both.
import type { Point, Segment, State } from '../../sim/types.ts';
import { grove } from './landscape.ts';

// The twins' orchard, in 'honey' and again in 'orchard': the Mason's house to the west, the Beekeeper's to the east, and the wall between them
export const PLAYER_LODGE: Point = [240, 930];

export const APIARY: Point = [1180, 440];

export const HIVES: Point[] = [
  [930, 230],
  [930, 650],
  [1240, 790],
  [1510, 600],
  [1450, 230],
];

export const orchardWall = (): Segment[] =>
  [
    [80, 330],
    [400, 720],
  ].flatMap(([a, b]) =>
    Array.from({ length: Math.round((b - a) / 40) }, (_, i) => ({
      x1: 730,
      y1: a + i * 40,
      x2: 730,
      y2: a + 40 + i * 40,
    })),
  );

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
