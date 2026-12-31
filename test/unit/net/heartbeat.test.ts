// What the heartbeat does about silence, twenty-five times a second.
import { page } from './browser.ts';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { beat, BEAT_EVERY } from '../../../src/net/heartbeat.ts';
import { lobby } from '../../../src/net/lobby-state.ts';
import { callbacks, session } from '../../../src/net/session.ts';
import { hostLobby, joinLobby, person, sitInWar } from './room.ts';

beforeEach(() => {
  vi.useFakeTimers();
  vi.advanceTimersByTime(100_000);
  // So that it does not take us for a phone that was asleep.
  session.room = null;
});
afterEach(() => {
  vi.useRealTimers();
});

const now = () => performance.now() / 1000;

/** Lets it run for so many seconds. `meanwhile` is called before every beat. */
function pass(seconds: number, meanwhile = () => {}) {
  for (let i = 0; i < (seconds * 1000) / BEAT_EVERY; i++) {
    vi.advanceTimersByTime(BEAT_EVERY);
    meanwhile();
    beat();
  }
}

/** Sits down in a war, with the heartbeat running. */
function inWar(more: Parameters<typeof sitInWar>[0] = {}) {
  const table = sitInWar({ lastTurnAt: now(), ...more });
  beat();
  table.orders.length = 0;
  return table;
}

describe('in the lobby', () => {
  test('a guest waits two minutes for a host who is away', () => {
    const table = joinLobby(person('ben'));
    beat();
    table.people.pop();

    pass(119);
    expect(session.phase).toBe('lobby');
    pass(3);

    expect(callbacks.lost).toHaveBeenCalledWith('host', 'lobby');
  });

  test('a host waits for nobody', () => {
    hostLobby();
    beat();

    pass(200);

    expect(session.phase).toBe('lobby');
  });

  test('that a phone was asleep says nothing about the host', () => {
    const table = joinLobby(person('ben'));
    beat();
    table.people.pop();

    vi.advanceTimersByTime(3_600_000);
    beat();

    expect(session.phase).toBe('lobby');
    expect(lobby.hostSeenAt).toBe(now());
  });
});

describe('in the war', () => {
  test('it checks in once a second, with a new fingerprint once', () => {
    const { war, orders } = inWar({ mark: [40, 5] });

    pass(2.9, () => {
      war.lastTurnAt = now();
    });

    expect(orders).toEqual([{ a: 50 }, { a: 50 }]);
    expect(war.mark).toBeNull();
  });

  test('it asks for what we missed, and again after a while', () => {
    const table = inWar({
      live: false,
      eras: [
        ['first', 0],
        ['second', 30],
      ],
      gone: new Set([2]),
    });
    table.war.askedAt = -1e9;

    pass(3);

    const request = { w: table.war.id, era: 'second', at: 50, n: 2 };
    expect(table.orders).toEqual([{ sync: request }, { sync: request }]);
    expect(table.line.pings).toBeGreaterThan(1);
  });

  test('it asks for our seat back once we have caught up', () => {
    const { orders } = inWar({ gone: new Set([0]) });

    pass(1);

    expect(orders.length).toBeGreaterThan(2);
    expect(orders).toContainEqual({ a: 50, me: 1 });
  });

  test('it does not ask for our seat with many turns still to play', () => {
    const { orders } = inWar({ gone: new Set([0]), recv: 70 });

    pass(2);

    expect(orders).not.toContainEqual(expect.objectContaining({ me: 1 }));
  });

  test('a silent line is dialled again, and each new one is trusted a little longer', () => {
    const { war, line } = inWar();
    line.quiet = 2.6;

    beat();
    expect(line.redials).toBe(1);
    beat();
    expect(line.redials).toBe(1);

    line.quiet = 3.8;
    beat();
    expect(line.redials).toBe(2);
    expect(war.patience).toBeCloseTo(2.5 * 1.5 * 1.5);
  });

  test('turns that stay away while the line is alive are asked for', () => {
    const { war } = inWar();

    pass(6.5);

    expect(war.live).toBe(false);
  });

  test('commands that have not had their turn are sent again', () => {
    const { orders } = inWar({ q: [[1, ['go', 1, 1, '*']]], queueSentAt: now() });

    pass(2.2);

    expect(orders).toContainEqual({ c: [1, ['go', 1, 1, '*']] });
  });

  test('it says that the war is over, and after ten seconds nothing more', () => {
    const { war, orders } = inWar();
    war.s!.over = 1;

    pass(12);
    const said = orders.length;
    pass(5);

    expect(orders[0]).toEqual({ a: 50, over: 1 });
    expect(orders).toHaveLength(said);
  });

  test('nothing is said while nobody looks', () => {
    const { orders } = inWar();
    page.hidden = true;

    pass(5);

    expect(orders).toEqual([]);
  });

  test('we count as out of touch from when it began', () => {
    const { war, line } = inWar();
    expect(war.outOfTouchSince).toBe(0);
    line.isConnected = false;

    pass(BEAT_EVERY / 1000);
    const since = now();
    pass(3);
    expect(war.outOfTouchSince).toBe(since);
    line.isConnected = true;
    beat();

    expect(war.outOfTouchSince).toBe(0);
  });
});
