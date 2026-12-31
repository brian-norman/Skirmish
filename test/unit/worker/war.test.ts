// The clock of an online war (worker/war.ts), piece by piece and with made-up time. ../clock.test.ts plays whole stretches of one.
import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import type { LoggedCommand, OpenWar } from '../../../src/protocol.ts';
import { AWAY, FAR, TURN, War } from '../../../worker/war.ts';

const OPENED_AT = 5000;
const SEATS = ['ana', 'ben', 'cleo'];

const openWar = (more: Partial<OpenWar<object>> = {}) =>
  new War({ w: 'the war', go: { seed: 1 }, seats: SEATS, ...more }, 'ana', OPENED_AT);

/** Lets a war run for so many turns, in which everybody gives a sign. */
function playTurns(war: War, turns: number) {
  const news = [];
  for (let i = 0; i < turns; i++) {
    war.heard.fill(war.nextTurnAt);
    news.push(...(war.due(war.nextTurnAt) ?? []));
  }
  return news;
}

describe('War.good', () => {
  const valid = { w: 'the war', go: {}, seats: ['ana', 'ben'] };
  const resumed = {
    ...valid,
    turn: 10,
    low: 2,
    done: [2, 0],
    gone: [1],
    eras: [['first', 0]],
    log: [
      [3, 0, ['go']],
      [3, 1, ['put']],
      [10, 0, ['go']],
    ],
  };

  test.each([
    { name: 'a new war', open: valid },
    { name: 'a war that is opened again', open: resumed },
    { name: 'a war with fields that nobody knows', open: { ...valid, more: true } },
    { name: 'eight seats', open: { ...valid, seats: ['ana', ...Array(7).fill('ben')] } },
    { name: 'an empty log', open: { ...resumed, log: [] } },
  ])('takes $name', ({ open }) => {
    expect(War.good(open, 'ana')).toBe(true);
  });

  test.each([
    { name: 'no object', open: 'war' },
    { name: 'no name', open: { ...valid, w: undefined } },
    { name: 'a name that is too long', open: { ...valid, w: 'x'.repeat(41) } },
    { name: 'settings that are no object', open: { ...valid, go: 'x' } },
    { name: 'no seats', open: { ...valid, seats: undefined } },
    { name: 'an empty list of seats', open: { ...valid, seats: [] } },
    { name: 'nine seats', open: { ...valid, seats: Array(9).fill('ana') } },
    { name: 'a seat for a number', open: { ...valid, seats: ['ana', 5] } },
    { name: 'no seat for whoever sends it', open: { ...valid, seats: ['ben'] } },
    { name: 'a turn that is no whole number', open: { ...resumed, turn: 10.5 } },
    { name: 'a log that begins after the last turn', open: { ...valid, turn: 1, low: 2 } },
    { name: 'a count too few', open: { ...resumed, done: [1] } },
    { name: 'a count that is null', open: { ...resumed, done: [1, null] } },
    { name: 'null for a list', open: { ...resumed, gone: null } },
    { name: 'the computer on a seat that is not there', open: { ...resumed, gone: [2] } },
    { name: 'an era from the future', open: { ...resumed, eras: [['first', 11]] } },
    { name: 'a command from before the log', open: { ...resumed, log: [[2, 0, ['go']]] } },
    { name: 'a command from the future', open: { ...resumed, log: [[11, 0, ['go']]] } },
    { name: 'a command that is no list', open: { ...resumed, log: [[3, 0, 'go']] } },
  ])('refuses $name', ({ open }) => {
    expect(War.good(open, 'ana')).toBe(false);
  });

  // Made-up wars that are right in most fields, so that some of them get past the first checks.
  const orAnything = (right: unknown) =>
    fc.oneof({ weight: 6, arbitrary: fc.constant(right) }, { weight: 1, arbitrary: fc.jsonValue() });
  const almostWar = (seats: fc.Arbitrary<unknown>) =>
    fc.record(
      {
        w: orAnything(resumed.w),
        go: orAnything(resumed.go),
        seats,
        turn: orAnything(resumed.turn),
        low: orAnything(resumed.low),
        done: orAnything(resumed.done),
        gone: orAnything(resumed.gone),
        eras: orAnything(resumed.eras),
        log: orAnything(resumed.log),
      },
      { requiredKeys: [] },
    );
  const listOfSeats = fc.oneof(fc.constant(valid.seats), fc.array(fc.jsonValue(), { maxLength: 9 }));

  test('says yes or no to whatever is sent, if its seats are a list, and what it takes can be played', async () => {
    await fc.assert(
      fc.property(almostWar(listOfSeats), (open) => {
        const isGood = War.good(open, 'ana');

        expect(typeof isGood).toBe('boolean');
        if (War.good(open, 'ana')) {
          const war = new War(open, 'ana', OPENED_AT);
          expect(war.due(OPENED_AT + TURN)).toEqual([{ t: (open.turn ?? 0) + 1 }]);
        }
      }),
      { numRuns: 1000 },
    );
  });

  // Known bug: the seats are asked for their `every` when only their length was looked at.
  test.fails.each([
    { name: 'an object with a length', seats: { length: 1 } },
    { name: 'a text', seats: 'ana' },
  ])('KNOWN BUG: refuses seats that are $name, and does not throw', ({ seats }) => {
    expect(War.good({ ...valid, seats }, 'ana')).toBe(false);
  });
  test.fails('KNOWN BUG: never throws, whatever is sent', async () => {
    const anySeats = fc.oneof(listOfSeats, fc.string(), fc.record({ length: fc.nat(8) }));

    await fc.assert(
      fc.property(almostWar(anySeats), (open) => {
        expect(() => War.good(open, 'ana')).not.toThrow();
      }),
      { examples: [[{ ...valid, seats: { length: 1 } }]] },
    );
  });

  // Known bug: the second of two equal seats is nobody's, as a person is always given their first one.
  test.fails('KNOWN BUG: refuses two seats for the same person', () => {
    expect(War.good({ ...valid, seats: ['ana', 'ana'] }, 'ana')).toBe(false);
  });
});

describe('turns', () => {
  test('the first is due one turn after the war was opened', () => {
    const war = openWar();

    expect(war.due(OPENED_AT + TURN - 1)).toEqual([]);
    expect(war.due(OPENED_AT + TURN)).toEqual([{ t: 1 }]);
  });

  test('when a few are late they all come at once, and commands are in the first', () => {
    const war = openWar();
    war.command(1, 1, ['go', 3, 4]);

    const turns = war.due(OPENED_AT + 3 * TURN);

    expect(turns).toEqual([{ t: 1, l: [[1, ['go', 3, 4]]] }, { t: 2 }, { t: 3 }]);
    expect(war.log).toEqual([[1, 1, ['go', 3, 4]]]);
  });

  test('a war that is opened again goes on after its last turn', () => {
    const war = openWar({ turn: 70 });

    expect(war.due(OPENED_AT + TURN)).toEqual([{ t: 71 }]);
  });
});

describe('who is away', () => {
  test('ten seconds of silence are not too long, and a moment more is', () => {
    const war = openWar();
    war.heard = [OPENED_AT + AWAY, OPENED_AT + AWAY, OPENED_AT];

    war.due(OPENED_AT + AWAY);
    expect([...war.gone]).toEqual([]);

    war.due(OPENED_AT + AWAY + 1);
    expect([...war.gone]).toEqual([2]);
  });

  test('a seat is handed over once, and back once', () => {
    const war = openWar();
    war.leave(1);
    war.leave(1);
    war.back(1);
    war.back(1);

    expect(playTurns(war, 1)).toEqual([
      {
        t: 1,
        l: [
          [1, ['ai']],
          [1, ['me']],
        ],
      },
    ]);
  });

  test('the commands of somebody who is away do not count', () => {
    const war = openWar();
    war.leave(1);
    war.command(1, 1, ['go']);

    expect(war.done).toEqual([0, 0, 0]);
  });

  test('after a wait everybody has a new chance, but for those who were away before', () => {
    const war = openWar();
    war.leave(2);

    war.wake(90_000);

    expect(war.heard).toEqual([90_000, 90_000, OPENED_AT]);
    expect(war.due(90_000 + TURN)).toHaveLength(1);
  });
});

describe('catching up', () => {
  const log: LoggedCommand[] = [
    [11, 0, ['go']],
    [20, 1, ['put']],
    [30, 0, ['go']],
  ];

  test('brings the commands after the turn somebody has, and where everything stands', () => {
    const war = openWar({ turn: 30, low: 10, log, done: [2, 1, 0], gone: [2], eras: [['first', 0]] });

    expect(war.since(11)).toEqual({
      w: 'the war',
      by: 'ana',
      from: 11,
      turn: 30,
      log: log.slice(1),
      done: [2, 1, 0],
      gone: [2],
      eras: [
        ['first', 0],
        [war.era, 30],
      ],
    });
  });

  test.each([
    { name: 'nothing, when the log is whole', low: 0, era: 'unknown', at: 0, fits: true },
    { name: 'nothing, when the start was dropped', low: 10, era: 'unknown', at: 0, fits: false },
    { name: 'a turn of an era nobody knows', low: 0, era: 'unknown', at: 5, fits: false },
    { name: 'the turn at which their era ended', low: 0, era: 'first', at: 20, fits: true },
    { name: 'a turn after their era ended', low: 0, era: 'first', at: 21, fits: false },
    { name: 'the first turn of the log', low: 10, era: 'second', at: 10, fits: true },
    { name: 'a turn that is text', low: 0, era: 'second', at: '10', fits: false },
  ])('somebody has $name: $fits', ({ low, era, at, fits }) => {
    const eras: OpenWar['eras'] = [
      ['first', 0],
      ['second', 20],
    ];
    const war = openWar({ turn: 30, low, eras });

    expect(war.fits(era, at)).toBe(fits);
  });

  test('from so many turns on, a copy from another player is quicker', () => {
    const war = openWar({ turn: FAR + 5 });

    expect(war.isFarBehind(5)).toBe(false);
    expect(war.isFarBehind(4)).toBe(true);
  });

  test('only the last fifty eras are remembered', () => {
    const eras = Array.from({ length: 60 }, (_, i): [string, number] => [`era ${i}`, 0]);

    const war = openWar({ eras });

    expect(war.eras).toHaveLength(50);
    expect(war.eras.at(-1)).toEqual([war.era, 0]);
  });
});

describe('fingerprints', () => {
  const VOTERS = 3;

  test('are compared once everybody has sent one', () => {
    const war = openWar({ turn: 10 });

    expect(war.mark(0, 9, 111, VOTERS)).toBeNull();
    expect(war.mark(1, 9, 222, VOTERS)).toBeNull();
    expect(war.mark(2, 9, 111, VOTERS)).toEqual({ off: [1], good: 0 });
    expect(war.marks.size).toBe(0);
  });

  test('are compared after a hundred turns even if some are missing', () => {
    const war = openWar({ turn: 10 });
    war.mark(0, 9, 111, VOTERS);
    war.mark(1, 9, 222, VOTERS);
    playTurns(war, 99);

    expect(war.mark(2, 109, 5, VOTERS)).toEqual({ off: [1], good: 0 });
  });

  test.each([
    { sentFirst: 0, sentLast: 1 },
    { sentFirst: 1, sentLast: 0 },
  ])('between two the first seat is right, whoever sends first ($sentFirst)', ({ sentFirst, sentLast }) => {
    const war = openWar({ turn: 10 });
    war.mark(sentFirst, 9, sentFirst, 2);

    expect(war.mark(sentLast, 9, sentLast, 2)).toEqual({ off: [1], good: 0 });
  });

  test('of three that all differ, the first seat is right', () => {
    const war = openWar({ turn: 10 });
    war.mark(2, 9, 3, VOTERS);
    war.mark(1, 9, 2, VOTERS);

    expect(war.mark(0, 9, 1, VOTERS)).toEqual({ off: [1, 2], good: 0 });
  });

  test.each([
    { name: 'the start', turn: 0, mark: 1 },
    { name: 'a turn to come', turn: 11, mark: 1 },
    { name: 'a turn that is text', turn: '9', mark: 1 },
    { name: 'a fingerprint that is too large', turn: 9, mark: 2 ** 32 + 1 },
    { name: 'no fingerprint', turn: 9, mark: undefined },
  ])('$name is ignored', ({ turn, mark }) => {
    const war = openWar({ turn: 10 });

    expect(war.mark(0, turn, mark, VOTERS)).toBeNull();
    expect(war.marks.size).toBe(0);
  });
});
