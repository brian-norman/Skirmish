// How a level, a mind and a temper become one computer: what wins when several of them say something.
import { describe, expect, test } from 'vitest';
import { LEVELS, meet, MINDS, TEMPERS } from '../../../src/ai.ts';
import type { Brain, Temper } from '../../../src/ai.ts';
import { brainOf, dealTemper, settingsFor, withSharpness, withTemper } from '../../../src/ai/brain.ts';
import { brain, field } from './table.ts';

const temper = (habits: Partial<Temper>): Temper => ({ is: 'a test', way: 'Tests', ...habits });

describe('a temper over a level', () => {
  test.each([
    ['nerve', { nerve: 2 }, { nerve: 0.5 }, 1],
    ['share', { share: 0.5 }, { share: 1.4 }, 0.7],
    ['share, never everyone', { share: 0.9 }, { share: 1.4 }, 0.95],
    ['fronts', { fronts: 2 }, { fronts: 2 }, 4],
    ['lurk, if the level never does', {}, { lurk: 3 }, 0],
    ['loot, away altogether', { loot: 1 }, { loot: 0 }, 0],
    ['guard', { guard: 10 }, { guard: 0.5 }, 5],
    ['guard, by six at most', { guard: 14 }, { guard: 0.2 }, 8],
    ['firstRaid, first times and then plus', { firstRaid: 2 }, { early: 0.5, from: 1.5 }, 2.5],
    ['mass, which it replaces', { mass: 0.3 }, { mass: 0.6 }, 0.6],
    ['mass, which stays if it says nothing', { mass: 0.3 }, {}, 0.3],
  ] satisfies [string, Partial<Brain>, Partial<Temper>, number][])(
    'changes %s',
    (name, level, habits, result) => {
      const setting = name.split(',')[0] as 'nerve';

      expect(withTemper(brain(level), temper(habits))[setting]).toBeCloseTo(result, 10);
    },
  );

  test('adds to what the level wants, and leaves the level alone', () => {
    const level = brain({ want: { barracks: 3, wall: 1 } });

    const result = withTemper(level, temper({ want: { wall: -2, castle: 0.5 } }));

    expect(result.want).toEqual({ barracks: 3, wall: -1, castle: 0.5 });
    expect(level.want).toEqual({ barracks: 3, wall: 1 });
  });

  test('brings its own habits, and takes away those of whoever is under it', () => {
    const level = brain({ shy: true, raids: 2 });

    const result = withTemper(level, temper({ likes: { base: 3 }, near: 340 }));

    expect(result).toMatchObject({ likes: { base: 3 }, near: 340, shy: undefined, raids: undefined });
  });
});

describe('how sharp a character is', () => {
  const normal = { ...LEVELS.normal, ...LEVELS.normal.mission };

  test.each([
    ['1 thinks like normal', 1, normal],
    ['0.7 like easy', 0.7, LEVELS.easy],
    ['1.3 like hard', 1.3, LEVELS.hard],
    ['nobody is slower than easy', 0.1, LEVELS.easy],
    ['nor sharper than hard', 9, LEVELS.hard],
  ])('%s', (_, sharpness, level) => {
    const result = withSharpness(brain({ guard: 77 }), sharpness);

    expect(result.think).toBeCloseTo(level.think, 10);
    expect(result.aim).toBeCloseTo(level.aim, 10);
    expect(result.crowd).toBeCloseTo(level.crowd, 10);
    expect(result.guard, 'the rest is up to the level and the mind').toBe(77);
  });

  test('halfway is halfway', () => {
    expect(withSharpness(brain(), 1.15).think).toBeCloseTo((normal.think + LEVELS.hard.think) / 2, 10);
  });
});

describe('the settings of a war', () => {
  test('an ordinary war goes by the level itself, which the instruments change', () => {
    expect(settingsFor(field(), 'hard')).toBe(LEVELS.hard);
  });

  test('a scripted war has no tempers', () => {
    const s = field();
    s.scripted = true;

    expect(settingsFor(s, 'normal')).toMatchObject({ temper: false, share: 0.75, posts: undefined });
  });
});

describe('who a player is', () => {
  test('somebody plain is the level as it is', () => {
    const s = field();

    expect(brainOf(s, s.players[0], brain())).toEqual(brain());
  });

  test('a mind wins over the level, and a sharpness changes only how it thinks', () => {
    const s = field();
    Object.assign(s.players[0], { mind: 'mason', sharp: 0.7 });

    const result = brainOf(s, s.players[0], brain({ guard: 1, posts: 9 }));

    expect(result).toMatchObject({ guard: MINDS.mason.guard, posts: MINDS.mason.posts, stay: true });
    expect(result.think).toBeCloseTo(LEVELS.easy.think, 10);
  });

  test('a mind that nobody knows says nothing', () => {
    const s = field();
    s.players[0].mind = 'stranger';

    expect(brainOf(s, s.players[0], brain({ guard: 3 })).guard).toBe(3);
  });

  test('a temper counts only where there are tempers', () => {
    const s = field();
    s.players[0].temper = 'raider';

    expect(brainOf(s, s.players[0], brain({ temper: true })).raids).toBe(TEMPERS.raider.raids);
    expect(brainOf(s, s.players[0], brain({ temper: false })).raids).toBeUndefined();
  });

  // Missing means that there is no limit, or that it does not have the habit. Everything else has to be a number.
  const NUMBERS = [
    ...['think', 'nerve', 'guard', 'firstRaid', 'share', 'loot', 'aim', 'crowd'],
    ...['wing', 'flee', 'fronts', 'grudge'],
  ] as (keyof Brain)[];
  const everyone = [
    ...Object.keys(TEMPERS).map((name) => ({ name, war: {}, player: { temper: name } })),
    ...Object.keys(MINDS).map((name) => ({ name, war: { scripted: true }, player: { mind: name } })),
  ];

  test.each(Object.keys(LEVELS).flatMap((level) => everyone.map((one) => ({ level, ...one }))))(
    '$name at the level $level has every number it needs',
    ({ level, war, player }) => {
      const s = Object.assign(field(), war);
      Object.assign(s.players[0], player);

      const result = brainOf(s, s.players[0], settingsFor(s, level));

      for (const setting of NUMBERS) expect(result[setting], setting).toSatisfy(Number.isFinite);
      for (const [setting, value] of Object.entries(result)) expect(value, setting).not.toBeNaN();
    },
  );
});

describe('dealing tempers', () => {
  const temperNames = Object.keys(TEMPERS);

  test('everyone gets one that nobody else has, while there are any left', () => {
    const s = field({ players: 8 });

    meet(s);

    const dealt = s.players.map((player) => player.temper);
    expect(dealt.every((name) => temperNames.includes(name!))).toBe(true);
    expect(new Set(dealt).size).toBe(Math.min(8, temperNames.length));
  });

  test.each([
    ['keeps the one they have', { temper: 'warden' }, 'warden'],
    ['a character has none', { mind: 'mason' }, undefined],
  ])('%s', (_, player, result) => {
    const s = field();
    Object.assign(s.players[0], player);

    dealTemper(s, s.players[0]);

    expect(s.players[0].temper).toBe(result);
  });

  test('one from another version is dealt again', () => {
    const s = field();
    s.players[0].temper = 'pirate';

    dealTemper(s, s.players[0]);

    expect(temperNames).toContain(s.players[0].temper);
  });

  test('people get none', () => {
    const s = field();
    s.players[0].ai = false;

    meet(s);

    expect(s.players[0].temper).toBeUndefined();
  });
});
