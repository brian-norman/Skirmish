// What a computer knows when it gives orders.
import { describe, expect, test } from 'vitest';
import { freeTroops, lookAround } from '../../../src/ai/outlook.ts';
import { RULES } from '../../../src/sim.ts';
import type { Drop } from '../../../src/sim.ts';
import * as Sim from '../../../src/sim.ts';
import { brain, building, duel, field, troops } from './table.ts';

const crateAt = (x: number, y: number): Drop => ({ id: 900, k: 'rush', x, y, at: 0, capBy: -1, cap: 0 });

describe('how many it wants for a building', () => {
  test('its nerve times the defenders, and a few more', () => {
    const s = duel();
    const goal = building(s, 'barracks', 1, 1000, 1000);
    troops(s, 1, 10, 1000, 1050);

    expect(lookAround(s, s.players[0], brain({ nerve: 1.2 })).wantedFor(goal)).toBe(12 + 4);
  });

  test.each([
    ['near a castle', () => ({ castle: true }), 15 + 4],
    ['on a hill', () => ({ hill: true }), 15 + 4],
    ['in a last stand', () => ({ stand: true }), 15 + 4],
    ['with siege power', () => ({ siege: true }), 8 + 4],
  ])('ten defenders %s', (_, how, wanted) => {
    const { castle, hill, stand, siege } = {
      castle: false,
      hill: false,
      stand: false,
      siege: false,
      ...how(),
    };
    const s = duel();
    const goal = s.structs[1];
    if (castle) building(s, 'castle', 1, goal.x, goal.y - 60);
    if (hill) s.hills = [[goal.x, goal.y, 100]];
    if (stand) s.players[1].stand = true;
    if (siege) s.players[0].siege = 100;

    expect(lookAround(s, s.players[0], brain()).wantedFor(goal, 10)).toBe(wanted);
  });
});

describe('who it sees', () => {
  test('rivals in a forest are not there for it', () => {
    const s = duel();
    const rivals = troops(s, 1, 6, 1000, 1000);
    for (const rival of rivals) rival.land = Sim.WOOD;
    expect(lookAround(s, s.players[0], brain()).rivalsNear({ x: 1000, y: 1000 }, 200)).toBe(0);

    for (const rival of rivals) rival.land = 0;
    expect(lookAround(s, s.players[0], brain()).rivalsNear({ x: 1000, y: 1000 }, 200)).toBe(6);
  });

  test.each([
    { tally: true, count: 7 },
    { tally: false, count: 3 },
  ])('rivals on their way to a crate count if it tallies ($tally)', ({ tally, count }) => {
    const s = duel();
    const crate = crateAt(1000, 500);
    troops(s, 1, 3, 1000, 520);
    const coming = troops(s, 1, 4, 1600, 500);
    Sim.order(
      s,
      1,
      coming.map((troop) => troop.id),
      crate.x,
      crate.y,
    );

    expect(lookAround(s, s.players[0], brain({ tally })).rivalsAfter(crate, 100)).toBe(count);
  });
});

test('whoever is taken for an order is no longer free, the nearest first', () => {
  const s = duel();
  const near = troops(s, 0, 3, 400, 1000);
  const far = troops(s, 0, 3, 900, 1000);
  const view = lookAround(s, s.players[0], brain());
  view.free = [...far, ...near];

  const taken = view.takeClosest(s.structs[0], 3);

  expect(taken.toSorted()).toEqual(near.map((troop) => troop.id).toSorted());
  expect(view.free).toEqual(far);
  expect(view.takeClosest(s.structs[0], 99), 'never more than there are').toHaveLength(3);
  expect(view.free).toEqual([]);
});

describe('free hands', () => {
  test('are those who stand still, and are not taking a building, opening a crate or in a wing', () => {
    const s = duel();
    const goal = building(s, 'barracks', -1, 1000, 1000);
    goal.capBy = 0;
    s.drops = [crateAt(1000, 400)];
    const [idle, walking, taking, opening, winging] = [
      troops(s, 0, 1, 500, 1500)[0],
      troops(s, 0, 1, 500, 1600)[0],
      troops(s, 0, 1, goal.x + RULES.barracks.attackRadius - 10, goal.y)[0],
      troops(s, 0, 1, 1010, 400)[0],
      troops(s, 0, 1, 500, 1700)[0],
    ];
    troops(s, 1, 1, 500, 1500);
    walking.moving = true;

    const free = freeTroops(s, s.players[0], [goal, s.structs[1]], new Set([winging.id]));

    expect(free).toEqual([idle]);
    expect(taking.moving || opening.moving).toBe(false);
  });

  test('of those in a forest, only now and then', () => {
    const s = field();
    const [troop] = troops(s, 0, 1, 500, 500);
    troop.land = Sim.WOOD;

    const counts = Array.from({ length: 200 }, () => freeTroops(s, s.players[0], [], null).length);

    const share = counts.filter(Boolean).length / counts.length;
    expect(share).toBeGreaterThan(0.02);
    expect(share).toBeLessThan(0.25);
  });
});
