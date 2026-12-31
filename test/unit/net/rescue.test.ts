// Getting another player's copy of the war when ours is no use, and giving away ours.
import './browser.ts';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { shotOf } from '../../../src/net/copy.ts';
import { pack, partLetters } from '../../../src/net/letters.ts';
import { earnCredit, sendLetters } from '../../../src/net/outbox.ts';
import { discardCopy, readLetter, seekCopy } from '../../../src/net/rescue.ts';
import { callbacks, close, session } from '../../../src/net/session.ts';
import type { OnlineWar } from '../../../src/net/types.ts';
import type { LoggedCommand } from '../../../src/protocol.ts';
import { copyOfBen, person, sitInWar } from './room.ts';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance'] });
  vi.advanceTimersByTime(100_000);
});
afterEach(() => {
  vi.useRealTimers();
});

/** Looks for a copy at every second of a while. */
function seekFor(seconds: number, { war, room }: Pick<ReturnType<typeof sitInWar>, 'war' | 'room'>) {
  for (let i = 0; i < seconds && war.back; i++) {
    vi.advanceTimersByTime(1000);
    seekCopy(war, room, war.back, performance.now() / 1000);
  }
}

describe('looking for a copy', () => {
  test('asks first whoever is said to have a good one, and then one after the other', () => {
    const table = sitInWar();
    discardCopy(table.war, 'cleo');

    seekFor(10, table);

    expect(table.letters.map(([to]) => to)).toEqual(['cleo', 'ben', 'cleo']);
    const requests = table.letters.map(([, letter]) => +letter.split('.')[1]);
    expect(requests[1]).toBeGreaterThan(requests[0]);
  });

  test('asks nobody who is leaving, or was never in the war', () => {
    const table = sitInWar({}, person('ben', { bye: 1 }), person('dora'));
    discardCopy(table.war);

    seekFor(10, table);

    expect(table.letters).toEqual([]);
  });

  test.each([
    { name: 'when nobody answers', others: [person('ben')], after: 13 },
    { name: 'sooner when nobody is there', others: [person('dora')], after: 5 },
  ])('goes on with our own copy $name', ({ others, after }) => {
    const table = sitInWar({}, ...others);
    discardCopy(table.war);

    seekFor(after - 2, table);
    expect(table.orders).toEqual([]);
    seekFor(2, table);

    expect(table.war.back?.isReopening).toBe(true);
    expect(table.orders).toMatchObject([{ open: { w: table.war.id, turn: 50 } }]);
  });

  test('gives up if we have none ourselves', () => {
    const table = sitInWar({ s: null });
    discardCopy(table.war);

    seekFor(18, table);

    expect(callbacks.lost).toHaveBeenCalledWith('nobody', 'play');
  });

  test('gives up when no copy is ever any use', () => {
    const { war } = sitInWar();

    for (let i = 0; i < 8; i++) discardCopy(war);
    expect(session.phase).toBe('play');
    discardCopy(war);

    expect(callbacks.lost).toHaveBeenCalledWith('drift', 'play');
  });
});

describe('the copy that comes', () => {
  /** Asks Ben, and returns the letters of his answer. */
  async function askBen(copy: unknown = copyOfBen()) {
    const table = sitInWar();
    discardCopy(table.war, 'ben');
    seekFor(1, table);
    const letters = partLetters(table.war.back!.request, true, await pack(copy, true));
    return { ...table, letters };
  }

  test('is put together from its parts, in whichever order they come', async () => {
    const { war, room, letters } = await askBen();
    expect(letters.length).toBeGreaterThan(1);

    for (const letter of letters.reverse()) await readLetter(room, 'ben', letter);

    expect(war).toMatchObject({ back: null, at: 100, recv: 102, done: [3, 1, 0], live: false });
    expect(callbacks.back).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ state: war.s, cold: false }),
    );
  });

  test.each([
    { name: 'from somebody else', from: 'cleo', change: (letter: string) => letter },
    { name: 'in answer to another request', from: 'ben', change: (letter: string) => `1${letter}` },
    {
      name: 'of more parts than a copy can have',
      from: 'ben',
      change: (letter: string) => letter.replace(/\.(\d+)\.1\./, '.301.1.'),
    },
  ])('does not count $name', async ({ from, change }) => {
    const { war, room, letters } = await askBen();

    for (const letter of letters) await readLetter(room, from, change(letter));

    expect(war.back?.parts).toEqual([]);
    expect(war.at).toBe(50);
  });

  test('is not used if it makes no sense', async () => {
    const { war, room, letters } = await askBen(copyOfBen({ recv: -1 }));

    for (const letter of letters) await readLetter(room, 'ben', letter);

    expect(war.back).not.toBeNull();
    expect(callbacks.back).not.toHaveBeenCalled();
  });

  test('does nothing if we have left meanwhile', async () => {
    const { war, room, letters } = await askBen();
    for (const letter of letters.slice(1)) await readLetter(room, 'ben', letter);

    const reading = readLetter(room, 'ben', letters[0]);
    close();
    await reading;

    expect(war.at).toBe(50);
    expect(callbacks.back).not.toHaveBeenCalled();
  });

  test('waits to be shown until it is up to date, when we come back to the page', async () => {
    const { war, room, letters } = await askBen();
    war.returning = { arrived: vi.fn(), failed: vi.fn() };

    for (const letter of letters) await readLetter(room, 'ben', letter);

    expect(war.at).toBe(100);
    expect(callbacks.back).not.toHaveBeenCalled();
  });
});

describe('somebody asks for our copy', () => {
  /** All that waits to be sent. */
  function postAll({ room, letters }: Pick<ReturnType<typeof sitInWar>, 'room' | 'letters'>) {
    for (let i = 0; i < 20; i++) {
      earnCredit(1);
      sendLetters(room);
    }
    return letters;
  }

  test('and gets it in parts', async () => {
    const table = sitInWar();

    await readLetter(table.room, 'ben', 'want.12.0');

    const packed = await pack(shotOf(table.war, table.war.s!), false);
    expect(postAll(table)).toEqual(partLetters(12, false, packed).map((letter) => ['ben', letter]));
  });

  test('again too soon, and has to wait for it', async () => {
    const table = sitInWar();
    await readLetter(table.room, 'ben', 'want.12.1');
    await readLetter(table.room, 'ben', 'want.13.1');
    expect(new Set(postAll(table).map(([, letter]) => letter.split('.')[0]))).toEqual(new Set(['12']));

    table.letters.length = 0;
    vi.advanceTimersByTime(1500);
    await readLetter(table.room, 'ben', 'want.14.1');

    expect(postAll(table)[0][1]).toMatch(/^14\.0\./);
  });

  test.each<{ name: string; from: string; more: Partial<OnlineWar> }>([
    { name: 'who is not in the war', from: 'dora', more: {} },
    { name: 'while we are out of touch', from: 'ben', more: { live: false } },
    {
      name: 'while ours is no use',
      from: 'ben',
      more: { back: { since: 0, askedAt: 0, request: 0, giver: '', parts: [] } },
    },
    { name: 'before we have one', from: 'ben', more: { s: null } },
  ])('and gets nothing: $name', async ({ from, more }) => {
    const table = sitInWar(more);

    await readLetter(table.room, from, 'want.12.1');

    expect(postAll(table)).toEqual([]);
  });

  test('twenty letters go out in a second', async () => {
    const log = Array.from({ length: 30 }, (): LoggedCommand => [51, 1, ['go', 0, 0, 'x'.repeat(3000)]]);
    const table = sitInWar({ log, recv: 51 });
    earnCredit(100);
    await readLetter(table.room, 'ben', 'want.12.0');

    sendLetters(table.room);
    expect(table.letters).toHaveLength(20);
    earnCredit(0.1);
    sendLetters(table.room);

    expect(table.letters).toHaveLength(22);
  });
});
