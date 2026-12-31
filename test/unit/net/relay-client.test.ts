// The page's end of its connection to the relay: when it dials, when it gives up, and what the others see of us.
import { happen } from './browser.ts';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { PageMessage, RelayMessage } from '../../../src/protocol.ts';
import { Relay } from '../../../src/relay-client.ts';
import type { Peer, Room } from '../../../src/relay-client.ts';

const OPEN = 1;
const CLOSED = 3;

/** The connections the page has made, the last one at the end. The test is the server. */
let calls: Call[];
class Call {
  readyState = 0;
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: (event: { code: number }) => void;
  sent: (PageMessage | 'ping')[] = [];
  readonly url: string;
  constructor(url: string) {
    this.url = url;
    calls.push(this);
  }
  send(text: string) {
    this.sent.push(text === 'ping' ? text : JSON.parse(text));
  }
  close() {
    this.readyState = CLOSED;
  }
  /** The relay says something. */
  say(message: RelayMessage | 'pong') {
    this.onmessage?.({ data: message === 'pong' ? message : JSON.stringify(message) });
  }
  /** The relay takes the call. */
  answer(here: [string, Record<string, unknown>][] = []) {
    this.readyState = OPEN;
    this.onopen?.();
    this.say({ you: 'ana', here });
  }
  /** The connection ends, and the page notices. */
  end(code = 1006) {
    this.readyState = CLOSED;
    this.onclose?.({ code });
  }
}
const lastCall = () => calls[calls.length - 1];

let room: Room | null = null;
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  vi.stubGlobal('WebSocket', Call);
  vi.stubGlobal('fetch', async () => ({ status: 200, ok: true, json: async () => ({ relay: 1 }) }));
  calls = [];
});
afterEach(async () => {
  await room?.leave();
  room = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** On the way into a room. */
async function dial() {
  const relay = await Relay.find();
  return relay!.join('skirmish-abcd', 'the secret');
}
/** In a room, with these people there. */
async function enter(here: [string, Record<string, unknown>][] = []): Promise<Room> {
  const entering = dial();
  await vi.advanceTimersByTimeAsync(0);
  lastCall().answer(here);
  room = await entering;
  return room;
}
const idsOf = (peers: Peer[]) => peers.map(({ peer }) => peer);

describe('finding the relay', () => {
  test.each([
    { name: 'this copy of the game has none', answer: { status: 404, ok: false }, found: null },
    {
      name: 'something else answers',
      answer: { status: 200, ok: true, json: async () => ({}) },
      found: null,
    },
    {
      name: 'a page answers',
      answer: { status: 200, ok: true, json: async () => Promise.reject(new Error('no JSON')) },
      found: null,
    },
  ])('$name', async ({ answer, found }) => {
    vi.stubGlobal('fetch', async () => answer);

    expect(await Relay.find()).toBe(found);
  });

  test.each([429, 500, 503])('a server that says %i is in trouble', async (status) => {
    vi.stubGlobal('fetch', async () => ({ status, ok: false }));

    await expect(Relay.find()).rejects.toThrow('server');
  });
});

describe('the first call', () => {
  test('goes to the room by its four letters, and says who we are', async () => {
    await enter();

    expect(lastCall().url).toBe('wss://game.example/relay/abcd');
    expect(lastCall().sent[0]).toEqual({
      hello: 'the secret',
      tab: expect.stringMatching(/^\w{5,10}$/),
      n: expect.any(Number),
      p: {},
    });
  });

  test.each([
    { code: 4001, why: 'full' },
    { code: 4010, why: 'moved' },
    { code: 1006, why: 'server' },
  ])('that is refused with $code fails with "$why", and is not made again', async ({ code, why }) => {
    const entering = dial();
    const failed = expect(entering).rejects.toThrow(why);
    await vi.advanceTimersByTimeAsync(0);

    lastCall().end(code);
    await failed;
    await vi.advanceTimersByTimeAsync(20_000);

    expect(calls).toHaveLength(1);
  });

  test('without an answer is given up after eight seconds', async () => {
    const failed = expect(dial()).rejects.toThrow('server');

    await vi.advanceTimersByTimeAsync(7900);
    expect(lastCall().readyState).toBe(0);
    await vi.advanceTimersByTimeAsync(200);

    await failed;
    expect(lastCall().readyState).toBe(CLOSED);
  });
});

describe('a lost connection', () => {
  test('is dialled again, after a wait that doubles up to three seconds', async () => {
    await enter();
    const waits = [];
    for (let i = 0; i < 6; i++) {
      const before = calls.length;
      lastCall().end();
      let wait = 0;
      while (calls.length === before) {
        await vi.advanceTimersByTimeAsync(10);
        wait += 10;
      }
      waits.push(wait);
    }

    expect(waits).toEqual([250, 500, 1000, 2000, 3000, 3000]);
  });

  test('that is back begins with short waits again', async () => {
    await enter();
    for (let i = 0; i < 4; i++) {
      lastCall().end();
      await vi.advanceTimersByTimeAsync(3000);
    }
    lastCall().answer();
    const before = calls.length;

    lastCall().end();
    await vi.advanceTimersByTimeAsync(260);

    expect(calls).toHaveLength(before + 1);
  });

  test('is dialled once more if nobody answers for five seconds', async () => {
    await enter();
    lastCall().end();
    await vi.advanceTimersByTimeAsync(250);
    const call = lastCall();

    await vi.advanceTimersByTimeAsync(4900);
    expect(call.readyState).toBe(0);
    await vi.advanceTimersByTimeAsync(200);

    expect(call.readyState).toBe(CLOSED);
  });

  test('is noticed when nothing has come for nine seconds', async () => {
    await enter();
    const call = lastCall();
    await vi.advanceTimersByTimeAsync(8000);
    expect(call.sent.filter((message) => message === 'ping')).toHaveLength(2);

    await vi.advanceTimersByTimeAsync(4100);

    expect(call.readyState).toBe(CLOSED);
  });

  test('is not suspected while the relay answers', async () => {
    await enter();

    for (let i = 0; i < 10; i++) {
      await vi.advanceTimersByTimeAsync(4000);
      lastCall().say('pong');
    }

    expect(calls).toHaveLength(1);
  });

  test('leaves us alone in the room, and nothing is sent', async () => {
    const here = await enter([['ben', { name: 'Ben' }]]);
    expect(idsOf(here.peers())).toEqual(['ana', 'ben']);

    lastCall().end();

    expect(idsOf(here.peers())).toEqual(['ana']);
    expect(here.order({ a: 1 })).toBe(false);
    expect(here.post('ben', 'want.1.1')).toBe(false);
  });

  test('to a page that has taken our place ends the room', async () => {
    const here = await enter();
    const ended = vi.fn();
    here.onPeers(() => {}, ended);

    lastCall().end(4010);
    await vi.advanceTimersByTimeAsync(20_000);

    expect(ended).toHaveBeenCalledExactlyOnceWith('moved');
    expect(calls).toHaveLength(1);
  });
});

describe('when the phone is back', () => {
  test('it dials at once if it was waiting to', async () => {
    await enter();
    lastCall().end();

    happen('online');

    expect(calls).toHaveLength(2);
  });

  test.each([
    { name: 'a line that answers is kept', isAlive: true, dials: 1 },
    { name: 'a line that says nothing is dropped', isAlive: false, dials: 2 },
  ])('$name', async ({ isAlive, dials }) => {
    await enter();
    await vi.advanceTimersByTimeAsync(100);

    happen('visibilitychange');
    if (isAlive) setTimeout(() => lastCall().say('pong'), 500);
    await vi.advanceTimersByTimeAsync(2000);

    expect(calls).toHaveLength(dials);
  });
});

describe('people', () => {
  test('come, change and go, and those who listen are told once for all that happens at a time', async () => {
    const here = await enter([['ben', { name: 'Ben' }]]);
    const changed = vi.fn();
    here.onPeers(changed);
    await vi.advanceTimersByTimeAsync(10);
    changed.mockClear();

    lastCall().say({ id: 'cleo', p: { name: 'Cleo' } });
    lastCall().say({ left: 'ben' });
    await vi.advanceTimersByTimeAsync(10);

    expect(changed).toHaveBeenCalledOnce();
    expect(idsOf(here.peers())).toEqual(['ana', 'cleo']);
  });

  test('who say goodbye stay to be seen', async () => {
    const here = await enter([['ben', {}]]);

    lastCall().say({ id: 'ben', p: { bye: 1 } });
    lastCall().say({ left: 'ben' });

    expect(here.peers()[1]).toMatchObject({ peer: 'ben', presence: { bye: 1 } });
  });
});

describe('what the others see of us', () => {
  const shownIn = (call: Call) =>
    call.sent.filter((message) => message !== 'ping' && message.p && !message.hello);

  test('is sent at most every 60 ms, and always as it is then', async () => {
    const here = await enter();
    await vi.advanceTimersByTimeAsync(200);
    const call = lastCall();
    call.sent = [];

    await here.presence({ name: 'Ana', color: 1 });
    await vi.advanceTimersByTimeAsync(1);
    await here.presence({ color: 2 });
    await here.presence({ name: null, color: 3 });
    await vi.advanceTimersByTimeAsync(58);
    expect(shownIn(call)).toEqual([{ p: { name: 'Ana', color: 1 } }]);
    await vi.advanceTimersByTimeAsync(2);

    expect(shownIn(call)).toEqual([{ p: { name: 'Ana', color: 1 } }, { p: { color: 3 } }]);
  });

  test('cannot be more than the relay takes', async () => {
    const here = await enter();

    await expect(here.presence({ name: 'x'.repeat(4096) })).rejects.toThrow('invalid_argument');

    expect(here.peers()[0].presence).toEqual({});
  });

  test('is there again at once on a new connection', async () => {
    const here = await enter();
    await here.presence({ name: 'Ana' });

    lastCall().end();
    await vi.advanceTimersByTimeAsync(300);
    lastCall().answer();

    expect(lastCall().sent[0]).toMatchObject({ p: { name: 'Ana' } });
  });
});

test('leaving says goodbye, and nothing dials again', async () => {
  const here = await enter();
  await here.presence({ bye: 1 });

  await here.leave();
  await vi.advanceTimersByTimeAsync(20_000);

  expect(lastCall().sent.at(-1)).toEqual({ p: { bye: 1 } });
  expect(lastCall().readyState).toBe(CLOSED);
  expect(calls).toHaveLength(1);
});
