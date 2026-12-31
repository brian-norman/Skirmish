// Shores and rivers as soft lines, seen by a canvas that only writes down what it is told.
import { describe, expect, test } from 'vitest';
import { pondsOf } from '../../../../src/render/ground/countryside.ts';
import { traceEdgeOfLand, traceRiver, traceShore } from '../../../../src/render/ground/outlines.ts';
import type { Outline } from '../../../../src/sim/types.ts';
import { emptyWar, HEIGHT, LAKE, WIDTH } from '../../sim/small-war.ts';

const PATH_CALLS = ['moveTo', 'quadraticCurveTo', 'roundRect', 'closePath'] as const;

/** The calls that a function makes to its canvas, in order. */
function callsOf(trace: (pen: CanvasRenderingContext2D) => void) {
  const calls: unknown[][] = [];
  const recorders = PATH_CALLS.map((name) => [name, (...args: unknown[]) => calls.push([name, ...args])]);
  trace(Object.fromEntries(recorders) as unknown as CanvasRenderingContext2D);
  return calls;
}

const SQUARE: Outline = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
];

/** The same square as `traceShore` draws it. */
const SOFT_SQUARE = [
  ['moveTo', 5, 0],
  ['quadraticCurveTo', 10, 0, 10, 5],
  ['quadraticCurveTo', 10, 10, 5, 10],
  ['quadraticCurveTo', 0, 10, 0, 5],
  ['quadraticCurveTo', 0, 0, 5, 0],
  ['closePath'],
];

test('a shore goes from the middle of one side to the next, bent towards the corners', () => {
  expect(callsOf((pen) => traceShore(pen, SQUARE))).toEqual(SOFT_SQUARE);
});

describe('a river', () => {
  test('goes from its first place to halfway between the last two', () => {
    const river: Outline = [
      [0, 0],
      [10, 0],
      [10, 10],
      [20, 10],
    ];

    expect(callsOf((pen) => traceRiver(pen, river))).toEqual([
      ['moveTo', 0, 0],
      ['quadraticCurveTo', 10, 0, 10, 5],
      ['quadraticCurveTo', 10, 10, 15, 10],
    ]);
  });

  test('that ends where it begins goes all the way round', () => {
    const [start, ...others] = SQUARE;

    expect(callsOf((pen) => traceRiver(pen, [start, ...others, start]))).toEqual(
      callsOf((pen) => traceShore(pen, [...others, start])),
    );
  });
});

describe('the edge of the land', () => {
  test('is the coast', () => {
    const war = emptyWar();
    war.coast = SQUARE;

    expect(callsOf((pen) => traceEdgeOfLand(pen, war))).toEqual(SOFT_SQUARE);
  });

  test('is the edge of the map where there is no coast', () => {
    expect(callsOf((pen) => traceEdgeOfLand(pen, emptyWar()))).toEqual([
      ['roundRect', 0, 0, WIDTH, HEIGHT, 46],
    ]);
  });
});

test('a small lake is a pond, and colours the country round it, but a large one is none', () => {
  const large: Outline = LAKE.map(([x, y]) => [x * 2, y * 2]);

  expect(pondsOf([LAKE, large])).toEqual([[500, 400, 100]]);
});
