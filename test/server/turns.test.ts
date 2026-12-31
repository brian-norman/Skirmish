// How evenly does the real relay hand out the turns, and does a player get back in? Turns only come evenly on a computer with nothing else to do, so these
// tests have it for themselves.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { RelayMessage } from '../../src/protocol.ts';
import { startWorker, type RunningWorker } from '../support/worker.ts';
import { dial, idOf, nap, secret, type BareClient } from './bare-client.ts';

const ROOM = 'bcde';
const SETTINGS = { any: 1 };
/** Turns nearer to each other than this came as a pair, in milliseconds. */
const RIGHT_BEHIND = 40;

// The clock runs, and one player's place in the room is taken by strangers meanwhile.
describe('a war of two, one of whom is away for a while', () => {
  let relay: RunningWorker;
  let ann: BareClient;
  let ben: BareClient;
  let strangers: BareClient[];
  let benAgain: BareClient;
  let benId: string;
  /** What each had heard soon after the war was opened. */
  let heardAtStart: RelayMessage[][];
  /** The time between a turn and the next, in milliseconds. */
  let gaps: number[];

  beforeAll(async () => {
    relay = await startWorker();
    const join = (hello: string) => dial(relay.site, ROOM, { hello });
    ann = await join(secret('a'));
    ben = await join(secret('b'));
    benId = idOf(ben);
    ben.send({ hello: 'x' });
    ann.send({ open: { w: 'w', go: SETTINGS, seats: [idOf(ann), benId] } });
    await nap(150);
    heardAtStart = [ann, ben].map((client) => [...client.got]);

    const turnsAt: number[] = [];
    ann.socket.addEventListener('message', ({ data }) => {
      if (/^{"t"/.test(data)) turnsAt.push(performance.now());
    });
    ann.send({ sync: { w: 'w', era: '', at: 0, n: 2 } });
    const checkingIn = setInterval(() => ann.send({ a: 0 }), 1000);
    ben.socket.close();
    await nap(12_000);
    gaps = turnsAt.slice(1).map((at, i) => at - turnsAt[i]);

    strangers = await Promise.all(
      Array.from('abcdefghijk', (letter) => join('strangers'.repeat(3) + letter)),
    );
    benAgain = await dial(relay.site, ROOM);
    benAgain.send({ hello: secret('b'), p: { name: 'B' } });
    await nap(250);
    clearInterval(checkingIn);
  });
  afterAll(async () => {
    for (const client of [ann, benAgain, ...strangers]) client.socket.close();
    await relay.stop();
  });

  test('is announced to both', () => {
    for (const heard of heardAtStart) {
      expect(heard).toContainEqual({ war: expect.objectContaining({ go: SETTINGS }) });
    }
  });

  test('has its turns come one by one', () => {
    const pairs = gaps.filter((gap) => gap < RIGHT_BEHIND);

    expect(gaps.length).toBeGreaterThan(100);
    expect(pairs.length, `of ${gaps.length} turns came right behind another`).toBeLessThan(6);
  });

  test('lets the player back in, however full the room is', () => {
    expect(benAgain.closedWith).toBeNull();
    expect(benAgain.got[0].war?.go).toEqual(SETTINGS);
    expect(strangers.map((stranger) => stranger.closedWith)).toEqual(strangers.map(() => null));
  });

  test('shows their name from the first moment they are back', () => {
    const newsOfBen = ann.got.filter((message) => message.id === benId);

    expect(newsOfBen).toContainEqual({ id: benId, p: { name: 'B' } });
  });
});
