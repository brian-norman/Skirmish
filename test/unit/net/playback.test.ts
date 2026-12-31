// Playing the turns that came in: every command on its turn, and at an even pace.
import './browser.ts';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { parts } from '../../../src/net/parts.ts';
import { drive, paceFor, stepWar } from '../../../src/net/playback.ts';
import { close } from '../../../src/net/session.ts';
import type { OnlineWar } from '../../../src/net/types.ts';
import type { LoggedCommand } from '../../../src/protocol.ts';
import { sitInWar } from './room.ts';

const STEP = 1 / 30;
const real = { ...parts };

/** What happened to the war, in order: each step, and each command. */
let played: unknown[];
beforeEach(() => {
  vi.useFakeTimers();
  played = [];
  parts.Sim = {
    ...real.Sim,
    step: () => void played.push('step'),
    apply: (_, seat, command) => {
      played.push([seat, command]);
      return true;
    },
    mark: () => 77,
  };
  parts.AI = { ...real.AI, step: () => {} };
});
afterEach(() => {
  Object.assign(parts, real);
  vi.useRealTimers();
});

/** Plays so many seconds, thirty pictures in each. */
function play(war: OnlineWar, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 30); i++) {
    vi.advanceTimersByTime(1000 / 30);
    drive(war, war.s!, STEP, () => {});
  }
}

const steps = () => played.filter((what) => what === 'step').length;

describe('commands', () => {
  test('are played before the first step of their turn, in their order', () => {
    const log: LoggedCommand[] = [
      [51, 1, ['go', 1]],
      [52, 0, ['go', 2]],
      [52, 1, ['go', 3]],
    ];
    const { war } = sitInWar({ log, recv: 53 });

    play(war, 1);

    expect(played.slice(0, 7)).toEqual([
      [1, ['go', 1]],
      'step',
      'step',
      'step',
      [0, ['go', 2]],
      [1, ['go', 3]],
      'step',
    ]);
    expect(war.at).toBe(53);
  });

  test('of the relay hand a seat to the computer and back', () => {
    const { war } = sitInWar({ log: [[51, 1, ['ai']]], recv: 53 });
    play(war, 1);
    expect(war.s!.players[1].ai).toBe(true);

    Object.assign(war, { log: [[54, 1, ['me']]], recv: 60 });
    play(war, 1);

    expect(war.s!.players[1].ai).toBe(false);
    expect(played).not.toContainEqual([1, ['ai']]);
  });

  test('of a seat that there is not do no harm', () => {
    const { war } = sitInWar({ log: [[51, 9, ['ai']]], recv: 53 });

    play(war, 1);

    expect(war.at).toBe(53);
  });

  // It can come with a copy of the war from another player: see copy.test.ts.
  test.fails('of a seat that is a word do no harm', () => {
    // `as`: a seat is a number.
    const log = [[51, '__proto__', ['ai']]] as unknown as LoggedCommand[];
    const { war } = sitInWar({ log, recv: 53 });
    try {
      play(war, 1);

      expect('ai' in Array.prototype).toBe(false);
    } finally {
      Reflect.deleteProperty(Array.prototype, 'ai');
    }
  });
});

test('every forty turns a fingerprint is taken, before the commands of the next', () => {
  const { war } = sitInWar({ at: 79, recv: 82 });

  play(war, 1);

  expect(war.mark).toEqual([80, 77]);
});

describe('the pace', () => {
  test.each([
    { inHand: 0, pace: 0.92 },
    { inHand: 1, pace: 1 },
    { inHand: 3, pace: 1 },
    { inHand: 4, pace: 1.08 },
    { inHand: 6, pace: 1.4 },
    { inHand: 11, pace: 2 },
  ])('with $inHand turns in hand and a margin of 2 is $pace', ({ inHand, pace }) => {
    expect(paceFor(inHand, 2)).toBe(pace);
  });

  test('stands still until there are enough turns in hand', () => {
    const { war } = sitInWar({ recv: 51 });

    play(war, 1);
    expect(steps()).toBe(0);
    war.recv = 52;
    play(war, 1);

    expect(steps()).toBe(6);
  });

  test('after running dry stays a turn further behind, but never more than five', () => {
    const { war } = sitInWar({ recv: 50 });
    const margins = [];
    for (let i = 0; i < 5; i++) {
      war.recv += war.margin;
      play(war, 2);
      margins.push(war.margin);
    }

    expect(margins).toEqual([3, 4, 5, 5, 5]);
    expect(war.secondsToEase).toBe(60);
  });

  test('comes closer again when there was always a turn to spare', () => {
    const { war } = sitInWar({ margin: 4, recv: 54 });
    for (let i = 0; i < 200; i++) {
      war.recv++;
      play(war, 0.1);
    }

    expect(war.margin).toBe(3);
  });

  test('is as fast as the phone can after a long absence, and the news of then are not told', () => {
    const { war } = sitInWar({ recv: 250 });
    war.s!.ev = [{ k: 'dawn' }] as never;

    drive(war, war.s!, STEP, () => {});

    expect(war.at).toBe(248);
    expect(war.s!.ev).toEqual([]);
  });

  test('says how far the picture is between two steps', () => {
    const { war } = sitInWar({ recv: 52 });

    expect(drive(war, war.s!, STEP / 4, () => {})).toBeCloseTo(0.25);
    expect(drive(war, war.s!, STEP, () => {})).toBeCloseTo(0.25);
  });
});

test('nothing is played while our copy is no use', () => {
  const back = { since: 0, askedAt: 0, request: 0, giver: '', parts: [] };
  const { war } = sitInWar({ recv: 90, back });

  play(war, 1);

  expect(played).toEqual([]);
});

test('the page may leave the war after any step', () => {
  const { war } = sitInWar({ recv: 90 });

  expect(drive(war, war.s!, STEP, close)).toBe(1);

  expect(steps()).toBe(1);
});

test('each morning the world holds still until everyone has chosen, or time runs out', () => {
  const chosen: number[] = [];
  parts.Sim.choose = (s, id) => {
    s.players[id].offer = null;
    chosen.push(id);
  };
  const { war } = sitInWar();
  war.s!.players[1].offer = ['a', 'b'] as never;

  for (let i = 0; i < 14 * 30; i++) stepWar(war.s!, STEP, 'normal');
  expect(steps()).toBe(0);
  for (let i = 0; i < 2 * 30; i++) stepWar(war.s!, STEP, 'normal');

  expect(chosen).toEqual([1]);
  expect(steps()).toBeGreaterThan(20);
  expect(war.s!.hold).toBe(0);
});
