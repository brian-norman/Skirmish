// What the heads-up display says of the clock and of the players.
import { describe, expect, test } from 'vitest';
import { TEMPERS } from '../../../src/ai.ts';
import {
  classesOf,
  clockHandAngle,
  countTroops,
  describePlayer,
  shortNameFor,
  strengthOf,
} from '../../../src/main/hud-words.ts';
import * as Sim from '../../../src/sim.ts';
import { alone, inTeams, online, onMission } from './small-table.ts';

const [ME, RED, YELLOW] = [0, 1, 2];
const DAY = Sim.RULES.daySeconds;

test.each([
  ['at the beginning of a day', 0, 0],
  ['a quarter into it', DAY / 4, 90],
  ['on any other day', DAY * 3.5, 180],
  ['in half degrees', DAY / 700, 0.5],
])('the hand of the clock %s', (_, seconds, angle) => {
  expect(clockHandAngle(seconds)).toBe(angle);
});

test('troops are counted for everybody', () => {
  const { s } = alone();
  Sim.addTroop(s, ME, 10, 10);
  Sim.addTroop(s, YELLOW, 10, 20);
  Sim.addTroop(s, YELLOW, 10, 30);

  expect(countTroops(s)).toEqual([1, 0, 2, 0]);
});

test('we see how many troops we have room for, and of others only how many they have', () => {
  const viewer = alone();
  const room = Sim.housing(viewer.s, ME);

  expect(strengthOf(viewer, ME, 7)).toBe(`7/${room}`);
  expect(strengthOf(viewer, RED, 7)).toBe('7');
});

describe('the name beside a number', () => {
  test('is that of somebody online, but not our own', () => {
    expect([0, 1, 2].map((player) => shortNameFor(online(), player))).toEqual(['', 'Bob', '']);
  });

  test('is short for a character', () => {
    const viewer = onMission();
    Object.assign(viewer.s.players[RED], { name: 'The Magpie', short: 'Magpie' });

    expect(shortNameFor(viewer, RED)).toBe('Magpie');
  });
});

describe('the classes of a button', () => {
  test.each([
    ['ourselves', ME, 'me '],
    ['our partner', RED, 'mate '],
    ['a rival', YELLOW, ''],
  ])('%s', (_, player, classes) => {
    expect(classesOf(inTeams(), player)).toBe(classes);
  });

  test('all at once', () => {
    const viewer = alone();
    viewer.s.crown = ME;
    Object.assign(viewer.s.players[ME], { alive: false, stand: true });

    expect(classesOf(viewer, ME)).toBe('out me crown stand');
  });
});

describe('a player in words', () => {
  test.each([
    ['ourselves', inTeams(), ME, 'Blue, you: 7 troops'],
    ['our partner', inTeams(), RED, 'Red, on your team: 7 troops'],
    ['a rival', inTeams(), YELLOW, 'Yellow: 7 troops'],
    ['somebody online', online(), RED, 'Bob, Red: 7 troops'],
  ])('%s', (_, viewer, player, words) => {
    expect(describePlayer(viewer, player, 7, null)).toBe(words);
  });

  test('with a way of their own', () => {
    expect(describePlayer(alone(), RED, 7, TEMPERS.raider)).toBe('Red, a raider: 7 troops');
  });

  test('with everything that can happen to them', () => {
    const viewer = alone();
    viewer.s.crown = RED;
    Object.assign(viewer.s.players[RED], { stand: true, siege: viewer.s.t + 5 });

    expect(describePlayer(viewer, RED, 7, null)).toBe(
      'Red: 7 troops, wears the crown, last stand, siege power',
    );
  });

  test('who is out', () => {
    const viewer = alone();
    viewer.s.players[RED].alive = false;

    expect(describePlayer(viewer, RED, 0, null)).toBe('Red: defeated');
  });
});
