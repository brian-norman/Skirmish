// Attacks the real relay a little.
//
// All connections come from one address, which may make 40 a minute (JOINS in wrangler.jsonc). The tests before the last one make under 30 together, and the
// last one uses the limit up, so it stays last.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { CloseCode } from '../../src/protocol.ts';
import { startWorker, type RunningWorker } from '../support/worker.ts';
import { dial, idOf, nap, secret, type BareClient } from './bare-client.ts';

const ROOM_IS_FULL = 4001 satisfies CloseCode;
const PERSON_HAS_NEWER_CONNECTION = 4010 satisfies CloseCode;
const PAGE_HAS_NEWER_CALL = 4011 satisfies CloseCode;

let relay: RunningWorker;

beforeAll(async () => {
  relay = await startWorker();
});
afterAll(() => relay.stop());

const join = (room: string, letter: string) => dial(relay.site, room, { hello: secret(letter) });

describe('two people in a room, and a third in another', () => {
  let ann: BareClient;
  let ben: BareClient;
  let stranger: BareClient;

  beforeAll(async () => {
    ann = await join('abcd', 'a');
    ben = await join('abcd', 'b');
    stranger = await join('wxyz', 'c');
  });
  afterAll(() => {
    for (const client of [ann, ben, stranger]) client.socket.close();
  });

  /** What each of them hears in the moments after something is done. */
  async function heardAfter(act: () => void, ms = 150) {
    const clients = [ann, ben, stranger];
    const before = clients.map((client) => client.got.length);
    act();
    await nap(ms);
    const [byAnn, byBen, byStranger] = clients.map((client, i) => client.got.slice(before[i]));
    return { byAnn, byBen, byStranger };
  }

  test('get different ids', () => {
    expect(idOf(ann)).toMatch(/^[0-9a-f]{16}$/);
    expect(idOf(ben)).not.toBe(idOf(ann));
  });

  test('hear on arrival who is there', () => {
    expect(ben.got[0].here![0][0]).toBe(idOf(ann));
    expect(stranger.got[0].here).toEqual([]);
  });

  test('hear the true sender of a message, whatever it claims, and only in their room', async () => {
    const { byBen, byStranger } = await heardAfter(() => ann.send({ p: { name: 'A' }, id: idOf(ben) }));

    expect(byBen).toEqual([{ id: idOf(ann), p: { name: 'A' } }]);
    expect(byStranger).toEqual([]);
  });

  test('hear nothing of oversized and broken messages', async () => {
    const { byBen } = await heardAfter(() => {
      ann.send({ p: { x: 'y'.repeat(5000) } });
      ann.send('not json');
      ann.send('null');
      ann.send({ p: [1] });
      ann.send({ p: 7 });
    });

    expect(byBen).toEqual([]);
    expect(ann.closedWith).toBeNull();
  });

  test('get letters that are for them, in the same room only', async () => {
    const { byAnn, byBen, byStranger } = await heardAfter(() => {
      ann.send({ to: idOf(ben), m: 'hello' });
      ann.send({ to: idOf(stranger), m: 'psst' });
      ann.send({ to: idOf(ben), m: 'y'.repeat(5000) });
      ann.send({ to: 5, m: {} });
    });

    expect(byBen).toEqual([{ from: idOf(ann), m: 'hello' }]);
    expect(byAnn).toEqual([]);
    expect(byStranger).toEqual([]);
  });

  test('get an answer to a ping', async () => {
    const pongs = ann.pongs;

    ann.send('ping');
    await nap(100);

    expect(ann.pongs).toBe(pongs + 1);
  });

  test('hear nothing from somebody who has not said hello', async () => {
    const ghost = await dial(relay.site, 'abcd');

    const { byAnn, byBen } = await heardAfter(() => ghost.send({ p: { name: 'ghost' } }));
    ghost.socket.close();

    expect(byAnn).toEqual([]);
    expect(byBen).toEqual([]);
  });

  test('cannot be reached from pages on other sites', async () => {
    const page = await dial(relay.site, 'abcd', { hello: secret('d'), origin: 'https://example.com' });

    expect(page.got).toEqual([]);
  });

  // Last here: it leaves Ann with nothing more to say for a while.
  test('hear only a part of a flood', async () => {
    const { byBen } = await heardAfter(() => {
      for (let i = 0; i < 300; i++) ann.send({ p: { i } });
    }, 400);

    expect(byBen.length).toBeGreaterThan(20);
    expect(byBen.length).toBeLessThan(130);
  });
});

test('coming back takes over the old connection', async () => {
  const before = await join('back', 'a');
  const after = await join('back', 'a');

  expect(idOf(after)).toBe(idOf(before));
  expect(before.closedWith).toBe(PERSON_HAS_NEWER_CONNECTION);

  after.socket.close();
});

describe('a call of somebody who is already there', () => {
  /** `n` counts the calls of one page, which is what `tab` stands for. */
  async function call(room: string, tab: string, n: number) {
    const client = await dial(relay.site, room);
    client.send({ hello: secret('e'), tab, n });
    await nap(200);
    return client;
  }

  test('does not push out a newer one from the same page when it comes late', async () => {
    const second = await call('late', 't', 2);
    const first = await call('late', 't', 1);

    expect(second.closedWith).toBeNull();
    expect(first.closedWith).toBe(PAGE_HAS_NEWER_CALL);

    second.socket.close();
  });

  test('takes over when it is from another tab, whatever its number', async () => {
    const inOneTab = await call('tabs', 't', 2);
    const inAnother = await call('tabs', 'u', 1);

    expect(inOneTab.closedWith).toBe(PERSON_HAS_NEWER_CONNECTION);
    expect(inAnother.closedWith).toBeNull();

    inAnother.socket.close();
  });
});

test('leaving is announced', async () => {
  const leaver = await join('left', 'a');
  const witness = await join('left', 'b');

  leaver.socket.close();
  await nap(200);

  expect(witness.got.at(-1)).toEqual({ left: idOf(leaver) });

  witness.socket.close();
});

test('a thirteenth person is turned away', async () => {
  const people: BareClient[] = [];
  for (const letter of 'abcdefghijklm') people.push(await join('full', letter));

  expect(people.map((person) => person.closedWith)).toEqual([...Array(12).fill(null), ROOM_IS_FULL]);

  for (const person of people) person.socket.close();
});

test('guessing codes is slowed down', async () => {
  // More than twice the limit, so that it is reached even if a new minute begins halfway.
  const guesses = await Promise.all(Array.from({ length: 90 }, () => dial(relay.site, 'mnpq')));

  const refused = guesses.filter((guess) => guess.closedWith !== null && guess.got.length === 0);
  expect(refused.length).toBeGreaterThan(0);

  for (const guess of guesses) guess.socket.close();
});
