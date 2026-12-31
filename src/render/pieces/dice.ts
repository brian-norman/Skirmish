// Drawing one die.
import type { Point } from '../../sim/types.ts';
import { TAU } from '../maths.ts';

/** One little die that shows `n`, with pips in the colour `on`. */
export function drawDie(g: CanvasRenderingContext2D, x: number, y: number, n: number, c: string, on: string) {
  g.fillStyle = c;
  g.beginPath();
  g.roundRect(x - 7, y - 7, 14, 14, 3.4);
  g.fill();
  g.fillStyle = on;
  // `n` is what a die shows
  const p = (
    {
      1: [[0, 0]],
      2: [
        [-1, -1],
        [1, 1],
      ],
      3: [
        [-1, -1],
        [0, 0],
        [1, 1],
      ],
      4: [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ],
      5: [
        [-1, -1],
        [1, -1],
        [0, 0],
        [-1, 1],
        [1, 1],
      ],
      6: [
        [-1, -1],
        [-1, 0],
        [-1, 1],
        [1, -1],
        [1, 0],
        [1, 1],
      ],
    } as Record<number, Point[]>
  )[n];
  g.beginPath();
  for (const [i, j] of p) {
    g.moveTo(x + i * 3.8 + 1.5, y + j * 3.8);
    g.arc(x + i * 3.8, y + j * 3.8, 1.5, 0, TAU);
  }
  g.fill();
}
