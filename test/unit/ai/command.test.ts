// The orders of a computer, one situation at a time.
import { describe, expect, test } from 'vitest';
import * as AI from '../../../src/ai.ts';
import type { Brain } from '../../../src/ai.ts';
import { giveOrders } from '../../../src/ai/command.ts';
import { hasSeveralRivals } from '../../../src/ai/targets.ts';
import type { Drop, State } from '../../../src/sim.ts';
import { brain, building, duel, field, isGoingTo, marching, troops } from './table.ts';

const order = (s: State, habits: Partial<Brain> = {}) => giveOrders(s, s.players[0], brain(habits));

describe('with nothing to do', () => {
  test('it orders nothing', () => {
    const s = duel();
    const own = troops(s, 0, 30, 320, 1000);
    const before = JSON.stringify(own);

    order(s, { firstRaid: 1 });

    expect(JSON.stringify(s.troops.toSorted((a, b) => a.id - b.id))).toBe(before);
  });

  test('nor without troops, or without buildings', () => {
    const s = duel();
    order(s);
    s.structs = s.structs.filter((struct) => struct.o !== 0);
    order(s);

    expect(s.troops).toEqual([]);
  });
});

describe('a building in trouble', () => {
  test('gets help, though not more than it takes', () => {
    const s = duel();
    const post = building(s, 'barracks', 0, 800, 1000);
    troops(s, 1, 5, post.x, post.y + 100);
    const own = troops(s, 0, 30, 320, 1000);

    order(s, { firstRaid: 9, alarm: 1.4 });

    expect(own.filter((troop) => isGoingTo(troop, post, 90))).toHaveLength(5 * 1.4 + 2);
  });

  test('gets it at the usual strength from a level that does not say', () => {
    const s = duel();
    const post = building(s, 'barracks', 0, 800, 1000);
    troops(s, 1, 5, post.x, post.y + 100);
    const own = troops(s, 0, 30, 320, 1000);

    order(s, { firstRaid: 9 });

    expect(own.filter((troop) => isGoingTo(troop, post, 90))).toHaveLength(5 * 1.4 + 2);
  });

  test('is given up by the shy, but for their base', () => {
    const s = duel();
    const [home] = s.structs;
    const post = building(s, 'barracks', 0, 800, 1000);
    troops(s, 1, 5, post.x, post.y + 100);
    troops(s, 1, 5, home.x, home.y - 150);
    const own = troops(s, 0, 30, 320, 1300);

    order(s, { firstRaid: 9, shy: true });

    expect(own.some((troop) => isGoingTo(troop, post, 90))).toBe(false);
    expect(own.some((troop) => isGoingTo(troop, home, 90))).toBe(true);
  });

  test('gets help from a teammate too, who keeps a guard', () => {
    const s = field({ players: 3 });
    building(s, 'base', 0, 300, 300);
    const friend = building(s, 'base', 1, 900, 300);
    building(s, 'base', 2, 1700, 1700);
    s.teams = true;
    s.players[1].team = s.players[0].team;
    troops(s, 2, 10, friend.x, friend.y + 100);
    const own = troops(s, 0, 15, 320, 300);

    order(s, { firstRaid: 9, guard: 8 });

    expect(own.filter((troop) => isGoingTo(troop, friend, 90))).toHaveLength(15 - 8);
  });
});

describe('guards', () => {
  test('stay at the base, and whoever is left takes a grey building', () => {
    const s = duel();
    const grey = building(s, 'barracks', -1, 700, 1000);
    troops(s, 0, 20, 320, 1000);

    order(s, { guard: 12 });

    expect(marching(s, 0).filter((troop) => isGoingTo(troop, grey, 90))).toHaveLength(4 + 2);
  });

  test('go to an outpost while there is a third side, and not in a duel', () => {
    const withThree = field({ players: 3 });
    building(withThree, 'base', 0, 300, 300);
    building(withThree, 'base', 1, 1700, 300);
    building(withThree, 'base', 2, 300, 1700);
    const inDuel = field({ players: 2 });
    building(inDuel, 'base', 0, 300, 300);
    building(inDuel, 'base', 1, 1700, 300);
    const posted = [withThree, inDuel].map((s) => {
      const post = building(s, 'barracks', 0, 800, 300);
      troops(s, 0, 20, 320, 300);
      order(s, { keep: 3, firstRaid: 9 });
      return marching(s, 0).filter((troop) => isGoingTo(troop, post, 90)).length;
    });

    expect(posted).toEqual([3, 0]);
  });
});

describe('an attack', () => {
  test('does not begin before the first raid is due', () => {
    const s = duel();
    building(s, 'barracks', 1, 800, 1000);
    troops(s, 0, 30, 320, 1000);

    order(s, { firstRaid: 1 });
    expect(marching(s, 0)).toEqual([]);

    s.t = 1000;
    order(s, { firstRaid: 1 });
    expect(marching(s, 0)).not.toEqual([]);
  });

  test('is not sent at more than it can beat', () => {
    const s = duel();
    const post = building(s, 'barracks', 1, 800, 1000);
    troops(s, 1, 20, post.x, post.y);
    troops(s, 0, 22, 320, 1000);

    order(s, { nerve: 1.5, loot: 0 });

    expect(marching(s, 0).some((troop) => isGoingTo(troop, post))).toBe(false);
  });

  test('is never the idea of somebody who only comes when sent', () => {
    const s = duel();
    building(s, 'barracks', -1, 700, 1000);
    troops(s, 0, 30, 320, 1000);

    order(s, { stay: true });

    expect(marching(s, 0)).toEqual([]);
  });

  test('goes for whoever took something, if it bears a grudge', () => {
    const s = duel();
    const post = building(s, 'barracks', 0, 800, 1000);
    order(s, { grudge: 1.5 });
    expect(s.players[0].had).toContain(post.id);

    post.o = 1;
    order(s, { grudge: 1.5 });

    expect(s.players[0].grudge).toBe(1);
    expect(s.players[0].had).not.toContain(post.id);
  });
});

describe('a crate', () => {
  const crate = (kind: Drop['k'], more: Partial<Drop> = {}): Drop => ({
    ...{ id: 900, k: kind, x: 700, y: 1000, at: 0, capBy: -1, cap: 0 },
    ...more,
  });

  test.each([
    ['gets a squad', crate('rush'), {}, 7],
    ['is left to somebody else by whoever does not care', crate('rush'), { loot: 0 }, 0],
    ['is out of reach', crate('rush'), { reach: 100 }, 0],
    ['of its own hoard is only guarded', crate('rush', { own: 0 }), {}, 0],
    ['gets half of everyone if it is a siege crate', crate('siege'), {}, 15],
    ['on wheels gets a squad too', crate('wagon'), {}, 7],
    ['on wheels is nothing for some tempers', crate('wagon'), { haul: 0 }, 0],
  ] satisfies [string, Drop, Partial<Brain>, number][])('%s', (_, drop, habits, count) => {
    const s = duel();
    s.drops = [drop];
    troops(s, 0, 30, 320, 1000);

    order(s, { firstRaid: 9, ...habits });

    expect(marching(s, 0).filter((troop) => isGoingTo(troop, drop, 120))).toHaveLength(count);
  });
});

test('several rivals are several sides, and not several players', () => {
  const s = field({ players: 3 });
  expect(hasSeveralRivals(s, s.players[0])).toBe(true);

  s.players[2].team = s.players[1].team;
  expect(hasSeveralRivals(s, s.players[0])).toBe(false);

  s.players[2].team = 2;
  s.players[2].alive = false;
  expect(hasSeveralRivals(s, s.players[0])).toBe(false);
});

describe('when it thinks', () => {
  test('is up to its clock, which is in the state', () => {
    const s = duel();
    s.clocks = [1, 0.01];

    AI.step(s, 1 / 30, 'normal');

    expect(s.clocks[0]).toBeCloseTo(1 - 1 / 30, 10);
    expect(s.clocks[1]).toBeGreaterThan(1);
  });

  test('the morning choice does not wait for it', () => {
    const s = duel();
    s.clocks = [99, 99];
    s.players[0].offer = ['castle', 'wall'];

    AI.step(s, 1 / 30, 'normal');

    expect(s.players[0].offer).toBeNull();
  });

  test('is never once the war is over, nor for people', () => {
    const s = duel();
    s.players[0].ai = false;
    s.over = 1;
    const before = JSON.stringify(s);

    AI.step(s, 1 / 30, 'normal');

    expect(JSON.stringify(s)).toBe(before);
  });
});
