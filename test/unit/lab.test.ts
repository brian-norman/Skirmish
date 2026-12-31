// Does the lab (tools/lab) measure what it says, and does its catalog of strategies cover every rule of the game?
import { describe, expect, test } from 'vitest';
// The lab loads the game by itself. These tell vitest --changed that a change to it needs this test.
import '../../src/sim.ts';
import '../../src/ai.ts';
import { playTable, playWar } from '../../tools/lab/lab/play-war.ts';
import { readRow } from '../../tools/lab/lab/real-wars.ts';
import { gameWith, ruleSet } from '../../tools/lab/lab/rule-sets.ts';
import { strategiesFor, tablesOf } from '../../tools/lab/lab/tables.ts';
import { warsOf } from '../../tools/lab/lab/war-store.ts';
import {
  chanceOfSpread,
  learnWeights,
  rangeOfWins,
  settleField,
  tellStory,
  testPromises,
  winChances,
  type TableRecord,
  type Weights,
} from '../../tools/lab/metrics.ts';
import { AMBIENT, CATALOG, TRAITS } from '../../tools/lab/strategies.ts';
import { chance, madeUpWar, nothingDone, times } from './tools/made-up-wars.ts';

/** Only troops count. */
const TROOPS_ONLY: Weights = [1, 0, 0];

describe('win chances', () => {
  test('are 75% with three times the troops, when that is all that counts', () => {
    const war = madeUpWar([[26, 6]]); // 4 are added to each, as nobody is ever quite without hope

    const [, afterFirstSample] = winChances(war, TROOPS_ONLY);

    expect(afterFirstSample[0]).toBeCloseTo(0.75, 6);
  });

  test('are learnt from results, and come true', () => {
    const next = chance();
    // Whoever has more troops wins more often: by the square of how many.
    const wars = Array.from({ length: 400 }, () => {
      const troops = [5 + next() * 60, 5 + next() * 60];
      const [mine, theirs] = troops.map((count) => (count + 4) * (count + 4));
      return madeUpWar(times(4, troops), { winner: next() < mine / (mine + theirs) ? 0 : 1 });
    });

    const [weightOfTroops] = learnWeights(wars);
    const promises = testPromises(wars);

    expect.soft(Math.abs(weightOfTroops - 2), 'how far the weight is from 2').toBeLessThan(0.4);
    for (const promise of promises) {
      if (promise) expect.soft(Math.abs(promise[0] - promise[1]), 'said and came true').toBeLessThan(8);
    }
  });
});

describe('the story of a war', () => {
  test('that is led from start to end has no doubt in it', () => {
    const story = tellStory(madeUpWar(times(36, [96, 6])), TROOPS_ONLY);

    expect.soft(story.leads).toBe(0);
    expect.soft(story.isComeback).toBe(false);
    expect.soft(story.doubt).toBeCloseTo(5 / 180, 6);
    expect.soft(story.swings).toHaveLength(4);
    expect.soft(story.swings[0], 'the first day, which decides it').toBeGreaterThan(0.3);
    expect.soft(story.swings[1], 'the second, on which nothing changes').toBe(0);
    // A tenth is the limit for two players.
    expect.soft(story.hopeless[0], 'time without hope, from the last moment there was some').toBe(175);
  });

  test('that turns late has a comeback, and is in doubt until then', () => {
    const war = madeUpWar([...times(27, [6, 36]), ...times(9, [96, 6])]);

    const story = tellStory(war, TROOPS_ONLY);

    expect.soft(story.leads).toBe(1);
    expect.soft(story.isComeback).toBe(true);
    expect.soft(story.doubt).toBeCloseTo(140 / 180, 6);
    expect.soft(story.swings[3], 'the day of the turn').toBeGreaterThan(0.5);
    expect.soft(story.hopeless[0]).toBe(40);
  });

  test('is read from the stats table, gaps and all', () => {
    const row = {
      ...{ mode: 'solo', level: 'normal', rivals: 1, won: 0, gave: 0, ended: 1 },
      ...{ seconds: 200, played: 200, quiet: 0, picks: null },
      story: 'u.1.2.0,c.1.0.0;;5.1.0.0,1a.1.2.1;4',
    };

    const war = readRow(row);

    expect.soft(war.samples).toHaveLength(4);
    expect.soft(war.samples[0]).toEqual([
      [30, 1, 2, 0],
      [12, 1, 0, 0],
    ]);
    expect.soft(war.samples[1], 'a dawn that is missing').toBe(war.samples[0]);
    expect.soft(war.samples[2][1][0]).toBe(46);
    expect.soft(war.winner).toBe(1);
    expect.soft(tellStory(war, TROOPS_ONLY).leads).toBe(1);
  });
});

describe('how sure a number is', () => {
  test('an unfair seat is told from luck', () => {
    expect.soft(chanceOfSpread([25, 25, 25, 25])).toBeGreaterThan(0.9);
    expect.soft(chanceOfSpread([60, 10, 15, 15])).toBeLessThan(0.01);
  });

  test('few wars give a wide range', () => {
    const [least, most] = rangeOfWins(12, 48);

    expect.soft(least).toBeLessThan(15);
    expect.soft(most).toBeGreaterThan(37);
  });
});

describe('a war', () => {
  const job = { rules: ruleSet(), players: 2, index: 0, level: 'normal' as const };

  test('is the same every time, and every side has its own rules', async () => {
    const withoutSupplies = ruleSet({ set: 'supply.on=false,final.on=false' });

    const first = playWar(job);
    const other = playWar({ ...job, rules: withoutSupplies });
    const again = playWar(job);
    const [[elsewhere]] = await warsOf([{ ...job, wars: 2 }], { isQuiet: true });

    expect.soft(again, 'the same seed, whatever was played in between').toEqual(first);
    expect.soft(first.crates.dropped).toBeGreaterThan(0);
    expect.soft(other.crates.dropped, 'crates where that rule is off').toBe(0);
    expect
      .soft(JSON.stringify(elsewhere), 'played on another thread, or kept from before')
      .toBe(JSON.stringify(first));
  });

  test('between two plans is the same every time', () => {
    const strategies = strategiesFor(gameWith(job.rules).plans, 2);
    const [table] = tablesOf(strategies, 2, 2);

    const first = playTable({ ...job, ...table });
    const again = playTable({ ...job, ...table });

    expect.soft(again).toEqual(first);
    expect.soft(first.deeds).toHaveLength(2);
  });
});

describe('strategies are judged right, by made-up results with a known answer', () => {
  const NAMES = ['a', 'b', 'c', 'd'];

  /** Everyone against everyone 200 times. `chanceOf`: how often the first beats the second, whose name comes earlier. */
  function judge(chanceOf: (first: string, second: string) => number) {
    const next = chance();
    const duels = NAMES.flatMap((first, i) =>
      NAMES.slice(0, i).flatMap((second) =>
        Array.from({ length: 200 }, (_, index): TableRecord => ({
          key: `${index} ${first} ${second}`,
          index,
          seats: [first, second],
          winner: next() < chanceOf(first, second) ? 0 : 1,
          minutes: 1,
          deeds: [nothingDone(), nothingDone()],
        })),
      ),
    );
    return settleField(duels, NAMES).values;
  }
  const ladder = () => judge(() => 0.75);

  test('equal ones are all viable, and all real choices', () => {
    const { viable, real, counter } = judge(() => 0.5);

    expect.soft(viable).toBe(4);
    expect.soft(real).toBeGreaterThan(3.8);
    expect.soft(counter).toBeLessThan(5);
  });

  test('one that beats everything leaves one viable', () => {
    const { viable, real, top } = judge((first) => (first === 'd' ? 0.9 : 0.5));

    expect.soft(viable).toBe(1);
    expect.soft(real).toBeLessThan(2.6);
    expect.soft(top).toBeGreaterThan(1.2);
  });

  test('rock, paper, scissors is all viable, with counterplay, and a plain ladder has little of that', () => {
    const chances: Record<string, number> = { 'b a': 0.8, 'c b': 0.8, 'd c': 0.8, 'd a': 0.2 };

    const ring = judge((first, second) => chances[`${first} ${second}`] ?? 0.5);

    expect.soft(ring.viable).toBe(4);
    expect.soft(ring.counter).toBeGreaterThan(12);
    expect.soft(ladder().counter).toBeLessThan(ring.counter / 2);
  });
});

describe('the catalog', () => {
  const { Sim, plans } = gameWith(ruleSet());
  const rules = Object.keys(Sim.RULES);
  const used = [...CATALOG.flatMap(({ uses }) => uses), ...Object.keys(AMBIENT)];

  test('has a strategy for every rule, or a reason why not', () => {
    const forgotten = rules.filter((rule) => !used.includes(rule));

    expect(
      forgotten,
      'rules that no strategy uses. Add one to tools/lab/strategies/, or say in AMBIENT why nobody can plan around it',
    ).toEqual([]);
  });

  test('names only rules that exist', () => {
    expect(used.filter((rule) => !rules.includes(rule))).toEqual([]);
  });

  test.each(CATALOG)('$id can be played, and says how to recognise it', ({ id, words, shows }) => {
    expect.soft(plans[id]).toBeDefined();
    expect.soft(words).not.toBe('');
    if (shows) expect.soft(Object.keys(TRAITS)).toContain(shows.replace('-', ''));
  });

  test('leaves out a strategy where its rule does not exist', () => {
    const withoutCrown = gameWith(ruleSet({ set: 'crown.on=false' }));

    expect.soft(withoutCrown.plans.kingslayer).toBeUndefined();
    expect.soft(plans.kingslayer).toBeDefined();
  });
});

test('a new strategy leaves most tables as they were', () => {
  const strategies = strategiesFor(gameWith(ruleSet()).plans, 4);
  const newcomers = [strategies[1], strategies[strategies.length - 1]];
  /** The tables without a control. */
  const tablesWith = (some: typeof strategies) =>
    tablesOf(some, 4, 40)
      .filter(({ isControl }) => !isControl)
      .map(({ key }) => key);

  const before = tablesWith(strategies.filter((strategy) => !newcomers.includes(strategy)));
  const after = tablesWith(strategies);

  const same = after.filter((key) => before.includes(key));
  expect.soft(same.length).toBeGreaterThanOrEqual(18);
  expect.soft(same.length).toBeLessThan(40);
});

test('a misspelt rule is refused', () => {
  expect(() => ruleSet({ set: 'crown.leed=2' })).toThrow('no rule called crown.leed');
});
