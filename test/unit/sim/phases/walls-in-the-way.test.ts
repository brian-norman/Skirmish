// Noticing a rival wall, and finding a way round it.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import type { State } from '../../../../src/sim.ts';
import { findGap, wallInWay } from '../../../../src/sim/phases/walls-in-the-way.ts';
import { addTroopWith, openField } from './field.ts';

describe('the wall in the way', () => {
  test('is the nearest rival one within its thickness', () => {
    const s = openField();
    const troop = addTroopWith(s, 0, 500, 500);
    Sim.addWall(s, 1, 516, 480, 516, 520);
    const nearer = Sim.addWall(s, 1, 512, 480, 512, 520);

    expect(wallInWay(s, troop, 508, 500)).toBe(nearer);
    expect(wallInWay(s, troop, 502, 500)).toBeNull();
  });

  test.each([
    { whose: 'their own', teams: [0, 1], owner: 0 },
    { whose: "a teammate's", teams: [0, 0], owner: 1 },
  ])('is never $whose', ({ teams, owner }) => {
    const s = openField(2, teams);
    const troop = addTroopWith(s, 0, 500, 500);
    Sim.addWall(s, owner, 512, 480, 512, 520);

    expect(wallInWay(s, troop, 508, 500)).toBeNull();
  });

  test('is not one that the troop walks away from', () => {
    const s = openField();
    const troop = addTroopWith(s, 0, 508, 500);
    Sim.addWall(s, 1, 512, 480, 512, 520);

    expect(wallInWay(s, troop, 506, 500)).toBeNull();
  });
});

describe('a gap', () => {
  /** A troop at (500, 500) before a row of rival walls at x = 510, from `from` to `to` in y. It wants to go to the right. */
  function beforeAWall(s: State, from: number, to: number) {
    const troop = addTroopWith(s, 0, 500, 500);
    for (let y = from; y < to; y += 40) Sim.addWall(s, 1, 510, y, 510, y + 40);
    const wall = s.walls.find((each) => each.y1 <= 500 && each.y2 >= 500)!;
    return { troop, wall };
  }

  test('beside the end of a wall is two turns that lead through', () => {
    const s = openField();
    const { troop, wall } = beforeAWall(s, 300, 540);

    const turns = findGap(s, troop, wall, 900, 500)!;

    expect(turns).toHaveLength(2);
    const [before, behind] = turns;
    expect(before[0]).toBeLessThan(510);
    expect(before[1]).toBeGreaterThan(540);
    expect(behind[0]).toBeGreaterThan(510);
  });

  test('is not found in a long wall', () => {
    const s = openField();
    const { troop, wall } = beforeAWall(s, 300, 700);

    expect(findGap(s, troop, wall, 900, 500)).toBeNull();
  });

  test('is of no use in deep water', () => {
    const s = openField();
    const { troop, wall } = beforeAWall(s, 300, 540);
    s.lakes = [
      [
        [505, 541],
        [900, 541],
        [900, 900],
        [505, 900],
      ],
    ];

    expect(findGap(s, troop, wall, 900, 500)).toBeNull();
  });
});
