// Getting into a room: by hand from the first screen to the war, and when things go wrong at the door.
import type { Page } from '@playwright/test';
import type { Point } from '../../../../src/sim/types.ts';
import { expect, test } from '../../../support/game-page.ts';
import { expectSoon, lookedOver } from '../../../support/page-play.ts';
import { everywhere } from '../everywhere.ts';
import {
  cutOff,
  enterRoom,
  expectStarted,
  knock,
  openRoom,
  PHONE_SIZE,
  reconnect,
  untilInRoom,
  untilSeated,
  untilServerAnswers,
  type Table,
} from '../table.ts';
import { expectSameWar } from '../watching.ts';

// Checks that the line of the lobby says so, soon.
export const expectRoomSays = (page: Page, message: string, words: string, timeout = 12000) =>
  expectSoon(page, message, (text) => self.tools.textOf('#frSay').includes(text), words, { timeout });

const untilRoomSays = (page: Page, words: string) =>
  page.waitForFunction((text) => self.tools.textOf('#frSay').includes(text), words, { timeout: 12000 });

// ---- from the first screen to the war ------------------------------------------------

async function knockAtNoRoom(table: Table, guest: Page) {
  await guest.click('#friendsBtn');
  await guest.fill('#frCode', 'zzzz');
  await untilServerAnswers(guest);
  await table.picture(guest, 'door');
  await guest.click('#frGo');
  await expectRoomSays(guest, 'unknown code is explained', 'No room', 9000);
}

async function comeTooLate(table: Table, code: string) {
  const dee = await table.person('Dee');
  await dee.click('#friendsBtn');
  await knock(dee, code);
  await expectRoomSays(dee, 'late arrival is told', 'already started', 9000);
  await dee.close();
}

// Real input on a phone-size page moves its troops everywhere.
async function orderByHand(guest: Page, host: Page) {
  await lookedOver(guest);
  const seat = await guest.evaluate(() => __game.me);
  const base = await guest.evaluate((): Point => {
    const { x, y } = self.tools.baseOf(__game.me);
    return self.tools.toScreen(x, y);
  });
  await guest.mouse.move(...base);
  await guest.mouse.down();
  await guest.waitForTimeout(900);
  await guest.mouse.up();
  await guest.mouse.click(base[0] + 40, base[1] - 110);
  await expectSoon(
    host,
    'a guest order reaches the host screen',
    (guestSeat) => __game.s.troops.filter(({ o, moving }) => o === guestSeat && moving).length > 5,
    seat,
    { timeout: 5000 },
  );
}

// Wrong code, the full flow by hand, and what the screens look like.
export async function codes(table: Table) {
  const ana = await table.person('Ana', { width: 1280, height: 800 });
  const ben = await table.person('Ben', PHONE_SIZE);
  const cy = await table.person('Cy');
  const everyone = [ana, ben, cy];
  await knockAtNoRoom(table, ben);

  const code = await openRoom(ana);
  expect.soft(code, `code is four letters: ${code}`).toMatch(/^[A-Z]{4}$/);
  await enterRoom(ben, code.toLowerCase());
  await enterRoom(cy, code);
  await untilSeated(ana, 3);
  const colours = await ana.evaluate(() => Net.view!.seats.map(([, colour]) => colour));
  expect.soft(new Set(colours).size, 'everyone gets a different colour').toBe(3);
  expect.soft(await ben.isHidden('#frStart'), 'guest cannot start').toBeTruthy();
  await ana.waitForTimeout(400);
  await table.picture(ana, 'host');
  await table.picture(ben, 'guest');

  await ana.check('#frBot-1');
  await ana.click('#frStart');
  await expectStarted(everyone);
  const seats = await everywhere(everyone, () => __game.me);
  expect.soft(new Set(seats).size, 'seats differ').toBe(3);
  await comeTooLate(table, code);
  await orderByHand(ben, ana);
  await ben.waitForTimeout(700);
  await table.picture(ben, 'play');
  await expectSameWar(everyone, 14);
}

// ---- at the door -----------------------------------------------------------------------

async function waitForAHostWhoIsAway(table: Table, host: Page, guest: Page, code: string) {
  await cutOff(host);
  await guest.click('#friendsBtn');
  await knock(guest, code);
  await untilRoomSays(guest, 'wait here');
  expect.soft(await guest.isEnabled('#frGo'), 'a guest can wait for a host who is away').toBeTruthy();
  await table.picture(guest, 'wait-door');
  await reconnect(host);
  await expectSoon(
    guest,
    'and is let in when they are back',
    () => !document.querySelector<HTMLElement>('#frRoom')!.hidden,
    undefined,
    { timeout: 9000 },
  );
  await untilSeated(host, 2, 12000);
  await cutOff(host);
  await expectRoomSays(guest, 'inside, a line says that the host is away', 'to come back');
  await reconnect(host);
  await expectRoomSays(guest, 'and that they are back', 'to start');
}

// Knocks at a room that is not there, and opens one instead before the answer has come.
async function changeOnesMind(page: Page) {
  await page.click('#friendsBtn');
  await page.fill('#frCode', 'zzzz');
  await page.click('#frGo:not([disabled])');
  await page.waitForTimeout(400);
  await page.click('#frBack');
  await page.click('#frHost:not([disabled])');
  await untilInRoom(page);
  await page.waitForTimeout(6000);
  const isHost = await page.evaluate(() => Net.phase === 'lobby' && Net.host);
  expect.soft(isHost, 'changing your mind on the way in does no harm').toBeTruthy();
  await page.click('#frBack');
}

async function missTheStart(host: Page, guest: Page, missing: Page, code: string) {
  await enterRoom(missing, code);
  await untilSeated(host, 3, 12000);
  await cutOff(missing);
  await untilSeated(host, 2, 12000);
  await host.click('#frStart');
  await expectStarted([host, guest]);
  await reconnect(missing);
  await untilRoomSays(missing, 'already started');
  expect
    .soft(await missing.isVisible('#frDoor'), 'whoever was out of touch when the war began is told so')
    .toBeTruthy();
}

async function openWithoutANetwork(table: Table) {
  const dee = await table.person('Dee');
  await dee.route('**/relay', (route) => route.abort());
  await dee.reload();
  await dee.click('#friendsBtn');
  await untilRoomSays(dee, 'did not answer');
  await dee.unroute('**/relay');
  await dee.route('**/relay', (route) => route.fulfill({ json: { relay: 1 } }));
  await untilServerAnswers(dee, 12000);
  expect.soft(await dee.isEnabled('#frHost'), 'without a network it tries again by itself').toBeTruthy();
}

// Getting into a room when things go wrong.
export async function door(table: Table) {
  const ana = await table.person('Ana');
  const ben = await table.person('Ben', PHONE_SIZE);
  const cy = await table.person('Cy');
  const code = await openRoom(ana);
  await test.step('waiting for a host who is away', () => waitForAHostWhoIsAway(table, ana, ben, code));
  await test.step('changing your mind', () => changeOnesMind(cy));
  await test.step('missing the start', () => missTheStart(ana, ben, cy, code));
  await test.step('without a network', () => openWithoutANetwork(table));
}
