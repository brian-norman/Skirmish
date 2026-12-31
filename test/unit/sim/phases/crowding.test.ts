// How neighbours push each other apart.
import { expect, test } from 'vitest';
import type { State, Troop } from '../../../../src/sim.ts';
import { jostle, PUSH } from '../../../../src/sim/phases/crowding.ts';
import { fillCloseSquares, fillTroopGrid } from '../../../../src/sim/troop-grid.ts';
import { addTroopWith, openField } from './field.ts';

/** How the troop is pushed, or null when nobody is near. */
function pushOn(s: State, troop: Troop, jumped = false) {
  const grid = fillTroopGrid(s);
  fillCloseSquares(grid);
  grid.reach = 12.1;
  return jostle(grid, s.troops.indexOf(troop), troop, jumped) ? [PUSH[0], PUSH[1]] : null;
}

test("nobody within arm's reach pushes nobody", () => {
  const s = openField();
  const troop = addTroopWith(s, 0, 500, 500);
  addTroopWith(s, 0, 512, 500);

  expect(pushOn(s, troop)).toBeNull();
});

test('two push each other straight apart, the harder the nearer they are', () => {
  const s = openField();
  const left = addTroopWith(s, 0, 500, 500);
  const right = addTroopWith(s, 1, 503, 500);

  expect(pushOn(s, left)).toEqual([-0.75, 0]);
  expect(pushOn(s, right)).toEqual([0.75, 0]);
  right.x = 509;
  expect(pushOn(s, left)).toEqual([-0.25, 0]);
});

test('two on the same spot part all the same', () => {
  const s = openField();
  const one = addTroopWith(s, 0, 500, 500);
  const other = addTroopWith(s, 0, 500, 500);

  expect(pushOn(s, one)).not.toEqual([0, 0]);
  expect(pushOn(s, one)).not.toEqual(pushOn(s, other));
});

test('looking wider gives the same sum, to the last digit', () => {
  const s = openField();
  for (let i = 0; i < 60; i++) addTroopWith(s, 0, 500 + ((i * 37) % 41), 500 + ((i * 23) % 43));

  for (const troop of s.troops) expect(pushOn(s, troop, true)).toEqual(pushOn(s, troop));
});
