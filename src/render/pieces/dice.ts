// Drawing one die.
import type { Point } from '../../sim/types.ts';
import { TAU } from '../maths.ts';

/** Half the width of a die, its width, and how round its corners are, in map units. */
const HALF = 7;
const WIDTH = 14;
const CORNER = 3.4;
/** How far a pip is from the middle at most, and its radius. */
const PIP_APART = 3.8;
const PIP = 1.5;

/** Where the pips are for each number: to the left, in the middle or to the right, and the same from top to bottom. */
const PIPS: Record<number, Point[]> = {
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
};

/** Begins a path with the outline of a die in it. */
export function traceDie(g: CanvasRenderingContext2D, x: number, y: number) {
  g.beginPath();
  g.roundRect(x - HALF, y - HALF, WIDTH, WIDTH, CORNER);
}

/** One little die that shows this number, from 1 to 6. */
export function drawDie(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  shown: number,
  colour: string,
  pipColour: string,
) {
  g.fillStyle = colour;
  traceDie(g, x, y);
  g.fill();
  g.fillStyle = pipColour;
  g.beginPath();
  for (const [across, down] of PIPS[shown]) {
    g.moveTo(x + across * PIP_APART + PIP, y + down * PIP_APART);
    g.arc(x + across * PIP_APART, y + down * PIP_APART, PIP, 0, TAU);
  }
  g.fill();
}
