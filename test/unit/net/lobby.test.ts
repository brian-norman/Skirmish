// The lobby: who sits where, who leads, and which war is the one we are waiting for.
import './browser.ts';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  arrangeLobby,
  openAgainSoon,
  peopleChanged,
  pickSide,
  setProfile,
  setup,
  start,
} from '../../../src/net/lobby.ts';
import { lobby } from '../../../src/net/lobby-state.ts';
import { readWord } from '../../../src/net/relay-words.ts';
import { namesOfAsking, rematch } from '../../../src/net/rematch.ts';
import { callbacks, session } from '../../../src/net/session.ts';
import { warIdOf } from '../../../src/net/settings.ts';
import type { WarNews } from '../../../src/protocol.ts';
import { hostLobby, joinLobby, ME, person, row, settings, sitInWar } from './room.ts';

beforeEach(() => {
  vi.useFakeTimers();
  vi.advanceTimersByTime(1000);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('as host', () => {
  test('we are first, and the others follow in the order in which they came', () => {
    const table = hostLobby(person('ben'), person('cleo'));
    arrangeLobby();
    table.people = [table.people[0], person('dora'), person('cleo')];

    arrangeLobby();

    expect(lobby.view?.seats.map(([id]) => id)).toEqual([ME, 'cleo', 'dora']);
  });

  test.each([
    { name: 'who has not said who they are', presence: { name: undefined }, stale: '' },
    { name: 'who has an old copy of the game', presence: { v: 2 }, stale: 'ben' },
    { name: 'who has said goodbye', presence: { bye: 1 }, stale: '' },
  ])('somebody $name has no seat', ({ presence, stale }) => {
    hostLobby(person('ben', presence));

    arrangeLobby();

    expect(lobby.view?.seats.map(([id]) => id)).toEqual([ME]);
    expect(lobby.view?.stale).toBe(stale);
  });

  test('there are eight seats', () => {
    hostLobby(...Array.from({ length: 9 }, (_, i) => person(`p${i}`)));

    arrangeLobby();

    expect(lobby.view?.seats).toHaveLength(8);
    expect(lobby.view?.bots).toBe(0);
  });

  test('two who like the same colour get different ones, and nonsense is the first', () => {
    hostLobby(person('ben', { color: 7 }), person('cleo', { color: 7 }), person('dora', { color: 'red' }));

    arrangeLobby();

    expect(lobby.view?.seats.map(([, color]) => color)).toEqual([0, 7, 1, 2]);
  });

  test('whoever has not picked a side joins the smaller one, and stays there', () => {
    const table = hostLobby(person('ben', { side: 0 }), person('cleo'), person('dora'));
    const sides = () => lobby.view?.seats.map(([, , , side]) => side);
    arrangeLobby();
    expect(sides()).toEqual([0, 0, 1, 1]);

    table.people[1] = person('ben', { side: 1 });
    arrangeLobby();

    expect(sides()).toEqual([0, 1, 1, 1]);
  });

  test.each([
    { name: 'alone we play a computer', others: 0, mode: 'free' as const, bots: 0, get: 1 },
    { name: 'two can play without', others: 1, mode: 'free' as const, bots: 0, get: 0 },
    { name: 'against computers there is at least one', others: 1, mode: 'coop' as const, bots: 0, get: 1 },
    { name: 'computers make room for people', others: 4, mode: 'free' as const, bots: 6, get: 3 },
  ])('$name', ({ others, mode, bots, get }) => {
    hostLobby(...Array.from({ length: others }, (_, i) => person(`p${i}`)));

    setup({ mode, bots });

    expect(lobby.view).toMatchObject({ mode, bots: get });
  });

  test('the others are told only what is new', () => {
    const { shown } = hostLobby(person('ben'));

    arrangeLobby();
    arrangeLobby();
    setProfile({ name: 'Anna', color: 0 });

    expect(shown.map(({ name }) => name)).toEqual(['Ana', 'Anna']);
  });

  // Whoever is in the room can so keep a host from ever starting: nobody gets a seat any more, and the button does nothing.
  test.fails('a name that cannot be made a text does not stop the lobby', () => {
    hostLobby(person('ben', { name: { toString: 1 } }));

    expect(arrangeLobby).not.toThrow();
  });
});

describe('starting', () => {
  test('asks the relay to begin with everyone who has a seat', () => {
    const { orders } = hostLobby(person('ben'));

    start();

    const { w, go, seats } = orders[0].open!;
    expect(go).toMatchObject({ seats: lobby.view!.seats, bots: 1, level: 'normal', mode: 'free' });
    expect(seats).toEqual(['ana', 'ben']);
    expect(w).toBe(warIdOf(go));
    // It begins when the relay says so.
    expect(session.phase).toBe('lobby');
  });

  test('asks once, however often it is pressed', () => {
    const { orders } = hostLobby(person('ben'));

    start();
    start();
    vi.advanceTimersByTime(3000);
    start();

    expect(orders).toHaveLength(2);
  });

  test('does nothing with nobody to fight', () => {
    const { orders } = hostLobby(person('ben', { side: 0 }));
    pickSide(0);
    setup({ mode: 'sides', bots: 0 });

    start();

    expect(orders).toEqual([]);
  });

  test('asks again for a while if somebody is still in the war before', () => {
    const { orders, room } = hostLobby(person('ben'));
    start();

    for (let i = 0; i < 20; i++) {
      readWord(room, { no: 1 });
      vi.advanceTimersByTime(1000);
    }

    expect(orders).toHaveLength(16);
    expect(openAgainSoon()).toBe(false);
  });
});

describe('as guest', () => {
  const host = (presence = {}) =>
    person('ben', {
      lead: 1,
      set: { seats: [row('ben', 4), row(ME, 9)], bots: 3, level: 'hard', mode: 'chess' },
      ...presence,
    });

  test('the lobby is what its host shows, as far as it makes sense', () => {
    joinLobby(host());

    peopleChanged();

    expect(lobby.view).toEqual({ seats: [row('ben', 4), row(ME, 0)], bots: 3, level: 'hard', mode: 'free' });
    expect(callbacks.change).toHaveBeenCalledOnce();
  });

  test.each([
    { name: 'the host leaves', presence: { bye: 1 }, why: 'host' },
    { name: 'the war begins without us', presence: { set: { closed: 1 } }, why: 'started' },
  ])('we are out when $name', ({ presence, why }) => {
    joinLobby(host(presence));

    peopleChanged();

    expect(callbacks.lost).toHaveBeenCalledWith(why, 'lobby');
    expect(session).toMatchObject({ phase: 'idle', room: null });
  });

  test('a host who is away is not gone', () => {
    joinLobby(host()).people.pop();

    peopleChanged();

    expect(session.phase).toBe('lobby');
    expect(callbacks.lost).not.toHaveBeenCalled();
  });

  // A page that says it is a host, and shows this, stops the lobby of whoever follows it.
  test.fails('seats that are no list do no harm', () => {
    joinLobby(host({ set: { seats: 'all of them' } }));

    expect(peopleChanged).not.toThrow();
  });
});

describe('the war that begins', () => {
  const news = (by: string, more = {}): WarNews => ({ w: 'x', by, go: { ...settings(), ...more } });

  test.each([
    { name: 'opened by our host', war: news('ben'), begins: true },
    { name: 'opened by somebody else who is here and in it', war: news('cleo'), begins: true },
    { name: 'opened by a stranger', war: news('dora'), begins: false },
    { name: 'that nobody can play', war: news('ben', { mode: 'chess' }), begins: false },
    { name: 'that we have no seat in', war: { ...news('ben'), go: null }, begins: false },
  ])('is ours: $begins, if it is one $name', ({ war, begins }) => {
    const { room } = joinLobby(person('ben', { lead: 1 }), person('cleo'));
    lobby.view = { ...settings(), level: 'normal' };

    readWord(room, { war });

    expect(session.phase).toBe(begins ? 'play' : 'lobby');
    expect(callbacks.start).toHaveBeenCalledTimes(begins ? 1 : 0);
  });

  test('is not the one before', () => {
    const { room } = joinLobby(person('ben', { lead: 1 }));
    lobby.previousWar = { id: warIdOf(settings()), seats: ['ana', 'ben', 'cleo'] };

    readWord(room, { war: news('ben') });

    expect(session.phase).toBe('lobby');
  });
});

describe('a rematch', () => {
  /** Ben as he asks for one. */
  const asking = person('ben', {
    lead: 1,
    set: { seats: [row('ben', 1)], bots: 0, level: 'hard', mode: 'free' },
  });

  /** The end screen of a war that is over, on this seat. */
  function endOfWar(seat: number, ...others: ReturnType<typeof person>[]) {
    const seats = [row('ben', 1), row('cleo', 2)];
    seats.splice(seat, 0, row(ME, 5));
    const table = sitInWar({}, ...others);
    Object.assign(table.war, { seat, settings: settings({ seats, bots: 2, level: 'hard' }) });
    table.war.s!.over = 0;
    return table;
  }

  test('is led by whoever asks first, with the same settings', () => {
    const table = endOfWar(0, person('ben', { again: undefined }), person('cleo', { again: undefined }));

    expect(rematch({ name: 'Ana', color: 3 })).toBe(true);

    expect(lobby.isHost).toBe(true);
    expect(table.orders).toEqual([{ a: 50, over: 1 }]);
    // Those on the end screen have no seat until they ask.
    expect(lobby.view).toMatchObject({ seats: [[ME, 5, 'Ana', expect.any(Number)]], bots: 2, level: 'hard' });
  });

  test('is joined by whoever asks later', () => {
    endOfWar(0, asking);

    rematch({ name: 'Ana', color: 3 });

    expect(lobby).toMatchObject({ isHost: false, hostId: 'ben' });
    expect(lobby.view?.seats).toEqual([row('ben', 1)]);
  });

  test.each([
    { seat: 0, isHost: true },
    { seat: 1, isHost: false },
  ])('of two who ask at once the earlier seat leads. On seat $seat: $isHost', ({ seat, isHost }) => {
    const table = endOfWar(seat, person('ben', { again: undefined }));
    rematch({ name: 'Ana', color: 3 });
    // As the relay would show us: we lead too.
    table.people = [person(ME, { lead: 1, set: { seats: [row(ME, 5)] } }), asking];

    peopleChanged();

    expect(lobby.isHost).toBe(isHost);
    expect(lobby.hostId).toBe(isHost ? ME : 'ben');
    // Whoever gives way says so.
    expect(table.shown.at(-1)).toEqual(
      isHost ? expect.objectContaining({ lead: 1 }) : { lead: null, set: null },
    );
  });

  test.each([
    { name: 'the war goes on', spoil: (table: ReturnType<typeof endOfWar>) => (table.war.s!.over = null) },
    {
      name: 'we are not connected',
      spoil: (table: ReturnType<typeof endOfWar>) => (table.line.isConnected = false),
    },
  ])('is not possible while $name', ({ spoil }) => {
    spoil(endOfWar(0, person('ben')));

    expect(rematch({ name: 'Ana', color: 3 })).toBe(false);
    expect(session.phase).toBe('play');
  });

  test('is asked for by those who were in the war', () => {
    endOfWar(0, person('ben', { name: ' Ben ' }), person('cleo', { name: '' }), person('dora'));

    expect(namesOfAsking()).toEqual(['Ben', 'Someone']);
  });
});
