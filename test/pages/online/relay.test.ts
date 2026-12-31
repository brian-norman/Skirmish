// Plays online wars through the real relay in Cloudflare's local runtime. What it says to a client without a page is in test/server.
import type { Browser, Page } from '@playwright/test';
import { expect, type Picture } from '../../support/game-page.ts';
import { expectSoon } from '../../support/page-play.ts';
import { serve } from '../../support/serve.ts';
import { cases, type CaseName } from './cases/all.ts';
import { PHONE_SIZE, test, untilInRoom, untilServerAnswers } from './table.ts';

// The cases that matter most here, longest first so they start early.
const CASES: CaseName[] = [
  'morning',
  'asleep',
  'dropout',
  'reload',
  'war',
  'eight',
  'codes',
  'rematch',
  'hostLeaves',
  'blip',
  'alone',
];

async function openPhone(browser: Browser, address: string) {
  const context = await browser.newContext({ viewport: PHONE_SIZE });
  const page = await context.newPage();
  await page.goto(address);
  return page;
}

// Presses the button that copies an invitation, and says what was copied.
async function copyInvitation(host: Page) {
  expect.soft(await host.textContent('#frCopy'), 'the button offers a link').toBe('Copy link');
  await host.evaluate(() => {
    navigator.clipboard.writeText = (text) => {
      self.copied = text;
      return Promise.resolve();
    };
  });
  await host.click('#frCopy');
  return host.evaluate(() => self.copied);
}

async function followInvitation(site: string, browser: Browser, picture: Picture) {
  const host = await openPhone(browser, site);
  await host.click('#friendsBtn');
  await host.fill('#frName', 'Ana');
  await host.click('#frHost:not([disabled])');
  await untilInRoom(host);
  const code = await host.textContent('#frShown');
  const link = await copyInvitation(host);
  expect.soft(link, 'the link carries the code').toBe(`${site}/#${code}`);

  const guest = await openPhone(browser, link);
  await untilServerAnswers(guest);
  expect.soft(await guest.inputValue('#frCode'), 'opening it fills the code in').toBe(code);
  expect.soft(await guest.textContent('#frSay'), 'and says why you are here').toMatch(/invited to room/);
  await picture(guest, 'invited');
  await guest.fill('#frName', 'Ben');
  await guest.click('#frGo');
  await untilInRoom(guest);
  await expectSoon(host, 'and joins the room', () =>
    document.querySelector('#frSeats')!.textContent.includes('Ben'),
  );
  await picture(host, 'host');
}

async function openWithoutARelay(browser: Browser) {
  const alone = await serve();
  const page = await openPhone(browser, alone.url);
  await page.click('#friendsBtn');
  await expectSoon(
    page,
    'a copy without a relay says so',
    () => /only be played solo/.test(document.querySelector('#frSay')!.textContent),
    undefined,
    { timeout: 9000 },
  );
  await page.click('#frBack');
  expect.soft(await page.isVisible('#soloBtn'), 'and Back returns to the menu').toBeTruthy();
  await alone.stop();
}

for (const name of CASES) test(name, ({ relay, tableAt }) => cases[name](tableAt(`${relay}/`, null)));

test('screens', async ({ relay, browser, picture }) => {
  await test.step('an invitation by link', () => followInvitation(relay, browser, picture));
  await test.step('a copy of the game without a relay', () => openWithoutARelay(browser));
});
