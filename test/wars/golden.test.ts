// Does the game still play exactly the wars that were recorded in golden.json? If a change is meant to alter how wars go, record them
// again, and commit golden.json with it:  node tools/lab/golden.ts
import { beforeAll, describe, expect, test } from 'vitest';
import { allWars, playAll, whenTheyPart, type Outcome, type Recording } from '../../tools/lab/golden.ts';
import recorded from './golden.json' with { type: 'json' };

const golden: Record<string, Recording> = recorded;
const wars = allWars();
const played = new Map<string, Outcome>();

beforeAll(async () => {
  const outcomes = await playAll(wars);
  wars.forEach(({ name }, index) => played.set(name, outcomes[index]));
});

/** How long a war is. */
const sizes = ({ steps, events }: Recording) => ({ steps, events });

describe('the wars go as recorded', () => {
  test.each(wars)('$name', ({ name }) => {
    const expected = golden[name];
    const actual = played.get(name)!;
    if ('error' in actual) throw new Error(`the war broke: ${actual.error}`);
    expect(expected, 'its recording in golden.json').toBeDefined();
    const same = actual.hash === expected.hash;
    expect.soft(sizes(actual), 'its length').toEqual(sizes(expected));
    expect(same, same ? '' : `it went differently ${whenTheyPart(expected, actual)}`).toBe(true);
  });
});

test('every recorded war is still played', () => {
  expect(Object.keys(golden).toSorted()).toEqual(wars.map(({ name }) => name).toSorted());
});
