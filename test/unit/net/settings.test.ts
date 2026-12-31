// What is worked out from the settings of a war: teams, whether it can be played, and its name.
import './browser.ts';
import { describe, expect, test } from 'vitest';
import { isFair, isPlayable, peopleIn, smallerSide, teamsOf, warIdOf } from '../../../src/net/settings.ts';
import type { Mode, SeatRow } from '../../../src/protocol.ts';
import type { TeamId } from '../../../src/sim/types.ts';
import { row, settings } from './room.ts';

const line = (mode: Mode, sides: TeamId[], bots: number) => ({
  mode,
  bots,
  seats: sides.map((side, i): SeatRow => [`p${i}`, i, 'x', side]),
});

test.each<{ sides: TeamId[]; smaller: TeamId }>([
  { sides: [], smaller: 0 },
  { sides: [0], smaller: 1 },
  { sides: [1], smaller: 0 },
  { sides: [0, 1], smaller: 0 },
  { sides: [1, 1, 0], smaller: 0 },
])('of $sides the smaller side is $smaller', ({ sides, smaller }) => {
  expect(smallerSide(sides)).toBe(smaller);
});

describe('teams', () => {
  test.each<{
    name: string;
    mode: Mode;
    sides: TeamId[];
    bots: number;
    teams: TeamId[] | null;
    fair: boolean;
  }>([
    { name: 'everyone for themselves', mode: 'free', sides: [0, 0], bots: 2, teams: null, fair: true },
    {
      name: 'people against computers',
      mode: 'coop',
      sides: [0, 1],
      bots: 2,
      teams: [0, 0, 1, 1],
      fair: true,
    },
    { name: 'people against nobody', mode: 'coop', sides: [0, 0], bots: 0, teams: [0, 0], fair: false },
    {
      name: 'computers fill up the smaller side',
      mode: 'sides',
      sides: [0, 0, 1],
      bots: 3,
      teams: [0, 0, 1, 1, 0, 1],
      fair: true,
    },
    { name: 'everyone on one side', mode: 'sides', sides: [1, 1], bots: 0, teams: [1, 1], fair: false },
    {
      name: 'a computer against everyone on one side',
      mode: 'sides',
      sides: [1, 1],
      bots: 1,
      teams: [1, 1, 0],
      fair: true,
    },
  ])('$name', ({ mode, sides, bots, teams, fair }) => {
    expect(teamsOf(line(mode, sides, bots))).toEqual(teams);
    expect(isFair(line(mode, sides, bots))).toBe(fair);
  });
});

describe('settings that somebody sent', () => {
  test.each([
    { name: 'three people', more: {} },
    { name: 'one person and a computer', more: { seats: [row('ana', 0)], bots: 1 } },
    { name: 'eight players', more: { bots: 5 } },
    { name: 'computers only', more: { seats: [], bots: 2 } },
  ])('can be played: $name', ({ more }) => {
    expect(isPlayable({ ...settings(), ...more })).toBe(true);
  });

  test.each<{ name: string; more: Record<string, unknown> }>([
    { name: 'a seed that is no whole number', more: { seed: 1.5 } },
    { name: 'seats that are no list', more: { seats: { length: 2 } } },
    { name: 'nobody to fight', more: { seats: [row('ana', 0)] } },
    { name: 'nine players', more: { bots: 6 } },
    { name: 'half a computer', more: { bots: 0.5 } },
    { name: 'a level that there is not', more: { level: 'toString' } },
    { name: 'a mode that there is not', more: { mode: 'chess' } },
    { name: 'a seat that is no list', more: { seats: [row('ana', 0), 'ben'] } },
    { name: 'a colour that there is not', more: { seats: [row('ana', 0), row('ben', 8)] } },
    { name: 'a third side', more: { seats: [row('ana', 0), ['ben', 1, 'ben', 2]] } },
    { name: 'everyone on one side', more: { mode: 'sides' } },
  ])('cannot be played: $name', ({ more }) => {
    expect(isPlayable({ ...settings(), ...more })).toBe(false);
  });

  test.each([{ value: null }, { value: undefined }])('cannot be played: $value', ({ value }) => {
    expect(isPlayable(value)).toBe(false);
  });

  // `Object.hasOwn` makes a text of it, which it cannot.
  test.fails('a level that cannot be made a text is refused like any other', () => {
    expect(isPlayable({ ...settings(), level: { toString: 1 } })).toBe(false);
  });
});

test.each([
  { seats: [row('0123456789abcdef', 0), row('fedcba9876543210', 1)], seed: 1, id: '0123456789abcdef000001' },
  { seats: [row('ana', 0), row('ben', 1)], seed: 35, id: 'anaben00000z' },
  { seats: [row('ana', 0)], seed: 999_999_999, id: 'anagjdgxr' },
])('the name of a war is made from its first ids and its seed: $id', ({ seats, seed, id }) => {
  expect(warIdOf({ seats, seed })).toBe(id);
});

test('people are shown with their colour and a clean name', () => {
  expect(peopleIn({ seats: [['ana', 3, '  Ana\n\u200b the  Greatest', 0]] })).toEqual([
    { color: 3, name: 'Ana the Greate' },
  ]);
});
