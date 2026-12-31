// What players are called, and who is on whose side.
import { describe, expect, test } from 'vitest';
import { isTeammateOf, listInWords, nameFor, teamFor, temperIn } from '../../../src/main/player-names.ts';
import { NOBODY } from '../../../src/sim.ts';
import { alone, firstWar, inTeams, online, onlineInTeams, onMission } from './small-table.ts';

describe('nameFor', () => {
  test.each([
    ['ourselves', alone(), 0, 'You'],
    ['ourselves in another seat', alone(2), 2, 'You'],
    ['a rival, by their colour', alone(), 1, 'Red'],
    ['somebody online, by their name', online(), 1, 'Bob'],
    ['ourselves online', online(1), 1, 'You'],
    ['a computer online, by its colour', online(), 2, 'Yellow'],
    ['nobody', alone(), NOBODY, 'Nobody'],
    ['a seat that is not there', alone(), 9, 'Nobody'],
  ])('%s', (_, viewer, player, name) => {
    expect(nameFor(viewer, player)).toBe(name);
  });

  test('a character of the campaign, by their full name', () => {
    const viewer = onMission();
    viewer.s.players[1].name = 'The Magpie';

    expect(nameFor(viewer, 1)).toBe('The Magpie');
  });

  test('a long name is left as it is', () => {
    const name = 'Somebody with a very long name indeed';

    expect(nameFor({ ...online(), names: ['Ann', name] }, 1)).toBe(name);
  });
});

test.each([
  ['ourselves', inTeams(), 0, false],
  ['our partner', inTeams(), 1, true],
  ['a rival', inTeams(), 2, false],
  ['our partner, from another seat', inTeams(3), 2, true],
  ['anybody in a war without teams', alone(), 1, false],
])('on our team: %s', (_, viewer, player, isTeammate) => {
  expect(isTeammateOf(viewer, player)).toBe(isTeammate);
});

test.each([
  [['Red'], 'Red'],
  [['Red', 'Blue'], 'Red and Blue'],
  [['Red', 'Blue', 'Green'], 'Red, Blue and Green'],
])('%j in a sentence', (names, words) => {
  expect(listInWords(names)).toBe(words);
});

describe('teamFor', () => {
  test.each([
    ['our own team', inTeams(), 1, 'You and Red'],
    ['ourselves first, whatever our seat', inTeams(1), 0, 'You and Blue'],
    ['the other team, by seat', inTeams(), 3, 'Yellow and Green'],
    ['people by their names', onlineInTeams(2), 1, 'Ann and Bob'],
    ['somebody without a team', alone(), 2, 'Yellow'],
  ])('%s', (_, viewer, player, words) => {
    expect(teamFor(viewer, player)).toBe(words);
  });
});

describe('temperIn', () => {
  test('a computer in an ordinary war has the way it was dealt', () => {
    const { s } = alone();
    s.players[1].temper = 'raider';

    expect(temperIn(s, 1)?.is).toBe('a raider');
  });

  test.each([
    ['a person', () => alone().s, false, 'raider'],
    ['a computer that was dealt none', () => alone().s, true, undefined],
    ['a computer with one that is no more', () => alone().s, true, 'pirate'],
    ['the rival of the first war', () => firstWar().s, true, 'raider'],
    ['a character in a mission', () => onMission().s, true, 'raider'],
  ])('%s has none', (_, war, ai, temper) => {
    const s = war();
    Object.assign(s.players[1], { ai, temper });

    expect(temperIn(s, 1)).toBeNull();
  });
});
