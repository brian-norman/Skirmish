// What each measure of the lab says of wars whose story is known (tools/lab/metrics/).
import { describe, expect, test } from 'vitest';
import { gapsBetween, measure, MEASURES, type WarRecord } from '../../../tools/lab/metrics.ts';
import { gapAtTable } from '../../../tools/lab/metrics/measures.ts';
import { tellStory } from '../../../tools/lab/metrics/story.ts';
import { madeUpWar, nothingDone, times } from './made-up-wars.ts';

const DAY = 45;
/** Two minutes and never any question. */
const SHORT = madeUpWar(times(24, [30, 30]), { walk: 10, seed: 1 });
/** Ten minutes of the same. */
const LONG = madeUpWar(times(120, [30, 30]), { walk: 90, seed: 2 });
/** Three minutes, led by the player who wins. */
const ONE_SIDED = madeUpWar(times(36, [96, 6]));
/** Three minutes, led by the other one until the last quarter. */
const COMEBACK = madeUpWar([...times(27, [6, 36]), ...times(9, [96, 6])]);

/** One measure of some wars. */
function valueOf(id: string, wars: WarRecord[]) {
  const { of } = MEASURES.find((one) => one.id === id)!;
  return of(
    wars,
    wars.map((war) => tellStory(war, [1, 0, 0])),
  );
}

describe('short', () => {
  test('a typical war is the one in the middle', () => {
    expect.soft(valueOf('length', [SHORT])).toBe(2);
    expect.soft(valueOf('length', [SHORT, COMEBACK, LONG])).toBe(3);
  });

  test('one long war in ten is what a tail is made of', () => {
    const wars = [...Array<WarRecord>(9).fill(SHORT), LONG, LONG];

    expect.soft(valueOf('tail', wars)).toBe(10);
    expect.soft(valueOf('tail', [...wars.slice(0, 9), SHORT, SHORT])).toBe(2);
  });

  test('big maps are measured against small ones by how far it is to walk', () => {
    expect(valueOf('far', [LONG, COMEBACK, SHORT])).toBe(5);
  });
});

describe('dramatic', () => {
  test.each([
    { id: 'doubt', what: 'the share of the war before the winner was sure', oneSided: 2.8, comeback: 77.8 },
    { id: 'twists', what: 'the first of four days, and the last', oneSided: 25, comeback: 50 },
    { id: 'leads', what: 'once somebody else led', oneSided: 0, comeback: 1 },
    { id: 'back', what: 'the winner had been far behind', oneSided: 0, comeback: 100 },
    { id: 'lost', what: 'seconds that the loser played on', oneSided: 175, comeback: 40 },
  ])('$id: $what', ({ id, oneSided, comeback }) => {
    expect.soft(valueOf(id, [ONE_SIDED]), 'a one-sided war').toBeCloseTo(oneSided, 1);
    expect.soft(valueOf(id, [COMEBACK]), 'a comeback').toBeCloseTo(comeback, 1);
    expect.soft(valueOf(id, [ONE_SIDED, COMEBACK]), 'both').toBeCloseTo((oneSided + comeback) / 2, 1);
  });

  test('two who are even to the end are in doubt to the end', () => {
    expect.soft(valueOf('doubt', [LONG])).toBe(100);
    expect.soft(valueOf('leads', [LONG])).toBe(0);
    expect.soft(valueOf('lost', [LONG]), 'nobody was without hope').toBe(0);
  });

  test('quiet: the share of what everyone played, and nobody plays on when they are out', () => {
    const quiet = [30, 0];

    expect.soft(valueOf('quiet', [{ ...SHORT, quiet }])).toBe(12.5);
    expect.soft(valueOf('quiet', [{ ...SHORT, quiet, outAt: [null, 30] }])).toBe(20);
  });

  test('apart: rivals who do the same are nothing apart, and nobody comes out ahead for doing more', () => {
    const raider = nothingDone({ abroad: 40, first: 1 });
    const builder = nothingDone({ barracks: 3, walls: 20 });

    expect.soft(gapAtTable([raider, raider])).toBe(0);
    expect.soft(gapAtTable([raider, builder])).toBeGreaterThan(1);
    expect.soft(gapAtTable([raider, builder])).toBe(gapAtTable([builder, raider]));
    expect.soft(valueOf('apart', [{ ...SHORT, deeds: [raider, raider] }])).toBe(0);
  });
});

describe('fair', () => {
  test('early: everyone who was out before the fourth day', () => {
    const war = madeUpWar(times(60, [30, 0, 0, 0]), { outAt: [null, DAY, 3 * DAY, 4 * DAY] });

    expect(valueOf('early', [war])).toBe(25);
  });

  test('stuck: wars that nobody won, which have no doubt and no comeback', () => {
    const endless = { ...LONG, winner: null };

    expect.soft(valueOf('stuck', [SHORT, endless])).toBe(50);
    expect.soft(valueOf('doubt', [ONE_SIDED, endless])).toBe(valueOf('doubt', [ONE_SIDED]));
    expect.soft(valueOf('back', [COMEBACK, endless])).toBe(100);
  });
});

test('a report leaves out what means nothing for so few players, or was not written down', () => {
  const { values } = measure([ONE_SIDED, COMEBACK]);

  expect.soft(values).toHaveProperty('length', 3);
  expect.soft(values).not.toHaveProperty('early');
  expect.soft(values).not.toHaveProperty('apart');
});

test('plans are as far apart as what they did', () => {
  const zeros = nothingDone() as Record<keyof ReturnType<typeof nothingDone>, number>; // nothing in it is null
  const gap = gapsBetween({
    raider: { ...zeros, abroad: 40 },
    robber: { ...zeros, abroad: 40, robbed: 0.1 },
    builder: { ...zeros, barracks: 3, walls: 20 },
  });

  expect.soft(gap('raider', 'raider')).toBe(0);
  expect.soft(gap('raider', 'robber')).toBeLessThan(gap('raider', 'builder'));
});
