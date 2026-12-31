// The valley where the player lives, the map of `posts` and `siege`. Changing it changes both.
import type { Point, State } from '../../sim/types.ts';
import { grove } from './landscape.ts';

// The valley where you live, in 'posts' and again in 'siege'
export const PLAYER_HOUSE: Point = [850, 600];

export const MAGPIE_NEST: Point = [1500, 1040];

export const POSTS: Point[] = [
  [490, 330],
  [1240, 390],
  [830, 1010],
];

export function layValley(s: State) {
  s.river = [
    [-120, 770],
    [160, 800],
    [420, 835],
    [650, 840],
    [840, 825],
    [1050, 845],
    [1300, 880],
    [1520, 860],
    [1820, 890],
  ];
  s.bridges = [
    [840, 825, 0, 1],
    [330, 823, 0, 1],
  ];
  s.hills = [
    [1090, 620, 80],
    [610, 560, 80],
  ];
  s.woods = [
    ...grove(330, 440, 55),
    ...grove(1390, 300, 55),
    ...grove(1010, 1080, 52),
    ...grove(620, 1070, 45),
  ];
}
