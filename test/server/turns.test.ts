// @ts-nocheck
// How evenly does the real relay hand out the turns? They only come evenly on a computer with nothing else to do, so these tests have it for themselves.
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startWorker } from '../support/worker.ts';
import { dial, nap, secret } from './bare-client.ts';

let relay;
beforeAll(async () => {
  relay = await startWorker();
});
afterAll(() => relay.stop());

async function turns(site) {
  // the clock, and a player whose place in the room was taken by strangers meanwhile
  const call = (hello) => dial(site, 'bcde', hello);
  const a = await call(secret('a'));
  const b = await call(secret('b'));
  const seats = [a, b].map((c) => c.got[0].you);
  b.send({ hello: 'x' });
  a.send({ open: { w: 'w', go: { any: 1 }, seats } });
  await nap(150);
  expect
    .soft(
      [a, b].every((c) => c.got.some((m) => m.war?.go?.any === 1)),
      'the war is announced to everyone',
    )
    .toBeTruthy();
  const at = [];
  a.ws.addEventListener('message', (e) => {
    if (/^{"t"/.test(e.data)) at.push(performance.now());
  });
  a.send({ sync: { w: 'w', era: '', at: 0, n: 2 } });
  const beat = setInterval(() => a.send({ a: 0 }), 1000);
  b.ws.close();
  await nap(12000);
  const gaps = at.slice(1).map((t, i) => t - at[i]);
  const pairs = gaps.filter((g) => g < 40).length;
  expect
    .soft(
      gaps.length > 100 && pairs < 6,
      `turns come one by one: ${pairs} of ${gaps.length} came right behind another`,
    )
    .toBeTruthy();
  const crowd = await Promise.all(Array.from('abcdefghijk', (x) => call('strangers'.repeat(3) + x)));
  const back = await call();
  back.send({ hello: secret('b'), p: { name: 'B' } });
  await nap(250);
  expect
    .soft(
      back.shut === null && back.got[0]?.war?.go && crowd.every((c) => c.shut === null),
      'a player gets back in however full the room is',
    )
    .toBeTruthy();
  expect
    .soft(
      a.got.some((m) => m.id === seats[1] && m.p.name === 'B'),
      'and has their name from the first moment',
    )
    .toBeTruthy();
  clearInterval(beat);
  for (const c of [a, back, ...crowd]) c.ws.close();
}

test('turns', () => turns(relay.site));
