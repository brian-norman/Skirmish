// How walls wear at dawn, and how they are mended.
import { describe, expect, test } from 'vitest';
import { RULES } from '../../../src/sim/rules.ts';
import { addStruct, addTroop, addWall } from '../../../src/sim/things.ts';
import type { State } from '../../../src/sim/types.ts';
import { crumble, keepRubble, mendGate, mendWalls, rings } from '../../../src/sim/walls.ts';
import { emptyWar, teamWar } from './small-war.ts';

/** The base of player 0 at (500, 400), and its ring of walls. */
function baseWithRing(war: State) {
  addStruct(war, 'base', 0, 500, 400);
  mendGate(war, 0);
  return war;
}

describe('a wall rings a base', () => {
  test.each([
    ['when it is part of the gate', 0, 640, true],
    ['not when it stands further out', 0, 645, false],
    ['when the base is of a teammate', 2, 640, true],
    ['not when the base is of a rival', 1, 640, false],
  ])('%s', (_, owner, x, isRing) => {
    const war = teamWar(0, 1, 0);
    addStruct(war, 'base', 0, 500, 400);

    expect(rings(war, addWall(war, owner, x, 380, x, 420))).toBe(isRing);
  });
});

describe('at dawn', () => {
  function threeWalls() {
    const war = emptyWar();
    addStruct(war, 'base', 0, 500, 400);
    const ring = addWall(war, 0, 632, 380, 632, 420);
    const open = addWall(war, 0, 100, 100, 140, 100);
    const worn = addWall(war, 0, 100, 200, 140, 200);
    worn.hp = RULES.wall.wear;
    return { war, ring, open, worn };
  }

  test('walls in the open wear, and fall when nothing is left', () => {
    const { war, ring, open } = threeWalls();

    crumble(war);

    expect(war.walls).toEqual([ring, open]);
    expect([ring.hp, open.hp]).toEqual([RULES.wall.hp, RULES.wall.hp - RULES.wall.wear]);
    expect(war.ev).toEqual([{ k: 'break', x: 120, y: 200, o: 0 }]);
  });

  test('all of them wear in the endgame', () => {
    const { war, ring, open } = threeWalls();
    war.final = 0;

    crumble(war);

    expect([ring.hp, open.hp]).toEqual([RULES.wall.hp - RULES.final.wear, RULES.wall.hp - RULES.final.wear]);
  });
});

describe('a player who mends', () => {
  /** A wall of player 0 has been broken. */
  function broken(mends: boolean) {
    const war = emptyWar();
    war.players[0].mends = mends;
    const wall = addWall(war, 0, 480, 400, 520, 400);
    keepRubble(war, wall);
    war.walls = [];
    return war;
  }

  test('keeps the plan of a broken wall, and nobody else does', () => {
    expect(broken(true).players[0].rubble).toEqual([[480, 400, 520, 400]]);
    expect(broken(false).players[0].rubble).toBeUndefined();
  });

  test('has it back, and the others whole', () => {
    const war = broken(true);
    const worn = addWall(war, 0, 100, 100, 140, 100);
    worn.hp = 1;

    mendWalls(war, war.players[0]);

    expect(worn.hp).toBe(RULES.wall.hp);
    expect(war.walls[1]).toMatchObject({ o: 0, x1: 480, y1: 400, x2: 520, y2: 400, hp: RULES.wall.hp });
    expect(war.players[0].rubble).toEqual([]);
    expect(war.ev).toEqual([{ k: 'mend', o: 0, n: 1 }]);
  });

  test('waits while a rival stands there', () => {
    const war = broken(true);
    addTroop(war, 1, 500, 400 + RULES.mend.clear - 1);

    mendWalls(war, war.players[0]);

    expect(war.walls).toEqual([]);
    expect(war.players[0].rubble).toHaveLength(1);
    expect(war.ev).toEqual([]);
  });

  test('gives it up where something else stands now', () => {
    const war = broken(true);
    addStruct(war, 'barracks', 0, 500, 400);

    mendWalls(war, war.players[0]);

    expect(war.walls).toEqual([]);
    expect(war.players[0].rubble).toEqual([]);
  });
});

describe('the ring round a base', () => {
  test('is closed', () => {
    const war = baseWithRing(emptyWar());

    expect(war.walls).toHaveLength(RULES.gate.segments);
    war.walls.forEach((wall, i) => {
      const next = war.walls[(i + 1) % war.walls.length];
      expect(wall.x2).toBeCloseTo(next.x1, 9);
      expect(wall.y2).toBeCloseTo(next.y1, 9);
      expect(rings(war, wall)).toBe(true);
    });
  });

  test('is made whole, and only its gaps are filled', () => {
    const war = baseWithRing(emptyWar());
    const kept = war.walls.slice(1);
    kept[0].hp = 1;
    war.walls = [...kept];

    mendGate(war, 0);

    expect(war.walls).toHaveLength(RULES.gate.segments);
    expect(war.walls.slice(0, -1)).toEqual(kept);
    expect(kept[0].hp).toBe(RULES.wall.hp);
  });

  test('stays open where a rival stands', () => {
    const war = emptyWar();
    addTroop(war, 1, 500 + RULES.gate.radius, 400 + 20);

    baseWithRing(war);

    expect(war.walls).toHaveLength(RULES.gate.segments - 1);
  });

  test('is of no use without a base', () => {
    const war = emptyWar();

    mendGate(war, 0);

    expect(war.walls).toEqual([]);
  });
});
