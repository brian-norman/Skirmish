// The orders that only some tempers give.
import { describe, expect, test } from 'vitest';
import { TEMPERS } from '../../../src/ai.ts';
import type { Brain } from '../../../src/ai.ts';
import { giveOrders } from '../../../src/ai/command.ts';
import * as Sim from '../../../src/sim.ts';
import type { Drop, State } from '../../../src/sim.ts';
import { brain, building, duel, field, isGoingTo, marching, troops } from './table.ts';

const orderAs = (s: State, name: keyof typeof TEMPERS, habits: Partial<Brain> = {}) => {
  const { likes, sly, raids, near, first, act, shy } = TEMPERS[name] as Partial<Brain>;
  giveOrders(s, s.players[0], brain({ likes, sly, raids, near, first, act, shy, fronts: 0, ...habits }));
};

/** Three bases in the corners, so that there is a third side. */
function threeSides() {
  const s = field({ players: 3 });
  building(s, 'base', 0, 300, 300);
  building(s, 'base', 1, 1700, 300);
  building(s, 'base', 2, 300, 1700);
  return s;
}

describe('the raider', () => {
  const outposts = (guards: number[]) => {
    const s = duel();
    const posts = guards.map((count, i) => {
      const post = building(s, 'barracks', 1, 700 + i * 100, 300 + i * 500);
      troops(s, 1, count, post.x, post.y + 30);
      return post;
    });
    return { s, posts };
  };

  test('sends small squads to several badly guarded outposts at once', () => {
    const { s, posts } = outposts([0, 7, 2]);
    troops(s, 0, 30, 320, 1000);

    orderAs(s, 'raider');

    const squads = posts.map((post) => marching(s, 0).filter((troop) => isGoingTo(troop, post)).length);
    expect(squads).toEqual([4, 0, 7]);
  });

  test('has no more out than its number', () => {
    const { s } = outposts([0, 0, 0]);
    troops(s, 0, 40, 320, 1000);

    orderAs(s, 'raider', { raids: 1 });

    expect(marching(s, 0)).toHaveLength(4);
  });

  test('raids no longer in the endgame', () => {
    const { s } = outposts([0, 0, 0]);
    s.final = 0;
    troops(s, 0, 30, 320, 1000);

    orderAs(s, 'raider');

    expect(marching(s, 0)).toEqual([]);
  });
});

describe('the warlord', () => {
  const withCamp = (count: number) => {
    const s = threeSides();
    const camp = building(s, 'barracks', 0, 1300, 300);
    const own = troops(s, 0, count, 320, 300);
    return { s, camp, own };
  };

  test('calls half its army to the camp', () => {
    const { s, camp, own } = withCamp(20);
    troops(s, 1, 20, 1700, 350);

    orderAs(s, 'warlord');

    expect(own.filter((troop) => isGoingTo(troop, camp))).toHaveLength(10);
  });

  test('storms the base with everyone once it has twice what that takes', () => {
    const { s, own } = withCamp(20);
    troops(s, 1, 6, 1700, 350);

    orderAs(s, 'warlord');

    expect(own.filter((troop) => isGoingTo(troop, s.structs[1], 100))).toHaveLength(20);
  });

  test('gathers nobody against a last rival', () => {
    const { s } = withCamp(20);
    s.structs.splice(2, 1);

    orderAs(s, 'warlord');

    expect(marching(s, 0)).toEqual([]);
  });
});

describe('the prowler', () => {
  const inForest = (count: number) => {
    const s = duel();
    s.woods = [[800, 1000, 80]];
    const own = troops(s, 0, count, 790, 990);
    for (const troop of own) troop.land = Sim.WOOD;
    troops(s, 0, 5, 320, 1000); // it only thinks of attacks with some free hands at home
    return { s, own };
  };

  test('falls on whoever passes the forest', () => {
    const { s, own } = inForest(6);
    const [prey] = troops(s, 1, 1, 900, 1000);
    prey.moving = true;

    orderAs(s, 'prowler');

    expect(own.every((troop) => isGoingTo(troop, { x: 900, y: 1000 }))).toBe(true);
  });

  test('strikes a building nearby when there are enough', () => {
    const { s, own } = inForest(6);
    const post = building(s, 'barracks', 1, 1100, 1000);

    orderAs(s, 'prowler');

    expect(own.every((troop) => isGoingTo(troop, post))).toBe(true);
  });

  test('moves to a forest near a rival', () => {
    const s = duel();
    s.woods = [
      [400, 1300, 80],
      [1400, 1000, 80],
    ];
    building(s, 'barracks', 1, 1500, 1200);
    const own = troops(s, 0, 20, 320, 1000);

    orderAs(s, 'prowler');

    expect(own.filter((troop) => isGoingTo(troop, { x: 1400, y: 1000 }))).toHaveLength(14);
  });
});

describe('the looter', () => {
  const crate: Drop = { id: 900, k: 'rush', x: 900, y: 1000, at: 9, capBy: -1, cap: 0 };

  test('sets out for a crate before it lands, and takes them out of whatever else they were at', () => {
    const s = duel();
    const own = troops(s, 0, 12, 800, 1000);
    const ids = own.map((troop) => troop.id);
    Sim.order(s, 0, ids, 1500, 1000);
    s.players[0].plans = [{ to: s.structs[1].id, ids, wing: [], at: null, by: 0 }];
    s.drops = [{ ...crate }];

    orderAs(s, 'looter', { loot: 0 });

    expect(own.filter((troop) => isGoingTo(troop, crate))).toHaveLength(9);
    expect(s.players[0].plans[0].ids).toHaveLength(3);
  });

  test('lets those go home who are on their way there', () => {
    const s = duel();
    const own = troops(s, 0, 12, 800, 1000);
    Sim.order(
      s,
      0,
      own.map((troop) => troop.id),
      300,
      1000,
    );
    s.drops = [{ ...crate }];

    orderAs(s, 'looter', { loot: 0 });

    expect(own.some((troop) => isGoingTo(troop, crate))).toBe(false);
  });
});
