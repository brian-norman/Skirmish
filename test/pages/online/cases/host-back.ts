// The page of the host is reloaded, or closed by the phone, before the war. The room waits for them, but for nobody else.
import type { Page } from '@playwright/test';
import type { Lodge } from '../../../../src/net.ts';
import { expect, test } from '../../../support/game-page.ts';
import { leaveForMenu } from '../../../support/page-play.ts';
import {
  comeBack,
  enterRoom,
  expectStarted,
  openRoom,
  PHONE_SIZE,
  untilInRoom,
  untilSeated,
  type Table,
} from '../table.ts';
import { expectBack, expectSameWar } from '../watching.ts';
import { expectRoomSays } from './rooms.ts';

const settingsAndPeople = (page: Page) =>
  page.evaluate(() => {
    const { mode, bots, level, seats } = Net.view!;
    return { mode, bots, level, seats };
  });

interface Lobby {
  host: Page;
  guest: Page;
  // Comes while the host is away.
  late: Page;
  code: string;
}

async function chooseSettings({ host, guest }: Lobby) {
  await host.check('#frMode-sides');
  await host.check('#frBot-2');
  await host.check('#frLevel-hard');
  await host.click('#frSide1 button');
  await guest.waitForFunction(() => Net.view!.level === 'hard' && Net.view!.seats[0][3] === 1);
}

async function returnToTheRoom(table: Table, { host, guest, late, code }: Lobby) {
  const before = await settingsAndPeople(guest);
  const id = await host.evaluate(() => Net.me);
  await table.leave(host);
  const wayBack = (await host.textContent('#rejoin')) ?? '';
  const look = await host.getAttribute('#rejoin', 'class');
  expect
    .soft(
      wayBack.includes(`Back to room ${code}`) && look === 'go',
      `the menu leads with the way back: ${wayBack}`,
    )
    .toBeTruthy();
  await host.waitForTimeout(400);
  await table.picture(host, 'host-menu');

  await late.click('#friendsBtn');
  await late.fill('#frCode', code);
  await late.click('#frGo:not([disabled])');
  await expectRoomSays(guest, 'the guest is told that the host is away', 'to come back', 30000);
  await comeBack(host);
  await untilInRoom(host);
  await untilSeated(host, 3, 12000);
  await untilSeated(guest, 3, 12000);
  await expect(late.locator('#frRoom'), 'and someone who came meanwhile is let in').toBeVisible({
    timeout: 9000,
  });
  const after = await settingsAndPeople(guest);
  const isSameHost = (await host.evaluate(() => Net.host && Net.me)) === id;
  expect
    .soft(
      { code: await host.textContent('#frShown'), isSameHost, ...after, seats: after.seats.slice(0, 2) },
      'the room, its settings and its people are as they were',
    )
    .toEqual({ code, isSameHost: true, ...before });
  await host.waitForTimeout(300);
  await table.picture(host, 'host-back');
}

// The page goes after the server began the war, and before it heard of that.
async function leaveAsTheWarBegins(table: Table, { host, guest, late, code }: Lobby) {
  if (!table.rooms) return;
  const { room } = table.rooms.rooms.get(code.toLowerCase())!;
  await host.evaluate(() => {
    void Net.start();
  });
  while (!room.war) await new Promise((resolve) => setTimeout(resolve, 1));
  table.networkOf(host).die();
  await table.leave(host);
  await expectStarted([guest, late]);
  const wayBack = await host.textContent('#rejoin');
  expect.soft(wayBack, 'the way back leads into the war if it has begun').toContain(code);
  await comeBack(host);
  const everyone = [host, guest, late];
  await expectBack(everyone, 0);
  await expectSameWar(everyone, 6);
  await leaveForMenu(host);
  expect
    .soft(await host.textContent('#rejoin'), 'from then on the menu offers the war')
    .toMatch(/Rejoin room/);
}

// Gives the way back to a room that a browser keeps another secret, so that it is somebody else who comes.
const keepAnotherKey = (page: Page, letter: string) =>
  page.evaluate((instead) => {
    const lodge: Lodge = JSON.parse(localStorage['skirmish.host']);
    localStorage['skirmish.host'] = JSON.stringify({ ...lodge, key: instead.repeat(20) });
  }, letter);

async function findSomebodyElseInTheRoom(table: Table) {
  const dee = await table.person('Dee');
  const left = await openRoom(dee);
  await dee.click('#frBack');
  await dee.click('#frBack');
  expect.soft(await dee.isHidden('#rejoin'), 'a host who left on purpose is not asked back').toBeTruthy();

  const code = await openRoom(dee);
  await table.leave(dee);
  await keepAnotherKey(dee, 'k');
  const taker = await table.secondPage(dee);
  await comeBack(taker);
  await untilInRoom(taker);
  await keepAnotherKey(dee, 'q');
  await comeBack(dee);
  await expectRoomSays(dee, 'a host who comes too late is told so', 'Somebody else has that room', 9000);
  const isOut = await dee.evaluate(() => Net.phase === 'idle');
  const isIn = await taker.evaluate(() => Net.phase === 'lobby');
  expect
    .soft(isOut && isIn && code !== left, 'nobody takes a room that has another host by now')
    .toBeTruthy();
}

export async function hostBack(table: Table) {
  const host = await table.person('Ana', PHONE_SIZE);
  const guest = await table.person('Ben');
  const late = await table.person('Cy');
  const code = await openRoom(host);
  await enterRoom(guest, code);
  await untilSeated(host, 2, 12000);
  const lobby: Lobby = { host, guest, late, code };
  await chooseSettings(lobby);
  await test.step('back to a room that waits', () => returnToTheRoom(table, lobby));
  await test.step('back when the war has begun', () => leaveAsTheWarBegins(table, lobby));
  await test.step('back to a room of somebody else', () => findSomebodyElseInTheRoom(table));
}
