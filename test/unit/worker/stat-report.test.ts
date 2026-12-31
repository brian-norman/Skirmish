// Which reports about wars are stored, and what of them (worker/stat-report.ts). .claude/rules/stats.md says what players are promised.
import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import type { StatEnd, StatProgress, StatReport } from '../../../src/protocol.ts';
import { readReport, rowOf, saysTooLong } from '../../../worker/stat-report.ts';

const NOW = 1_800_000_000;
const start: StatReport = {
  war: 'aaaaaaaa',
  player: 'pppppppp',
  device: 'phone',
  mode: 'solo',
  people: 1,
  rivals: 3,
  level: 'normal',
  mission: null,
};
const so: StatProgress = {
  seconds: 50,
  played: 60,
  quiet: 0,
  foes: 3,
  map: 'bay,lakes',
  picks: 'bc',
  story: 'u.1.2.0,c.1.0.0',
  tempers: 'raider,warlord,looter',
  beat: 'raider',
  two: '40.30.61',
  acts: 7,
  stand: '12.40',
};
const end: StatEnd = { won: true, days: 4, kills: 9, taken: 3, gave: false };

const emptyRow = {
  war: 'aaaaaaaa',
  player: 'pppppppp',
  mode: 'solo',
  people: 1,
  rivals: 3,
  level: 'normal',
  mission: null,
  started: NOW,
  ended: null,
  won: null,
  days: null,
  kills: null,
  taken: null,
  gave: null,
  seconds: null,
  played: null,
  quiet: null,
  foes: null,
  map: null,
  picks: null,
  story: null,
  device: 'phone',
  tempers: null,
  beat: null,
  two: null,
  quit: null,
  acts: null,
  stand: null,
};

describe('what is stored', () => {
  test('of a war that starts', () => {
    expect(rowOf(start, NOW)).toEqual(emptyRow);
  });

  test.each(['hidden', 'menu', 'new'] as const)('of one that somebody left: %s', (quit) => {
    expect(rowOf({ ...start, quit, so }, NOW)).toEqual({ ...emptyRow, ...so, quit });
  });

  test('of one that ended, with yes and no as 1 and 0', () => {
    expect(rowOf({ ...start, so, end }, NOW)).toEqual({
      ...emptyRow,
      ...so,
      ended: NOW,
      won: 1,
      days: 4,
      kills: 9,
      taken: 3,
      gave: 0,
    });
  });

  test('of a page from before the newer fields', () => {
    const { device, ...oldStart } = start;
    const { tempers, beat, two, acts, stand, ...oldProgress } = so;
    const { gave, ...oldEnd } = end;

    expect(rowOf({ ...oldStart, so: oldProgress, end: oldEnd }, NOW)).toMatchObject({
      device: null,
      tempers: null,
      beat: null,
      two: null,
      quit: null,
      acts: null,
      stand: null,
      gave: null,
      won: 1,
    });
  });

  test('is nothing that was not asked for, such as who somebody is', () => {
    const personal = { name: 'Ana', code: 'abcd', ip: '192.0.2.1' };

    const row = rowOf(
      { ...start, ...personal, so: { ...so, ...personal }, end: { ...end, ...personal } },
      NOW,
    );

    expect(Object.keys(row ?? {}).toSorted()).toEqual(Object.keys(emptyRow).toSorted());
    for (const secret of Object.values(personal)) expect(Object.values(row ?? {})).not.toContain(secret);
  });
});

describe('what is refused', () => {
  test.each([
    { name: 'no object', report: 'war' },
    { name: 'a list', report: [] },
    { name: 'a short number for the war', report: { ...start, war: 'x' } },
    { name: 'a player with odd letters', report: { ...start, player: "a' OR 1=1" } },
    { name: 'an unknown kind of war', report: { ...start, mode: 'odd' } },
    { name: 'a kind of war in a list', report: { ...start, mode: ['solo'] } },
    { name: 'nobody', report: { ...start, people: 0 } },
    { name: 'eight rivals', report: { ...start, rivals: 8 } },
    { name: 'more people than players', report: { ...start, people: 5 } },
    { name: 'a level that every object has', report: { ...start, level: 'toString' } },
    { name: 'a mission with odd letters', report: { ...start, mission: '<b>' } },
    { name: 'an unknown device', report: { ...start, device: 'fridge' } },
    { name: 'an unknown way of leaving', report: { ...start, quit: 'bored', so } },
    { name: 'false for how it went', report: { ...start, so: false } },
    { name: 'a number for how it ended', report: { ...start, end: 5 } },
  ])('$name', ({ report }) => {
    expect(rowOf(report, NOW)).toBeNull();
  });

  test.each<Record<string, unknown>>([
    { seconds: -1 },
    { played: 1.5 },
    { quiet: 1e6 + 1 },
    { foes: 8 },
    { map: 'bay' },
    { picks: 'xx' },
    { picks: 'bc'.repeat(41) },
    { story: '<b>' },
    { story: 'u'.repeat(3001) },
    { tempers: 'a,<b>' },
    { beat: 'x y' },
    { two: '1.2' },
    { acts: -1 },
    { stand: '5' },
  ])('a war that went like %j', (wrong) => {
    expect(rowOf({ ...start, so: { ...so, ...wrong } }, NOW)).toBeNull();
  });

  test.each<Record<string, unknown>>([
    { won: 1 },
    { days: 0 },
    { days: 1.5 },
    { kills: -1 },
    { taken: null },
    { gave: 'yes' },
  ])('a war that ended with %j', (wrong) => {
    expect(rowOf({ ...start, end: { ...end, ...wrong } }, NOW)).toBeNull();
  });

  test('nothing makes it throw', async () => {
    await fc.assert(
      fc.property(fc.anything(), fc.anything(), fc.anything(), (report, progress, ending) => {
        expect(() => rowOf(report, NOW)).not.toThrow();
        expect(() => rowOf({ ...start, so: progress, end: ending }, NOW)).not.toThrow();
      }),
    );
  });
});

describe('text', () => {
  const text = JSON.stringify(start);

  test('of 4000 letters is read, and one more is too long', () => {
    expect(readReport(text.padEnd(4000), NOW)).toEqual(emptyRow);
    expect(readReport(text.padEnd(4001), NOW)).toBeNull();
  });

  test('that is not JSON makes no sense', () => {
    expect(readReport('nonsense', NOW)).toBeNull();
  });

  test.each([
    { header: '0', tooLong: false },
    { header: '4000', tooLong: false },
    { header: '4001', tooLong: true },
    { header: 'nonsense', tooLong: true },
  ])('with $header as its length is too long: $tooLong', ({ header, tooLong }) => {
    expect(saysTooLong(header)).toBe(tooLong);
  });

  // Known bug: a missing header counts as 0, so a text of any length is taken in before it is measured.
  test.fails('KNOWN BUG: a report that does not say its length is refused before it is read', () => {
    expect(saysTooLong(null)).toBe(true);
  });
});
