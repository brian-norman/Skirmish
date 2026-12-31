// An online war when nothing goes wrong: a morning, four people, a full room of eight, and giving up.
import type { Page } from '@playwright/test';
import type { Room } from '../room.ts';
import { expect } from '../../../support/game-page.ts';
import { comesTrue, warTime } from '../../../support/page-play.ts';
import { everywhere, expectEverywhere } from '../everywhere.ts';
import { enterRoom, expectStarted, knock, openRoom, PHONE_SIZE, untilSeated, type Table } from '../table.ts';
import { expectSameWar, letThemPlay } from '../watching.ts';
import { expectRoomSays } from './rooms.ts';

export async function morning(table: Table) {
  const ana = await table.person('Ana');
  const ben = await table.person('Ben');
  await table.beginWar([ana, ben], 1);
  await ana.waitForSelector('#dawn:not([hidden])', { timeout: 75000 });
  await ben.waitForSelector('#dawn:not([hidden])');
  await ana.click('#cards button >> nth=0');
  await ana.waitForFunction(() => /others/.test(self.tools.textOf('#netNote')));
  await table.picture(ana, 'wait');
  const dawn = await warTime(ana);
  await ana.waitForTimeout(1200);
  expect.soft(await warTime(ana), 'the world waits for the slower player').toBe(dawn);
  const goesOn = await comesTrue(ana, (time) => __game.s.t > time, dawn, { timeout: 17000 });
  expect(goesOn, 'and moves on when time runs out').toBeTruthy();
  await ben.waitForSelector('#dawn', { state: 'hidden', timeout: 3000 });
  await expectSameWar([ana, ben], 10);
}

// ---- how much is said ----------------------------------------------------------------------

const messageCounts = (pages: Page[]) => everywhere(pages, () => ({ ...Relay.stats }));

export async function war(table: Table) {
  const everyone = await table.people('Ana', 'Ben', 'Cy', 'Dee');
  await table.beginWar(everyone, 1);
  await letThemPlay(everyone, 250);
  const before = await messageCounts(everyone);
  await expectSameWar(everyone, 30);
  const after = await messageCounts(everyone);
  const perSecond = after.map(({ sent }, i) => (sent - before[i].sent) / 30);
  expect
    .soft(
      perSecond.every((messages) => messages > 0),
      `messages sent per player per second: ${perSecond.map((n) => n.toFixed(1)).join(', ')}`,
    )
    .toBeTruthy();
  expect
    .soft(
      after.every(({ over }) => !over),
      `messages fit: largest ${Math.max(...after.map(({ max }) => max))} bytes`,
    )
    .toBeTruthy();
}

// A full room, on small screens so that one computer can draw them all.
export async function eight(table: Table) {
  const small = { width: 340, height: 300 };
  const everyone: Page[] = [];
  for (const name of ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal']) {
    everyone.push(await table.person(name, name === 'Ben' ? PHONE_SIZE : small));
  }
  const [ana, ben] = everyone;
  const code = await openRoom(ana);
  await Promise.all(everyone.slice(1).map((guest) => enterRoom(guest, code)));
  await untilSeated(ana, 8);
  const colours = await ana.evaluate(() => Net.view!.seats.map(([, colour]) => colour));
  expect.soft(new Set(colours).size, 'eight different colours').toBe(8);
  await untilSeated(ben, 8);
  await table.picture(ben, 'eight-room');

  const zed = await table.person('Zed', small);
  await zed.click('#friendsBtn');
  await knock(zed, code);
  await expectRoomSays(zed, 'a ninth is told it is full', 'full', 9000);
  await zed.close();

  // On so small a screen the button may be out of reach.
  await ana.evaluate(() => self.tools.press('#frStart'));
  await expectStarted(everyone);
  const seats = await everywhere(everyone, () => __game.me);
  expect.soft(new Set(seats).size, 'eight seats').toBe(8);
  await letThemPlay(everyone, 500);
  const before = await messageCounts(everyone);
  const began = Date.now();
  await expectSameWar(everyone, 20);
  await table.picture(ben, 'eight-play');
  const after = await messageCounts(everyone);
  const sent = after.reduce((sum, counts, i) => sum + counts.sent - before[i].sent, 0);
  const perSecond = (sent / (Date.now() - began)) * 1000;
  expect
    .soft(
      after.every(({ over }) => !over),
      `largest message ${Math.max(...after.map(({ max }) => max))} bytes, ${perSecond.toFixed(0)} messages a second in all`,
    )
    .toBeTruthy();
}

// ---- giving up -----------------------------------------------------------------------------

// Once the end is on every screen, nobody keeps the clock of the war running any more.
async function expectClockStops(table: Table, pages: Page[], room: Room) {
  const [, ben] = pages;
  const calls = () => pages.map((page) => table.networkOf(page).wires.size).join();
  const callsAtTheEnd = calls();
  for (let i = 0; i < 60 && room.timer; i++) await ben.waitForTimeout(500);
  expect.soft(room.timer, 'with the end on every screen the clock stops').toBeFalsy();
  const turn = room.war?.turn;
  await ben.waitForTimeout(6000);
  const isLeftAlone =
    (await ben.isVisible('#end')) && (await ben.isHidden('#away')) && (await ben.isHidden('#netNote'));
  expect
    .soft(
      !room.timer &&
        turn !== undefined &&
        room.war?.turn === turn &&
        calls() === callsAtTheEnd &&
        isLeftAlone,
      'and nobody calls again or starts it',
    )
    .toBeTruthy();
}

// Two people in the endgame, and one of them has had enough. The endgame is set by hand in every copy.
export async function concede(table: Table) {
  const everyone = await table.people('Ana', 'Ben', 'Cy');
  const [ana, ben] = everyone;
  await table.beginWar(everyone, 0);
  await everywhere(everyone, () => {
    const { s } = __game;
    s.players[2].alive = false;
    s.final = 1;
    s.siegeAt = 1e6;
  });
  await ben.click('#moreBtn');
  await ben.click('#concede');
  await ben.waitForTimeout(300);
  expect.soft(await ana.evaluate(() => __game.s.over), 'one tap changes nothing').toBe(null);
  await ben.click('#concede');
  await expectEverywhere(
    [ana, ben],
    'the war is over for both',
    () => __game.s.over === 0 && !document.querySelector<HTMLElement>('#end')!.hidden,
    undefined,
    9000,
  );
  const toWinner = (await ana.textContent('#endText')) ?? '';
  expect.soft(toWinner, `the other side wins: ${toWinner}`).toMatch(/Ben conceded/);
  const title = (await ben.textContent('#endTitle')) ?? '';
  const toLoser = (await ben.textContent('#endText')) ?? '';
  expect
    .soft(/You conceded/.test(title) && /Ana/.test(toLoser), `and whoever gave up is told: ${toLoser}`)
    .toBeTruthy();
  if (table.rooms) {
    const [{ room }] = table.rooms.rooms.values();
    await expectClockStops(table, everyone, room);
  }
}
