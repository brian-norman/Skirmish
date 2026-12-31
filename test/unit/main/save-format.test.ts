// What is kept of a war, and which of what was kept can be gone on with.
import { describe, expect, test } from 'vitest';
import { build } from '../../../src/campaign.ts';
import * as Coach from '../../../src/coach.ts';
import {
  saveKeyOf,
  savedWarOf,
  usableLesson,
  usableLodge,
  usableMission,
  usableTicket,
} from '../../../src/main/save-format.ts';
import type { SavedLesson, SavedLodge, SavedTicket, SavedWar } from '../../../src/main/types.ts';
import * as Sim from '../../../src/sim.ts';
import * as Lesson from '../../../src/tutorial.ts';

const HOUR = 60 * 60 * 1000;
const NOW = 1.8e12;
const asKept = <Value>(value: Value): Value => JSON.parse(JSON.stringify(value));

describe('a saved war', () => {
  const warStats = { war: '7', mode: 'solo', people: 1, rivals: 2, level: 'hard', mission: null } as const;

  test('has the state, the level and what the statistics know, and nothing else', () => {
    const state = Sim.create({ players: 3 });
    const onScreen = { state, level: 'hard' as const, warStats, demo: false, mySeat: 0 };

    expect(savedWarOf(onScreen)).toEqual({ s: { ...state, ev: [] }, level: 'hard', war: warStats });
  });

  test('leaves the events out, and the war on the screen as it is', () => {
    const state = Sim.create({ players: 2 });
    state.ev = [{ k: 'boom', x: 1, y: 2, o: 0 }];

    const saved = savedWarOf({ state, level: 'easy', warStats: null });

    expect(saved.s.ev).toEqual([]);
    expect(state.ev).toHaveLength(1);
  });

  test('goes on exactly as it would have', () => {
    const state = Sim.create({ players: 3, seed: 4 });
    const step = (s: Sim.State, times: number) => {
      for (let i = 0; i < times; i++) Sim.step(s, 1 / 30);
    };
    step(state, 90);
    const resumed = Sim.fit(asKept(savedWarOf({ state, level: 'normal', warStats: null })).s);

    step(state, 90);
    step(resumed, 90);

    expect(Sim.mark(resumed)).toBe(Sim.mark(state));
  });
});

describe('each kind of war has a key of its own', () => {
  test.each([
    { name: 'a single war', state: Sim.create({ players: 2 }), isLesson: false, key: 'skirmish.v1' },
    { name: 'the first war', state: Coach.build(), isLesson: false, key: 'skirmish.first' },
    { name: 'a mission', state: build('tea'), isLesson: false, key: 'skirmish.mission' },
    { name: 'the practice map', state: Lesson.build(false, [0, 1]), isLesson: true, key: 'skirmish.lesson' },
  ])('$name: $key', ({ state, isLesson, key }) => {
    expect(saveKeyOf(state, isLesson)).toBe(key);
  });
});

describe('the way back into an online war', () => {
  // Only these are looked at.
  const ticket = { code: 'WXYZ', go: {}, saved: NOW - HOUR } as SavedTicket;
  test.each([
    { name: 'an hour old', kept: ticket, isUsable: true },
    { name: 'almost six hours old', kept: { ...ticket, saved: NOW - 6 * HOUR + 1 }, isUsable: true },
    { name: 'six hours old', kept: { ...ticket, saved: NOW - 6 * HOUR }, isUsable: false },
    { name: 'without a code', kept: { ...ticket, code: '' }, isUsable: false },
    { name: 'without the settings of the war', kept: { ...ticket, go: undefined }, isUsable: false },
    { name: 'without the time', kept: { ...ticket, saved: undefined }, isUsable: false },
    { name: 'not there', kept: null, isUsable: false },
  ])('$name: $isUsable', ({ kept, isUsable }) => {
    expect(usableTicket(kept as SavedTicket | null, NOW)).toBe(isUsable ? kept : null);
  });
});

describe('the way back to our own room', () => {
  const lodge = { code: 'HOST', key: 'secret', saved: NOW - HOUR } as SavedLodge;
  test.each([
    { name: 'an hour old', kept: lodge, isUsable: true },
    { name: 'three hours old', kept: { ...lodge, saved: NOW - 3 * HOUR }, isUsable: false },
    { name: 'without the key', kept: { ...lodge, key: '' }, isUsable: false },
    { name: 'not there', kept: null, isUsable: false },
  ])('$name: $isUsable', ({ kept, isUsable }) => {
    expect(usableLodge(kept, NOW)).toBe(isUsable ? kept : null);
  });
});

describe('a lesson that was left', () => {
  const lesson: SavedLesson = { s: Lesson.build(false, [0, 1]), level: 'easy', step: 'wood' };

  test('goes on while its step is there', () => {
    expect(usableLesson(lesson)).toBe(lesson);
  });

  test.each([
    { name: 'a step that is no more', kept: { ...lesson, step: 'swim' } },
    { name: 'no map', kept: { ...lesson, s: undefined } },
    { name: 'nothing', kept: null },
  ])('is passed over with $name', ({ kept }) => {
    expect(usableLesson(kept as SavedLesson | null)).toBeNull();
  });
});

describe('a mission that was left', () => {
  const left = (): SavedWar => asKept({ s: build('crates'), level: 'normal' });

  test('goes on', () => {
    const saved = left();

    expect(usableMission(saved)).toBe(saved);
  });

  test.each<{ name: string; spoil: (saved: SavedWar) => unknown }>([
    { name: 'the mission', spoil: ({ s }) => Object.assign(s.mission!, { id: 'hoard' }) },
    { name: 'a character', spoil: ({ s }) => Object.assign(s.players[1], { mind: 'nobody' }) },
    { name: 'a kind of building', spoil: ({ s }) => Object.assign(s.structs[0], { k: 'nothing' }) },
  ])('is passed over once $name is no more', ({ spoil }) => {
    const saved = left();
    spoil(saved);

    expect(usableMission(saved)).toBeNull();
  });

  test('is none if it is an ordinary war, or nothing', () => {
    expect(usableMission({ s: Sim.create({ players: 2 }), level: 'easy' })).toBeNull();
    expect(usableMission(null)).toBeNull();
  });
});
