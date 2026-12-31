// The clock of an online war (worker/war.ts) by itself, over whole stretches of made-up time. Piece by piece it is in worker/war.test.ts.
import { describe, expect, test } from 'vitest';
import type { OpenWar, Seat, TurnNews } from '../../src/protocol.ts';
import { AWAY, KEEP, War } from '../../worker/war.ts';

const FIRST = 0;
const SECOND = 1;
const THIRD = 2;

/** A war of three that begins at 0 ms. */
const openWar = (more: Partial<OpenWar<object>> = {}) =>
  new War({ w: 'x', go: { seed: 1 }, seats: ['a', 'b', 'c'], ...more }, 'a', 0);

/** Every command in these turns, as the seat and what kind it is. */
const commandsIn = (turns: TurnNews[] | null) =>
  (turns ?? []).flatMap((turn) => turn.l ?? []).map(([seat, [kind]]) => `${seat} ${kind}`);

describe('turns', () => {
  test('come one by one: fifty in five seconds, each once', () => {
    const war = openWar();
    const turns: TurnNews[] = [];
    for (let now = 25; now <= 5000; now += 25) {
      if (now % 1000 === 0) war.heard.fill(now);
      turns.push(...war.due(now)!); // somebody is there
    }

    expect(turns.map((turn) => turn.t)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
  });

  test('do not come in a rush after a hold-up of the server itself', () => {
    const war = openWar();
    war.due(100);

    expect(war.due(9000)).toHaveLength(1);
  });
});

describe('commands', () => {
  test('count once and in order', () => {
    const war = openWar();
    war.command(SECOND, 1, ['go']);
    war.command(SECOND, 1, ['go']);
    war.command(SECOND, 3, ['late']);
    war.command(SECOND, 2, ['put']);

    expect(commandsIn(war.due(200))).toEqual(['1 go', '1 put']);
  });

  test('cannot hand over a seat, and have to be lists', () => {
    const war = openWar();
    war.command(THIRD, 1, ['ai']);
    war.command(THIRD, 1, ['me']);
    war.command(THIRD, 1, 'x');

    expect(commandsIn(war.due(200))).toEqual([]);
  });
});

describe('somebody who is away', () => {
  /** Lets time pass, ten looks a second. Everyone in `present` gives a sign at each of them. */
  function passTime(war: War, from: number, until: number, present: Seat[]) {
    const turns: TurnNews[] = [];
    let now = from;
    for (; now < until; now += 100) {
      for (const seat of present) war.heard[seat] = now;
      turns.push(...(war.due(now) ?? []));
    }
    return { now, turns };
  }

  /** The third has been silent for a second more than is allowed, and the others were there all the time. */
  function loseThird() {
    const war = openWar();
    return { war, ...passTime(war, 0, AWAY + 1000, [FIRST, SECOND]) };
  }

  /** The same, and then they came back, and sent one command too early and one afterwards. */
  function winBackThird() {
    const { war, now } = loseThird();
    war.command(THIRD, 1, ['go']);
    war.back(THIRD);
    war.back(THIRD);
    war.command(THIRD, 1, ['put']);
    return { war, ...passTime(war, now, AWAY + 1500, [FIRST, SECOND, THIRD]) };
  }

  /** After that nobody was there for too long. */
  function loseEveryone() {
    const { war, now: gone } = winBackThird();
    const turnBefore = war.turn;
    const { now } = passTime(war, gone, gone + AWAY + 200, []);
    return { war, now, turnBefore };
  }

  test('for a short time changes nothing', () => {
    const { turns } = passTime(openWar(), 0, AWAY - 500, [FIRST, SECOND]);

    expect(commandsIn(turns)).toEqual([]);
  });

  test('for longer is played by the computer, and the clock never stops', () => {
    const { turns } = loseThird();

    expect(commandsIn(turns)).toEqual(['2 ai']);
    expect(turns.length).toBeGreaterThanOrEqual((AWAY + 900) / 100 - 1);
  });

  test('has the seat again once they are back', () => {
    expect(commandsIn(winBackThird().turns)).toEqual(['2 me', '2 put']);
  });

  test('together with everybody else stops the clock, and no seat goes to the computer', () => {
    const { war, now } = loseEveryone();

    expect(war.due(now)).toBeNull();
    expect([...war.gone]).toEqual([]);
  });

  test('and comes back to a war that waited finds it where it was', () => {
    const { war, now, turnBefore } = loseEveryone();
    const waitedAt = war.turn;

    war.wake(now);
    war.heard[FIRST] = now;
    const turns = war.due(now + 100);

    expect(turns?.[0].t).toBe(waitedAt + 1);
    expect(war.turn).toBe(waitedAt + 1);
    expect(war.turn).toBeGreaterThan(turnBefore);
  });
});

describe('a war that was opened again', () => {
  /** It was at turn 100, with the commands since turn 40, and has gone on for three seconds. */
  function reopened() {
    const war = openWar({
      turn: 100,
      low: 40,
      eras: [['one', 0]],
      log: [
        [50, FIRST, ['go']],
        [90, SECOND, ['put']],
      ],
    });
    war.due(1);
    for (let now = 100; now <= 3000; now += 100) war.due(now);
    return war;
  }

  test.each([
    { who: 'somebody who was at turn 95 before', era: 'one', at: 95, fits: true },
    { who: 'somebody who was at its last turn', era: 'one', at: 100, fits: true },
    { who: 'somebody who had more turns than whoever opened it', era: 'one', at: 101, fits: false },
    { who: 'somebody who lacks commands it forgot', era: 'one', at: 39, fits: false },
    { who: 'somebody of another war', era: 'other', at: 95, fits: false },
  ])('lets $who go on: $fits', ({ era, at, fits }) => {
    expect(reopened().fits(era, at)).toBe(fits);
  });

  test('lets those go on who have been in it since, up to its last turn', () => {
    const war = reopened();

    expect(war.fits(war.era, 110)).toBe(true);
    expect(war.fits(war.era, war.turn + 1)).toBe(false);
  });

  test('sends just what was missed', () => {
    expect(reopened().since(60).log).toEqual([[90, SECOND, ['put']]]);
  });
});

test('the past is forgotten when it gets long', () => {
  const war = openWar();
  const longText = 'y'.repeat(2500);
  for (let i = 1; i < 2500; i++) {
    const now = i * 100;
    war.heard.fill(now);
    war.command(FIRST, i, ['go', longText]);
    war.due(now);
  }

  expect(war.logLength).toBeLessThanOrEqual(KEEP);
  expect(war.low).toBeGreaterThan(0);
  expect(war.log[0][0]).toBeGreaterThan(war.low);
  expect(war.fits(war.era, war.low - 1)).toBe(false);
  expect(war.fits(war.era, war.low)).toBe(true);
});

describe('fingerprints of the same turn', () => {
  const warAt500 = () => openWar({ turn: 500 });

  test('are fine when they are equal', () => {
    const war = warAt500();

    expect(war.mark(FIRST, 440, 7, 3)).toBeNull();
    expect(war.mark(SECOND, 440, 7, 3)).toBeNull();
    expect(war.mark(THIRD, 440, 7, 3)).toBeNull();
  });

  test('are right when most have them', () => {
    const war = warAt500();
    war.mark(FIRST, 480, 1, 3);
    war.mark(SECOND, 480, 2, 3);

    expect(war.mark(THIRD, 480, 2, 3)).toEqual({ off: [FIRST], good: SECOND });
  });

  test('are right on the first seat when there are only two', () => {
    const war = warAt500();
    war.mark(SECOND, 440, 2, 2);

    expect(war.mark(FIRST, 440, 1, 2)).toEqual({ off: [SECOND], good: FIRST });
  });
});

describe('a war from the network', () => {
  const NEW = { w: 'x', go: { seed: 1 }, seats: ['a', 'b'] };

  test.each([
    { what: 'a new one', open: NEW },
    {
      what: 'one that has begun',
      open: { ...NEW, turn: 5, done: [1, 0], gone: [1], log: [[3, 0, ['go']]], eras: [['e', 2]] },
    },
  ])('is opened: $what', ({ open }) => {
    expect(War.good(open, 'a')).toBe(true);
  });

  const COMMANDS_OUT_OF_ORDER = [
    [3, 0, ['go']],
    [2, 0, ['go']],
  ];
  test.each([
    { what: 'nothing', open: null },
    { what: 'no seat for whoever opens it', open: { ...NEW, seats: ['b'] } },
    { what: 'a turn before the first', open: { ...NEW, turn: -1 } },
    { what: 'too few counts', open: { ...NEW, done: [1] } },
    { what: 'a seat that is not there', open: { ...NEW, gone: [2] } },
    { what: 'a command after its last turn', open: { ...NEW, log: [[1, 0, ['go']]] } },
    { what: 'commands out of order', open: { ...NEW, turn: 5, log: COMMANDS_OUT_OF_ORDER } },
    { what: 'a command from nobody', open: { ...NEW, turn: 5, log: [[3, 7, ['go']]] } },
    { what: 'an era from the future', open: { ...NEW, turn: 5, eras: [['e', 9]] } },
    { what: 'no settings', open: { ...NEW, go: 0 } },
  ])('is not opened: $what', ({ open }) => {
    expect(War.good(open, 'a')).toBe(false);
  });
});
