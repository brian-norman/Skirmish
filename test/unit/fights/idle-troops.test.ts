// Idle troops help nearby, pull down rival walls next to them, go home afterwards, and do not wander off to things far away.
import './other-rules.ts';
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import type { State, WallId } from '../../../src/sim.ts';
import {
  addCopies,
  addQuietBuilding,
  baseOf,
  inRows,
  keepOnlyBases,
  levelWar,
  middleOf,
  run,
  send,
  stopTraining,
  strayed,
  troopsOf,
} from '../../support/staged-war.ts';

const WE = 0;
const THEY = 1;

const expectEveryoneHome = (s: State) => {
  expect(troopsOf(s, WE).filter((troop) => strayed(troop) >= 20)).toEqual([]);
};

describe('with rivals about', () => {
  /**
   * We have the troops of the first day, and an outpost 200 from our base. Five rivals walk to a place this far from the base in the same direction,
   * and nearly a minute goes by.
   */
  function visitOfFive(farFromBase: number) {
    const s = levelWar({ players: 2, seed: 7 });
    const [model] = s.troops;
    keepOnlyBases(s);
    stopTraining(s);
    const base = baseOf(s, WE);
    const inwards = base.x < s.w / 2 ? 1 : -1;
    const outpost = addQuietBuilding(s, 'barracks', WE, [base.x + inwards * 200, base.y]);
    s.troops = troopsOf(s, WE);
    const five = addCopies(s, model, THEY, inRows(5, [base.x + inwards * (farFromBase + 120), base.y], 4));
    send(s, THEY, five, [base.x + inwards * farFromBase, base.y]);
    let furthest = 0;
    run(s, 50, () => {
      for (const troop of troopsOf(s, WE)) furthest = Math.max(furthest, strayed(troop));
    });
    return { s, outpost, furthest };
  }

  test('they drive off five who raid an outpost near the base, and go home', () => {
    const { s, outpost, furthest } = visitOfFive(200);

    expect(outpost.o).toBe(WE);
    expect(Sim.troopCount(s, THEY)).toBe(0);
    expect(furthest).toBeGreaterThan(60);
    expectEveryoneHome(s);
  });

  test('they leave five alone who stand about far away', () => {
    const { s, furthest } = visitOfFive(620);

    expect(Sim.troopCount(s, THEY)).toBe(5);
    expect(furthest).toBeLessThan(60);
    expectEveryoneHome(s);
  });
});

describe('with nothing else to do, next to a rival wall', () => {
  /** Eight of ours in the middle of the map, with a rival wall close to them, one far away and one of our own. */
  function wallsAround() {
    const s = levelWar({ players: 2, seed: 7 });
    const [model] = s.troops;
    keepOnlyBases(s);
    stopTraining(s);
    s.walls = [];
    s.troops = [];
    const [x, y] = middleOf(s);
    addCopies(s, model, WE, inRows(8, [x, y], 4));
    for (const player of s.players) player.inv.wall = 9;
    const addWallAt = (owner: number, wallX: number) =>
      Sim.placeWall(s, owner, { x1: wallX, y1: y - 20, x2: wallX, y2: y + 20 })!; // the ground is free
    const near = addWallAt(THEY, x + 95);
    const far = addWallAt(THEY, x + 320);
    const own = addWallAt(WE, x + 160);
    return { s, model, near, far, own };
  }
  const standing = (s: State): WallId[] => s.walls.map((wall) => wall.id);

  test('they pull it down, but not one far away or their own', () => {
    const { s, far, own } = wallsAround();

    run(s, 32);

    expect(standing(s)).toEqual([far.id, own.id]);
  });

  test('they walk back afterwards', () => {
    const { s, near } = wallsAround();

    run(s, 38);

    expect(standing(s)).not.toContain(near.id);
    expectEveryoneHome(s);
  });

  test('they see to rivals first, and touch no wall while any are close', () => {
    const { s, model, near } = wallsAround();
    const [x, y] = middleOf(s);
    addCopies(s, model, THEY, inRows(6, [x - 70, y - 5], 4));
    let stepsWithRivals = 0;

    run(s, 3, () => {
      if (Sim.troopCount(s, THEY) === 0) return;
      stepsWithRivals++;
      expect(near.hp).toBe(Sim.RULES.wall.hp);
    });

    expect(stepsWithRivals).toBeGreaterThan(0);
  });

  test('an order comes before all that', () => {
    const { s } = wallsAround();
    send(s, WE, s.troops, [300, 300]);

    run(s, 1);

    expect(s.troops.filter((troop) => !troop.moving)).toEqual([]);
  });
});
