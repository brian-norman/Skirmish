// The ways into a room: what can go wrong, and what of a kept room or war is used again.
import './browser.ts';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { create, join, reopen, resume } from '../../../src/net/entering.ts';
import { lobby } from '../../../src/net/lobby-state.ts';
import { callbacks, close, session } from '../../../src/net/session.ts';
import { newWar } from '../../../src/net/war.ts';
import type { HeardPresence, WarNews } from '../../../src/protocol.ts';
import { copyOfBen, ME, person, row, settings, sitDown } from './room.ts';

const ANA = { name: 'Ana', color: 0 };

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

/** Everything that is sent to a room before we listen. */
function outside(...others: Parameters<typeof sitDown>) {
  const table = sitDown(...others);
  // Until we enter it.
  session.room = null;
  Object.assign(table.room, { onWords() {}, onPost() {}, onPeers() {} });
  return table;
}
const host = (presence: HeardPresence = {}) =>
  person('ben', {
    lead: 1,
    set: { seats: [row('ben', 1)], bots: 0, level: 'hard', mode: 'free' },
    ...presence,
  });
const warOn = (go: WarNews['go']): WarNews => ({ w: 'x', by: 'ben', go });

describe('joining', () => {
  test('shows us to the host, and takes over the lobby', async () => {
    const table = outside(host());

    const joining = join('abcd', ANA);
    await vi.advanceTimersByTimeAsync(200);

    expect(await joining).toBe('ABCD');
    expect(table.shown[0]).toEqual({ v: 3, name: 'Ana', color: 0, again: 1 });
    expect(session.phase).toBe('lobby');
    expect(lobby).toMatchObject({ isHost: false, hostId: 'ben', view: { level: 'hard' } });
  });

  const eight = Array.from({ length: 8 }, (_, i) => row(`p${i}`, i));
  test.each([
    { why: 'version', presence: { v: 2 } },
    { why: 'started', presence: { set: { closed: 1 } } },
    { why: 'started', presence: { set: undefined } },
    { why: 'full', presence: { set: { seats: eight } } },
  ])('fails with "$why" if the host shows $presence', async ({ why, presence }) => {
    outside(host(presence));

    const failed = expect(join('ABCD', ANA)).rejects.toThrow(why);
    await vi.advanceTimersByTimeAsync(200);

    await failed;
    expect(session.phase).toBe('idle');
  });

  test('a full room lets those in who have a seat already', async () => {
    outside(host({ set: { seats: [...eight.slice(1), row(ME, 0)] } }));

    const joining = join('ABCD', ANA);
    await vi.advanceTimersByTimeAsync(200);

    expect(await joining).toBe('ABCD');
  });

  test('waits two minutes for a host who is away, and says so', async () => {
    outside();

    const failed = expect(join('ABCD', ANA)).rejects.toThrow('nobody');
    await vi.advanceTimersByTimeAsync(4000);
    expect(callbacks.wait).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(callbacks.wait).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(116_000);

    await failed;
  });

  test('ends quietly when we change our mind', async () => {
    outside();

    const failed = expect(join('ABCD', ANA)).rejects.toThrow('left');
    await vi.advanceTimersByTimeAsync(1000);
    close();
    await vi.advanceTimersByTimeAsync(200);

    await failed;
  });
});

describe('opening a room', () => {
  test('makes us its host', async () => {
    outside();

    const creating = create(ANA);
    await vi.advanceTimersByTimeAsync(900);

    expect(await creating).toMatch(/^[A-HJ-NP-Z]{4}$/);
    expect(lobby).toMatchObject({ isHost: true, hostId: ME });
    expect(lobby.view?.seats).toEqual([[ME, 0, 'Ana', 0]]);
  });

  test('gives up when somebody is in every one we try', async () => {
    outside(person('ben'));

    const failed = expect(create(ANA)).rejects.toThrow('busy');
    await vi.advanceTimersByTimeAsync(6000);

    await failed;
  });
});

describe('coming back to our own room', () => {
  const lodge = {
    code: 'ABCD',
    key: 'a secret',
    opts: { bots: 2, level: 'hard' as const, mode: 'sides' as const },
    side: 1 as const,
    order: [ME, 'ben'],
    sat: [['ben', 1] as [string, 0 | 1]],
    prior: null,
  };

  test('finds it as it was', async () => {
    outside(person('ben'));

    await reopen(lodge, ANA);

    expect(lobby.view).toMatchObject({ bots: 2, level: 'hard', mode: 'sides' });
    expect(lobby.view?.seats.map(([id, , , side]) => [id, side])).toEqual([
      [ME, 1],
      ['ben', 1],
    ]);
  });

  test('uses nothing that makes no sense', async () => {
    outside(person('ben'));
    const nonsense = {
      opts: { bots: 9, level: 'x', mode: 5 },
      side: 7,
      order: 'x',
      sat: [['ben', 4], 3],
      prior: {},
    };

    // `as`: that it is no lodge is the point.
    await reopen({ ...lodge, ...nonsense } as never, ANA);

    expect(lobby.view).toMatchObject({ bots: 1, level: 'normal', mode: 'free' });
    expect(lobby).toMatchObject({ ownSide: null, order: [ME, 'ben'], previousWar: null });
  });

  test.each([
    { name: 'somebody else is its host', others: [host()], war: null },
    { name: 'others are at war there', others: [], war: warOn(null) },
  ])('fails when $name', async ({ others, war }) => {
    outside(...others).room.war = war;

    await expect(reopen(lodge, ANA)).rejects.toThrow('taken');
  });

  test('leads into the war if it has begun', async () => {
    outside(person('ben'), person('cleo')).room.war = { ...warOn(settings()), by: ME };

    await reopen(lodge, ANA);

    expect(session.phase).toBe('play');
    expect(callbacks.start).toHaveBeenCalledOnce();
  });
});

describe('coming back to a war', () => {
  const ticket = { code: 'ABCD', key: 'a secret', go: settings(), seat: 0, shot: copyOfBen() };

  test('goes on from our copy, and has arrived when the page is shown the war', async () => {
    outside(person('ben'));

    const resuming = resume(ticket);
    await vi.advanceTimersByTimeAsync(0);

    expect(session.phase).toBe('play');
    expect(session.war).toMatchObject({ at: 100, recv: 102, back: null });
    session.war!.returning!.arrived();
    await expect(resuming).resolves.toBeUndefined();
  });

  test('asks the others if our copy makes no sense', async () => {
    outside(person('ben'));

    void resume({ ...ticket, shot: copyOfBen({ recv: 1 }) });
    await vi.advanceTimersByTimeAsync(0);

    expect(session.war).toMatchObject({ s: null, back: { giver: '' } });
  });

  test.each([
    { name: 'there is nothing to come back to', kept: null },
    { name: 'the settings make no sense', kept: { ...ticket, go: { ...settings(), seed: 'x' } } },
    { name: 'the seat is not there', kept: { ...ticket, seat: 5 } },
    { name: 'it was somebody else', kept: { ...ticket, seat: 1 } },
  ])('fails when $name', async ({ kept }) => {
    outside(person('ben'));

    // `as`: that it is no ticket is the point.
    await expect(resume(kept as never)).rejects.toThrow('nobody');
    expect(session.phase).toBe('idle');
  });

  test('fails when we leave before we are there', async () => {
    outside(person('ben'));
    const failed = expect(resume(ticket)).rejects.toThrow('left');
    await vi.advanceTimersByTimeAsync(0);

    close();

    await failed;
    expect(callbacks.lost).not.toHaveBeenCalled();
  });
});

test('a new war has nothing played and nobody away', () => {
  expect(newWar(settings(), 1)).toMatchObject({ seat: 1, recv: 0, at: 0, done: [0, 0, 0], live: false });
});
