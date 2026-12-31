// Which pieces of the ground can be painted as nothing but land, or nothing but what lies round it.
import { describe, expect, test } from 'vitest';
import { isOutlineNear, kindOfGround } from '../../../../src/render/ground/ground-kind.ts';
import type { Box } from '../../../../src/render/types.ts';
import type { Outline, State } from '../../../../src/sim/types.ts';
import { emptyWar, HEIGHT, WIDTH, withLake, withRiver } from '../../sim/small-war.ts';

/** What there is in a square of the map with its middle at (x, y). */
function kindAt(war: State, x: number, y: number, side = 100) {
  const box: Box = [x - side / 2, y - side / 2, x + side / 2, y + side / 2];
  return kindOfGround(war, box, x, y);
}

/** A map that is an island, with a corner every 50 or less. */
function island(): State {
  const war = emptyWar();
  war.coast = Array.from({ length: 48 }, (_, i) => [
    500 + 300 * Math.cos((i / 48) * 2 * Math.PI),
    400 + 300 * Math.sin((i / 48) * 2 * Math.PI),
  ]);
  return war;
}

describe('on a map without a coast', () => {
  test.each([
    { x: 250, y: 200, kind: 'land', where: 'inside' },
    { x: 0, y: 400, kind: 'mixed', where: 'on the edge' },
    { x: 90, y: 400, kind: 'mixed', where: 'near the edge' },
    { x: 110, y: 400, kind: 'land', where: 'just far enough from it' },
    { x: WIDTH + 90, y: 400, kind: 'mixed', where: 'just outside' },
    { x: WIDTH + 110, y: 400, kind: 'beyond', where: 'far outside, to the east' },
    { x: -110, y: 400, kind: 'beyond', where: 'far outside, to the west' },
    { x: 500, y: HEIGHT + 110, kind: 'beyond', where: 'far outside, to the south' },
    { x: 500, y: -110, kind: 'beyond', where: 'far outside, to the north' },
  ])('$where: $kind', ({ x, y, kind }) => {
    expect(kindAt(emptyWar(), x, y)).toBe(kind);
  });
});

describe('on an island', () => {
  test.each([
    { x: 500, y: 400, kind: 'land', where: 'in the middle' },
    { x: 800, y: 400, kind: 'mixed', where: 'on the shore' },
    { x: 1100, y: 400, kind: 'beyond', where: 'out at sea' },
  ])('$where: $kind', ({ x, y, kind }) => {
    expect(kindAt(island(), x, y)).toBe(kind);
  });
});

describe('by a lake', () => {
  test.each([
    { x: 400, y: 300, side: 100, kind: 'mixed', where: 'at its corner' },
    { x: 500, y: 400, side: 20, kind: 'mixed', where: 'in the middle, far from its shore' },
    { x: 200, y: 400, side: 100, kind: 'land', where: 'far from it' },
  ])('$where: $kind', ({ x, y, side, kind }) => {
    expect(kindAt(withLake(emptyWar()), x, y, side)).toBe(kind);
  });
});

describe('whether an outline is near', () => {
  const box: Box = [100, 100, 200, 200];
  const corner = (x: number, y: number): Outline => [[x, y]];

  test.each([
    { x: 150, y: 150, near: true, where: 'inside' },
    { x: 95, y: 150, near: true, where: 'within the margin' },
    { x: 90, y: 150, near: false, where: 'exactly at the margin' },
    { x: 150, y: 211, near: false, where: 'beyond it' },
  ])('a corner $where: $near', ({ x, y, near }) => {
    expect(isOutlineNear(corner(x, y), box, 10, false)).toBe(near);
  });

  test('the side that closes a loop counts, though its corners are far off', () => {
    const triangle: Outline = [
      [0, 150],
      [150, 900],
      [300, 150],
    ];

    expect(isOutlineNear(triangle, box, 10, true)).toBe(true);
    expect(isOutlineNear(triangle, box, 10, false)).toBe(false);
  });

  test('nothing is never near', () => {
    expect(isOutlineNear([], box, 10, true)).toBe(false);
  });

  // Only corners are looked at, but for the side that closes a loop. A piece in the middle of a longer side is taken for dry land
  test.fails('any other long side counts, too', () => {
    const side: Outline = [
      [0, 150],
      [300, 150],
    ];

    expect(isOutlineNear(side, box, 10, false)).toBe(true);
  });

  test.fails('a straight river in the middle of a piece is seen', () => {
    expect(kindAt(withRiver(emptyWar()), 470, 400)).toBe('mixed');
  });
});
