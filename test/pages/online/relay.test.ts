// @ts-nocheck
// Plays online wars through the real relay in Cloudflare's local runtime. What it says to a client without a page is in test/server.
import { expect } from '../../support/game-page.ts';
import { serve } from '../../support/serve.ts';
import { cases } from './cases.ts';
import { test } from './table.ts';

// The cases of cases.ts that matter most here.
const CASES = [
  'codes',
  'blip',
  'war',
  'hostLeaves',
  'morning',
  'dropout',
  'reload',
  'alone',
  'asleep',
  'eight',
  'rematch',
];
async function screens(site, browser, picture) {
  const pg = async (url) =>
    (await (await browser.newContext({ viewport: { width: 390, height: 664 } })).newPage())
      .goto(url)
      .then((r) => r.frame().page());
  const a = await pg(site);
  await a.click('#friendsBtn');
  await a.fill('#frName', 'Ana');
  await a.click('#frHost:not([disabled])');
  await a.waitForSelector('#frRoom:not([hidden])');
  const code = await a.textContent('#frShown');
  expect.soft(await a.textContent('#frCopy'), 'the button offers a link').toBe('Copy link');
  await a.evaluate(() => {
    navigator.clipboard.writeText = async (t) => {
      self.__copied = t;
    };
  });
  await a.click('#frCopy');
  const link = await a.evaluate(() => __copied);
  expect.soft(link, 'the link carries the code').toBe(`${site}/#${code}`);
  const c = await pg(link);
  await c.waitForFunction(() => Net.status === 'ready');
  expect.soft(await c.inputValue('#frCode'), 'opening it fills the code in').toBe(code);
  expect.soft(await c.textContent('#frSay'), 'and says why you are here').toMatch(/invited to room/);
  await picture(c, 'invited');
  await c.fill('#frName', 'Ben');
  await c.click('#frGo');
  await c.waitForSelector('#frRoom:not([hidden])');
  await a.waitForFunction(() => document.querySelector('#frSeats').textContent.includes('Ben'));
  expect.soft(true, 'and joins the room').toBeTruthy();
  await picture(a, 'host');
  const alone = await serve();
  const s = await pg(alone.url);
  await s.click('#friendsBtn');
  await s.waitForFunction(
    () => /only be played solo/.test(document.querySelector('#frSay').textContent),
    null,
    { timeout: 9000 },
  );
  expect.soft(true, 'a copy without a relay says so').toBeTruthy();
  await s.click('#frBack');
  expect.soft(await s.isVisible('#soloBtn'), 'and Back returns to the menu').toBeTruthy();
  await alone.stop();
}

test('screens', ({ relay, browser, picture }) => screens(relay, browser, picture));
for (const name of CASES) test(name, ({ relay, tableAt }) => cases[name](tableAt(`${relay}/`, null)));
