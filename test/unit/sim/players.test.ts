// Sides, and how much each player has. `ally` is in simulation.test.ts.
import { expect, test } from 'vitest';
import { housing, strength, teamOf, troopCount } from '../../../src/sim/players.ts';
import { NOBODY, RULES } from '../../../src/sim/rules.ts';
import { addStruct, addTroop } from '../../../src/sim/things.ts';
import { emptyWar, teamWar } from './small-war.ts';

test('everyone is on a side, and nobody is on that of nobody', () => {
  const war = teamWar(0, 1, 0);

  expect([0, 1, 2, NOBODY].map((pid) => teamOf(war, pid))).toEqual([0, 1, 0, NOBODY]);
});

test('only what is theirs counts for a player', () => {
  const war = emptyWar();
  addStruct(war, 'base', 0, 200, 200);
  addStruct(war, 'barracks', 0, 400, 200);
  addStruct(war, 'castle', 0, 600, 200);
  addStruct(war, 'base', 1, 200, 600);
  addStruct(war, 'barracks', NOBODY, 400, 600);
  for (const owner of [0, 0, 0, 1]) addTroop(war, owner, 500, 500);

  expect(troopCount(war, 0)).toBe(3);
  expect(troopCount(war, 1)).toBe(1);
  // A castle makes no room for anyone.
  expect(housing(war, 0)).toBe(RULES.base.houses + RULES.barracks.houses);
  expect(strength(war, 0)).toBe(3 + 3 * 8);
  expect(strength(war, 1)).toBe(1 + 8);
});
