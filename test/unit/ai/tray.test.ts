// What a computer does with its tray: the morning's choice, buildings, walls and airstrikes.
import { describe, expect, test } from 'vitest';
import type { Brain } from '../../../src/ai.ts';
import { aimAirstrike } from '../../../src/ai/airstrikes.ts';
import { buildFromTray } from '../../../src/ai/building.ts';
import { chooseMorningPiece } from '../../../src/ai/morning-choice.ts';
import { TEMPERS } from '../../../src/ai/tempers.ts';
import { RULES } from '../../../src/sim.ts';
import type { Inventory, Piece, State } from '../../../src/sim.ts';
import { brain, building, duel, troops } from './table.ts';

const fill = (s: State, inventory: Partial<Inventory>) =>
  Object.assign(s.players[0].inv, { barracks: 0, castle: 0, wall: 0, strike: 0, ...inventory });
const count = (s: State, kind: 'barracks' | 'castle') =>
  s.structs.filter((struct) => struct.o === 0 && struct.k === kind).length;

describe('in the morning', () => {
  const choose = (s: State, first: Piece, second: Piece, habits: Partial<Brain> = {}) => {
    fill(s, {});
    s.players[0].offer = [first, second];
    chooseMorningPiece(s, s.players[0], [first, second], brain(habits));
    return s.players[0].inv;
  };

  test.each([
    ['first', 'barracks', 'wall'],
    ['second', 'wall', 'barracks'],
  ] as const)('barracks are worth more than walls when they come %s', (_, first, second) => {
    expect(choose(duel(), first, second).barracks).toBe(1);
  });

  test('what it has a taste for wins', () => {
    const s = duel();

    expect(choose(s, 'barracks', 'wall', { want: { wall: 5 } }).wall).toBe(RULES.wallBundle);
  });

  test('nobody wants a third castle', () => {
    const s = duel();
    building(s, 'castle', 0, 500, 500);
    building(s, 'castle', 0, 500, 1500);

    expect(choose(s, 'castle', 'strike').strike).toBe(1);
  });
});

describe('building', () => {
  test('without a limit it builds all that it has', () => {
    const s = duel();
    fill(s, { barracks: 4 });

    buildFromTray(s, s.players[0], brain({ posts: undefined }));

    expect(count(s, 'barracks')).toBe(4);
  });

  test('with one it stops there, and goes on with castles', () => {
    const s = duel();
    building(s, 'barracks', 0, 600, 1000);
    building(s, 'barracks', 0, 600, 1300);
    fill(s, { barracks: 1, castle: 1 });

    buildFromTray(s, s.players[0], brain({ posts: 2 }));

    expect(count(s, 'barracks')).toBe(2);
    expect(count(s, 'castle')).toBe(1);
    expect(s.players[0].inv.barracks).toBe(1);
  });

  test('a castle goes on a hill nearby', () => {
    const s = duel();
    s.hills = [[500, 1000, 100]];
    fill(s, { castle: 1 });

    buildFromTray(s, s.players[0], brain());

    const castle = s.structs.find((struct) => struct.k === 'castle')!;
    expect(Math.hypot(castle.x - 500, castle.y - 1000)).toBeLessThan(60);
  });

  test('whoever builds round castles has barracks within reach of one', () => {
    const s = duel();
    fill(s, { castle: 1, barracks: 2 });

    buildFromTray(s, s.players[0], brain({ fort: true }));

    const castle = s.structs.find((struct) => struct.k === 'castle')!;
    const barracks = s.structs.filter((struct) => struct.k === 'barracks');
    expect(barracks).toHaveLength(2);
    for (const { x, y } of barracks) {
      expect(Math.hypot(x - castle.x, y - castle.y)).toBeLessThan(RULES.castle.aura);
    }
  });

  test('what only the temper may place stays in the tray when it finds no use for it', () => {
    const s = duel();
    fill(s, { barracks: 2, castle: 1 });

    buildFromTray(s, s.players[0], brain({ saves: ['barracks'], lay: () => {} }));

    expect(count(s, 'barracks')).toBe(0);
    expect(count(s, 'castle')).toBe(1);
    expect(s.players[0].inv.barracks).toBe(2);
  });

  test('walls go up in one arc, and not with fewer than that takes', () => {
    const s = duel();
    fill(s, { wall: 5 });
    buildFromTray(s, s.players[0], brain());
    expect(s.walls).toHaveLength(0);

    fill(s, { wall: 7 });
    buildFromTray(s, s.players[0], brain());
    expect(s.walls).toHaveLength(6);
  });
});

describe('the builders among the tempers', () => {
  const buildAs = (s: State, name: keyof typeof TEMPERS) =>
    buildFromTray(s, s.players[0], brain({ ...(TEMPERS[name] as Partial<Brain>), guard: 0 }));

  test('the warlord has its camp near the rival', () => {
    const s = duel();
    fill(s, { barracks: 1 });

    buildAs(s, 'warlord');

    const camp = s.structs.find((struct) => struct.k === 'barracks')!;
    expect(1700 - camp.x, 'further away from a last rival').toBeCloseTo(340 * 1.5, 0);
  });

  test('the warden walls in an outpost, once', () => {
    const s = duel();
    building(s, 'barracks', 0, 700, 1000);
    fill(s, { wall: 30 });

    buildAs(s, 'warden');
    expect(s.walls).toHaveLength(10);

    buildAs(s, 'warden');
    expect(s.walls).toHaveLength(10);
  });

  test('the engineer puts its castle ahead of its foremost building', () => {
    const s = duel();
    building(s, 'barracks', 0, 700, 1000);
    fill(s, { castle: 1 });

    buildAs(s, 'engineer');

    const castle = s.structs.find((struct) => struct.k === 'castle')!;
    expect(castle.x).toBeCloseTo(800, 0);
  });
});

describe('an airstrike', () => {
  const strike = (s: State, habits: Partial<Brain> = {}) => {
    fill(s, { strike: 1 });
    aimAirstrike(s, s.players[0], brain({ crowd: 5, ...habits }));
    return s.bombs;
  };

  test('goes to the thickest crowd', () => {
    const s = duel();
    troops(s, 1, 6, 900, 500);
    troops(s, 1, 14, 900, 1500);

    const [bomb] = strike(s);

    expect(Math.hypot(bomb.x - 900, bomb.y - 1500)).toBeLessThan(60);
  });

  test('waits for enough of them', () => {
    const s = duel();
    troops(s, 1, 4, 900, 500);

    expect(strike(s)).toEqual([]);
  });

  test('spares its own', () => {
    const s = duel();
    troops(s, 1, 8, 900, 500);
    troops(s, 0, 2, 900, 520);

    expect(strike(s)).toEqual([]);
  });
});
