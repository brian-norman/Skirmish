// @ts-nocheck
// Attacks the real relay a little.
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startWorker } from '../support/worker.ts';
import { dial, nap, secret } from './bare-client.ts';

let relay;
beforeAll(async () => {
  relay = await startWorker();
});
afterAll(() => relay.stop());

async function attack(site) {
  const a = await dial(site, 'abcd', secret('a'));
  const b = await dial(site, 'abcd', secret('b'));
  const z = await dial(site, 'wxyz', secret('c'));
  const ida = a.got[0]?.you;
  const idb = b.got[0]?.you;
  expect.soft(/^[0-9a-f]{16}$/.test(ida) && ida !== idb, 'two people get different ids').toBeTruthy();
  expect.soft(b.got[0].here[0][0], 'the second hears about the first').toBe(ida);
  a.send({ p: { name: 'A' }, id: idb });
  await nap(150);
  expect
    .soft(
      b.got.some((m) => m.id === ida && m.p.name === 'A') && !b.got.some((m) => m.id === idb),
      'messages carry the true sender, whatever they claim',
    )
    .toBeTruthy();
  expect.soft(z.got.length, 'other rooms hear nothing').toBe(1);
  let n = b.got.length;
  a.send({ p: { x: 'y'.repeat(5000) } });
  a.send('not json');
  a.send('null');
  a.send({ p: [1] });
  a.send({ p: 7 });
  await nap(150);
  expect.soft(b.got.length === n && a.shut === null, 'oversized and broken messages go nowhere').toBeTruthy();
  const w = z.got.length;
  const m = b.got.length;
  const x = a.got.length;
  a.send({ to: idb, m: 'hello' });
  a.send({ to: z.got[0].you, m: 'psst' });
  a.send({ to: idb, m: 'y'.repeat(5000) });
  a.send({ to: 5, m: {} });
  await nap(150);
  expect
    .soft(
      b.got.length === m + 1 &&
        b.got.at(-1).from === ida &&
        b.got.at(-1).m === 'hello' &&
        a.got.length === x &&
        z.got.length === w,
      'a letter reaches one person, in the same room only',
    )
    .toBeTruthy();
  n = b.got.length;
  a.send('ping');
  await nap(100);
  expect.soft(a.got.includes('pong'), 'ping is answered').toBeTruthy();
  for (let i = 0; i < 300; i++) a.send({ p: { i } });
  await nap(400);
  const through = b.got.length - n;
  expect.soft(through > 20 && through < 130, `a flood is thinned (${through} of 300 passed)`).toBeTruthy();
  const quiet = await dial(site, 'abcd');
  quiet.send({ p: { name: 'ghost' } });
  await nap(150);
  expect
    .soft(
      b.got.some((m) => m.p?.name === 'ghost'),
      'nobody speaks before saying hello',
    )
    .toBeFalsy();
  quiet.ws.close();
  const again = await dial(site, 'abcd', secret('a'));
  expect
    .soft(again.got[0].you === ida && a.shut === 4010, 'coming back takes over the old connection')
    .toBeTruthy();
  const call = async (tab, n) => {
    const c = await dial(site, 'abcd');
    c.send({ hello: secret('e'), tab, n });
    await nap(200);
    return c;
  };
  const second = await call('t', 2);
  const first = await call('t', 1);
  expect
    .soft(
      second.shut === null && first.shut === 4011,
      'a late call does not push out the newer one from the same page',
    )
    .toBeTruthy();
  const other = await call('u', 1);
  expect.soft(second.shut === 4010 && other.shut === null, 'but another tab does').toBeTruthy();
  other.ws.close();
  await nap(150);
  again.ws.close();
  await nap(200);
  expect.soft(b.got.at(-1).left, 'leaving is announced').toBe(ida);
  const crowd = [];
  for (let i = 0; i < 12; i++) crowd.push(await dial(site, 'abcd', 'crowd'.repeat(4) + 'abcdefghijkl'[i]));
  expect
    .soft(
      crowd.slice(0, 11).every((c) => c.shut === null) && crowd[11].shut === 4001,
      'a thirteenth person is turned away',
    )
    .toBeTruthy();
  expect
    .soft(
      (await dial(site, 'abcd', secret('d'), 'https://example.com')).got.length,
      'pages on other sites cannot use it',
    )
    .toBe(0);
  for (const c of [b, z, ...crowd]) c.ws.close();
}
async function guessCodes(site) {
  const tries = [];
  for (let i = 0; i < 90; i++)
    /* over 40 even if a minute ticks over halfway */ tries.push(dial(site, 'mnpq', null));
  const r = await Promise.all(tries);
  expect
    .soft(
      r.some((c) => c.shut !== null && !c.got.length),
      'guessing codes is slowed down',
    )
    .toBeTruthy();
  r.forEach((c) => c.ws.close());
}

test('attack', async () => {
  await attack(relay.site);
  await guessCodes(relay.site);
});
