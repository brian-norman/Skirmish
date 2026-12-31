// The turns of the war as they come in, and our own commands on their way into one. We are on seat 0.
import './browser.ts';
import { describe, expect, test, vi } from 'vitest';
import { readWord } from '../../../src/net/relay-words.ts';
import { callbacks } from '../../../src/net/session.ts';
import { catchUp, sendCommand, takeTurn } from '../../../src/net/turns.ts';
import type { CatchUp, LoggedCommand } from '../../../src/protocol.ts';
import type { Command } from '../../../src/sim/types.ts';
import { sitInWar } from './room.ts';

const go = (x: number): Command => ['go', x, 0, '*'];

describe('a turn', () => {
  test('is noted with its commands, and ours leaves the queue', () => {
    const { war, room } = sitInWar();
    sendCommand(war, room, go(1));
    sendCommand(war, room, go(2));

    takeTurn(war, {
      t: 51,
      l: [
        [1, go(9)],
        [0, go(1)],
      ],
    });

    expect(war).toMatchObject({ recv: 51, live: true, done: [1, 1, 0], q: [[2, go(2)]] });
    expect(war.log).toEqual([
      [51, 1, go(9)],
      [51, 0, go(1)],
    ]);
  });

  test.each([{ turn: 50 }, { turn: 52 }])(
    'that is not the next one, like $turn after 50, ends the listening',
    ({ turn }) => {
      const { war } = sitInWar();

      takeTurn(war, { t: turn });
      takeTurn(war, { t: 51 });

      expect(war).toMatchObject({ recv: 50, live: false });
    },
  );

  test('tells the page when the computer takes over for somebody else, and when they are back', () => {
    const { war } = sitInWar();

    takeTurn(war, { t: 51, l: [[1, ['ai']]] });
    expect(war.gone).toEqual(new Set([1]));
    takeTurn(war, { t: 52, l: [[1, ['me']]] });

    expect(war.gone).toEqual(new Set());
    expect(vi.mocked(callbacks.seat).mock.calls).toEqual([
      [1, true],
      [1, false],
    ]);
  });

  test('in which the computer takes over for us empties our queue', () => {
    const { war, room } = sitInWar();
    sendCommand(war, room, go(1));

    takeTurn(war, { t: 51, l: [[0, ['ai']]] });

    expect(war).toMatchObject({ q: [], lastNumber: 0 });
    expect(callbacks.seat).not.toHaveBeenCalled();
    expect(sendCommand(war, room, go(2))).toBe(false);
  });

  test('makes a long log shorter, but keeps what has not been played', () => {
    const log = Array.from({ length: 900 }, (_, i): LoggedCommand => [i + 1, 1, go(i)]);
    const { war } = sitInWar({ log, recv: 900, at: 200 });

    takeTurn(war, { t: 901 });

    expect(war.floor).toBe(200);
    expect(war.log[0][0]).toBe(201);
  });
});

describe('catching up', () => {
  const missed = (more: Partial<CatchUp> = {}): CatchUp => ({
    w: 'anabencleo000001',
    by: 'ben',
    from: 50,
    turn: 60,
    log: [
      [49, 1, go(8)],
      [55, 1, go(9)],
    ],
    done: [4, 1, 0],
    gone: [2, 7],
    eras: [['first', 0]],
    ...more,
  });

  test('goes on from there, and sends what has not had its turn under new numbers', () => {
    const { war, room, orders } = sitInWar({
      live: false,
      q: [
        [4, go(1)],
        [6, go(2)],
        [7, go(3)],
      ],
    });

    catchUp(war, room, missed());

    expect(war).toMatchObject({ recv: 60, live: true, lastNumber: 6, eras: [['first', 0]] });
    expect(war.log).toEqual([[55, 1, go(9)]]);
    expect(war.gone).toEqual(new Set([2]));
    expect(orders).toEqual([{ c: [5, go(2)] }, { c: [6, go(3)] }]);
  });

  test('drops our commands if the computer plays for us', () => {
    const { war, room } = sitInWar({ live: false, q: [[5, go(1)]] });

    catchUp(war, room, missed({ gone: [0] }));

    expect(war).toMatchObject({ q: [], lastNumber: 4 });
  });

  test.each([
    { name: 'about another war', more: { w: 'other' } },
    { name: 'about a war that a stranger opened', more: { by: 'dora' } },
    { name: 'from after our last turn', more: { from: 51 } },
    { name: 'up to before our last turn', more: { turn: 49 } },
  ])('takes no answer $name', ({ more }) => {
    const { war, room } = sitInWar({ live: false });

    catchUp(war, room, missed(more));

    expect(war).toMatchObject({ recv: 50, live: false });
  });

  test('waits for a copy if ours is no use, unless we go on with it for want of another', () => {
    const { war, room } = sitInWar({ live: false });
    war.back = { since: 0, askedAt: 0, request: 1, giver: 'ben', parts: [] };
    catchUp(war, room, missed());
    expect(war.live).toBe(false);

    war.back.isReopening = true;
    catchUp(war, room, missed());

    expect(war).toMatchObject({ live: true, back: null });
  });

  test('is when whoever comes back to the page sees the war', () => {
    const arrived = vi.fn();
    const { war, room } = sitInWar({ live: false, returning: { arrived, failed: vi.fn() } });

    catchUp(war, room, missed());

    expect(callbacks.back).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ state: war.s, seat: 0, cold: true }),
    );
    expect(arrived).toHaveBeenCalledOnce();
    expect(war.returning).toBeNull();
  });
});

describe('a command of ours', () => {
  test('waits without a connection', () => {
    const { war, room, orders } = sitInWar({ live: false });

    expect(sendCommand(war, room, go(1))).toBe(true);

    expect(war.q).toEqual([[1, go(1)]]);
    expect(orders).toEqual([]);
  });

  test('is refused when it is too long, or there are too many', () => {
    const { war, room } = sitInWar();

    expect(sendCommand(war, room, ['go', 0, 0, 'x'.repeat(3800)])).toBe(false);
    const taken = Array.from({ length: 50 }, (_, i) => sendCommand(war, room, go(i)));

    expect(taken.filter(Boolean)).toHaveLength(41);
  });
});

describe('what the relay says', () => {
  test.each([
    { name: 'we have a new connection', word: { up: 1, war: undefined } as const },
    { name: 'it does not know us', word: { none: 1 } as const },
  ])('asks us to catch up at once: $name', ({ word }) => {
    const { war, room } = sitInWar({ askedAt: 7 });

    readWord(room, word);

    expect(war).toMatchObject({ live: false, askedAt: -1e9 });
  });

  test('our copy is too old: we need another', () => {
    const { war, room } = sitInWar();

    readWord(room, { old: 1 });

    expect(war.back).toMatchObject({ tryFirst: undefined });
  });

  test('our copy is out of step: we need the one of somebody whose is not', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { war, room } = sitInWar({ mark: [40, 5] });

    readWord(room, { off: 'cleo' });

    expect(war).toMatchObject({ live: false, mark: null, back: { tryFirst: 'cleo' } });
    expect(warned).toHaveBeenCalledWith('Skirmish: seat', 0, 'drifted at turn', 40);
  });

  test.each([
    { need: 30, low: 30 },
    { need: 99, low: 50 },
  ])('it forgot the war, and needs it from turn $need', ({ need, low }) => {
    const { room, orders } = sitInWar();

    readWord(room, { need });

    expect(orders).toMatchObject([{ open: { turn: 50, low } }]);
  });

  test.each([
    { name: 'there is another war', endedAt: 0, lost: 1 },
    { name: 'there is another war, but ours is over', endedAt: 5, lost: 0 },
  ])('$name', ({ endedAt, lost }) => {
    const { room } = sitInWar({ endedAt });

    readWord(room, { no: 1 });

    expect(callbacks.lost).toHaveBeenCalledTimes(lost);
  });
});
