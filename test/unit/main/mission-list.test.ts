// What the campaign screen shows after which wins.
import { describe, expect, test } from 'vitest';
import { build, MISSIONS } from '../../../src/campaign.ts';
import type { MissionId } from '../../../src/campaign.ts';
import { missionLine, missionToShow, placeInStory, startLabel } from '../../../src/main/mission-list.ts';
import type { SavedMission, Won } from '../../../src/main/types.ts';

const BLUE = 0;
const LAST = MISSIONS.length;
/** The first so many missions are won. */
const wonFirst = (count: number): Won =>
  Object.fromEntries(MISSIONS.slice(0, count).map(({ id }, i) => [id, { day: i + 1 }]));
const leftAt = (id: MissionId): SavedMission => ({ s: build(id), level: 'normal' });

describe('the campaign opens at', () => {
  test.each([
    { name: 'the first mission', wins: 0, expected: MISSIONS[0].id },
    { name: 'the next one', wins: 7, expected: MISSIONS[7].id },
    { name: 'the last one', wins: LAST - 1, expected: MISSIONS[LAST - 1].id },
    { name: 'the first again, after the last', wins: LAST, expected: MISSIONS[0].id },
  ])('$name after $wins wins', ({ wins, expected }) => {
    expect(missionToShow(undefined, null, wonFirst(wins))).toBe(expected);
  });

  test('the one that was left', () => {
    expect(missionToShow(undefined, leftAt('posts'), wonFirst(5))).toBe('posts');
  });

  test('the one that is asked for, before anything else', () => {
    expect(missionToShow('tea', leftAt('posts'), wonFirst(5))).toBe('tea');
  });
});

describe('the line of missions', () => {
  test.each(Array.from({ length: LAST + 1 }, (_, wins) => wins))('after %i wins', (wins) => {
    const line = missionLine(wonFirst(wins), BLUE);

    expect(line.map(({ id }) => id)).toEqual(MISSIONS.map(({ id }) => id));
    expect(line.filter(({ isWon }) => isWon)).toHaveLength(wins);
    expect(line.filter(({ isOpen }) => isOpen)).toHaveLength(Math.min(wins + 1, LAST));
  });

  test('says which are won, and keeps the names of locked ones to itself', () => {
    const [won, next, locked] = missionLine(wonFirst(1), BLUE);

    expect(won.label).toBe(`Mission 1, ${MISSIONS[0].name}, won`);
    expect(next.label).toBe(`Mission 2, ${MISSIONS[1].name}`);
    expect(locked.label).toBe('Mission 3, locked');
  });

  test.each(Array.from({ length: 8 }, (_, colour) => colour))('nobody in it wears our colour, %i', (own) => {
    // The last colour is what they change into, so whoever wears it keeps it: see `SPARE_COLOR`.
    const spare = 7;
    const colours = missionLine({}, own).map(({ colour }) => colour);

    expect(colours.filter((colour) => colour === own && colour !== spare)).toEqual([]);
  });
});

test('a mission has its chapter and its place', () => {
  expect(placeInStory('crates')).toBe(`Small favours, 1 of ${LAST}`);
  expect(placeInStory('friday')).toBe(`At home, ${LAST} of ${LAST}`);
});

test.each([
  { name: 'new', leftBehind: null, isWon: false, label: 'Start' },
  { name: 'won', leftBehind: null, isWon: true, label: 'Play again' },
  { name: 'left halfway', leftBehind: leftAt('tea'), isWon: false, label: 'Continue day 1' },
  { name: 'won, and left halfway since', leftBehind: leftAt('tea'), isWon: true, label: 'Continue day 1' },
])('the button for a mission that is $name says "$label"', ({ leftBehind, isWon, label }) => {
  expect(startLabel(leftBehind, isWon)).toBe(label);
});
