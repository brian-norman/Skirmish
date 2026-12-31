// The words of the rules page (src/guide/pages.ts). How they look, and that they fit a phone, is up to test/pages/play.test.ts.
import { describe, expect, test } from 'vitest';
import type { Page } from '../../../src/guide/pages.ts';
import { PAGES, WORDS } from '../../../src/guide/pages.ts';
import { RULES } from '../../../src/sim.ts';

/** The most words in a line, as in play.test.ts. */
const WORDS_IN_LINE = 34;
const { final, crown, supply, wagon, base, barracks } = RULES;

const words = (text: string) => text.split(/\s+/).length;
const textsOf = (page: Page) => [
  page.title,
  page.intro ?? '',
  ...(page.lines ?? []).flatMap(([name, text]) => [name, text]),
];
const numbersIn = (text: string) => (text.match(/\d+/g) ?? []).map(Number);

/** What a part says before its lines, or in the line of this name. */
function said(title: string, name?: string): string {
  const page = PAGES.find((one) => one.title === title)!;
  return name ? page.lines!.find(([lineName]) => lineName === name)![1] : page.intro!;
}

describe.each(PAGES)('$title', (page) => {
  test('says something, and nothing that is missing', () => {
    expect(page.title).not.toBe('');
    expect(page.intro || page.lines?.length).toBeTruthy();
    for (const text of textsOf(page)) expect(text).not.toMatch(/undefined|NaN|null|\[object/);
  });

  test('has short lines, each with a name of its own', () => {
    const lines = page.lines ?? [];
    expect(new Set(lines.map(([name]) => name)).size).toBe(lines.length);
    for (const [name, text] of lines) {
      expect(name).not.toBe('');
      expect(words(text), name).toBeLessThanOrEqual(WORDS_IN_LINE);
    }
  });
});

test('all of it keeps to its limit', () => {
  // Counted as play.test.ts does on the page, where nothing stands between the end of one line and the name of the next.
  const all = PAGES.flatMap(textsOf).join('');

  expect(words(all)).toBeLessThanOrEqual(WORDS);
});

test('only buildings are shown as pieces from the tray', () => {
  expect(PAGES.filter((page) => page.shows === 'pieces').map((page) => page.title)).toEqual(['Buildings']);
});

describe('the numbers are those of the rules', () => {
  test.each<{ title: string; name?: string; numbers: number[] }>([
    { title: 'Goal', name: 'Dawn', numbers: [RULES.daySeconds, RULES.dailyWalls] },
    { title: 'Buildings', name: 'Base', numbers: [base.houses] },
    { title: 'Buildings', name: 'Barracks', numbers: [barracks.houses] },
    { title: 'Capturing', numbers: [barracks.captureHours, base.captureHours] },
    { title: 'Crates', numbers: [supply.open] },
    { title: 'Crates', name: 'Reinforcements', numbers: [supply.reinforce[0], supply.reinforce[1]] },
    {
      title: 'Crates',
      name: 'Double time',
      numbers: [Math.round((supply.rushSpeed - 1) * 100), supply.rush],
    },
    { title: 'Crates', name: 'Turncoats', numbers: [supply.turncoat] },
    { title: 'Crates', name: 'Wagon', numbers: [wagon.troops, wagon.from] },
    { title: 'Strong and weak', name: 'The crown', numbers: [crown.barracks, crown.base] },
    { title: 'The endgame', numbers: [final.from, final.late + 1] },
    { title: 'The endgame', name: 'Siege crate', numbers: [final.open, final.troops] },
  ])('$title $name', ({ title, name, numbers }) => {
    expect(numbersIn(said(title, name))).toEqual(numbers);
  });

  test('a number of times is told in words', () => {
    expect(final.capture).toBe(2);
    expect(said('The endgame')).toContain('Captures are twice as fast');
  });
});
