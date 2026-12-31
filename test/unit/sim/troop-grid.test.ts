// Finding who is near, by squares. What it answers has to be what asking everyone would.
import { describe, expect, test } from 'vitest';
import { WOOD } from '../../../src/sim/ground/hills-and-woods.ts';
import { RULES } from '../../../src/sim/rules.ts';
import { addTroop } from '../../../src/sim/things.ts';
import {
  CLOSE_SQUARE,
  fillCloseSquares,
  fillTroopGrid,
  nearestRival,
  TROOP_SQUARE,
} from '../../../src/sim/troop-grid.ts';
import type { State, Troop } from '../../../src/sim/types.ts';
import { emptyWar, HEIGHT, teamWar, WIDTH } from './small-war.ts';

/** A crowd of all players, spread evenly but not in rows. */
function withCrowd(war: State, count: number) {
  for (let i = 0; i < count; i++) {
    addTroop(war, i % war.players.length, (i * 379) % WIDTH, (i * 211) % HEIGHT);
  }
  return war;
}

/** The troops of one square, by following its chain. */
function chain(first: number, next: Int32Array) {
  const places: number[] = [];
  for (let place = first; place >= 0; place = next[place]) places.push(place);
  return places;
}

describe('the squares', () => {
  test('hold everyone once, in the order of the list, where they stand', () => {
    const war = withCrowd(emptyWar(3), 500);

    const grid = fillTroopGrid(war);

    const found: number[] = [];
    for (let square = 0; square < grid.cols * grid.rows; square++) {
      const places = chain(grid.head[square], grid.next);
      expect(places).toEqual(places.toSorted((a, b) => a - b));
      for (const place of places) {
        const troop = war.troops[place];
        expect(Math.floor(troop.x / TROOP_SQUARE) * grid.rows + Math.floor(troop.y / TROOP_SQUARE)).toBe(
          square,
        );
      }
      const teams = new Set(places.map((place) => 1 << war.troops[place].o));
      expect(grid.sides[square]).toBe([...teams].reduce((sum, bit) => sum + bit, 0));
      found.push(...places);
    }
    expect(found.toSorted((a, b) => a - b)).toEqual(war.troops.map((_, i) => i));
  });

  test('the small ones hold everyone once too', () => {
    const war = withCrowd(emptyWar(), 300);
    const grid = fillTroopGrid(war);

    fillCloseSquares(grid);

    const found: number[] = [];
    grid.close.forEach((first, square) => {
      for (const place of chain(first, grid.link)) {
        const troop = war.troops[place];
        const expected =
          Math.floor(troop.x / CLOSE_SQUARE) * grid.closeRows + Math.floor(troop.y / CLOSE_SQUARE);
        expect(expected).toBe(square);
        found.push(place);
      }
    });
    expect(found).toHaveLength(war.troops.length);
  });

  test('forget whoever has gone', () => {
    const war = withCrowd(emptyWar(), 100);
    fillCloseSquares(fillTroopGrid(war));
    war.troops.length = 0;

    const grid = fillTroopGrid(war);
    fillCloseSquares(grid);

    expect(grid.head.every((first) => first === -1)).toBe(true);
    expect(grid.sides.every((teams) => teams === 0)).toBe(true);
    expect(grid.close.every((first) => first === -1)).toBe(true);
  });

  test('are made bigger for a bigger crowd', () => {
    const war = withCrowd(emptyWar(), 10);
    const small = fillTroopGrid(war);

    const big = fillTroopGrid(withCrowd(war, 2000));

    expect(small.x.length).toBeLessThan(2010);
    expect(big.x.length).toBeGreaterThanOrEqual(2010);
    expect(big.n).toBe(2010);
  });

  test('take in whoever stands beyond the edge', () => {
    const war = emptyWar();
    const troop = addTroop(war, 0, 10, 10);
    const rival = addTroop(war, 1, 10, 10);
    troop.x = troop.y = -5;
    rival.x = rival.y = -9;

    fillTroopGrid(war);

    expect(nearestRival(war, troop, 20)).toBe(rival);
  });
});

describe('the nearest rival', () => {
  /** Player 0 stands at (100, 100), and somebody else `away` to the right. */
  function meeting(war: State, away: number, owner = 1) {
    const troop = addTroop(war, 0, 100, 100);
    const other = addTroop(war, owner, 100 + away, 100);
    return { war, troop, other };
  }
  const seen = (war: State, troop: Troop, range: number) => {
    fillTroopGrid(war);
    return nearestRival(war, troop, range);
  };

  test('is found in another square, up to the range and not at it', () => {
    const { war, troop, other } = meeting(emptyWar(), 75);

    expect(seen(war, troop, 75.1)).toBe(other);
    expect(seen(war, troop, 75)).toBeNull();
  });

  test('is no teammate, and nobody who has just fallen', () => {
    const friends = meeting(teamWar(0, 1, 0), 10, 2);
    const fallen = meeting(emptyWar(), 10);
    fallen.other.dead = true;

    expect(seen(friends.war, friends.troop, 50)).toBeNull();
    expect(seen(fallen.war, fallen.troop, 50)).toBeNull();
  });

  test('is seen in a forest only from close by', () => {
    const hiding = meeting(emptyWar(), RULES.wood.spot);
    const found = meeting(emptyWar(), RULES.wood.spot - 1);
    hiding.other.land = found.other.land = WOOD;

    expect(seen(hiding.war, hiding.troop, 75)).toBeNull();
    expect(seen(found.war, found.troop, 75)).toBe(found.other);
  });

  test('is the one that asking everyone gives', () => {
    const war = withCrowd(emptyWar(3), 400);
    fillTroopGrid(war);
    const distance = (a: Troop, b: Troop) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

    for (const troop of war.troops) {
      const near = war.troops.filter((other) => other.o !== troop.o && distance(troop, other) < 75 ** 2);
      const nearest = near.sort((a, b) => distance(troop, a) - distance(troop, b))[0];
      const found = nearestRival(war, troop, 75);
      expect(found && distance(troop, found)).toBe(nearest ? distance(troop, nearest) : null);
    }
  });
});
