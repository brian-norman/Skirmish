// Phones lose their connection all the time, and a server is replaced now and then. Only the phone it happens to may notice.
import type { Page } from '@playwright/test';
import { expect } from '../../../support/game-page.ts';
import { expectSoon } from '../../../support/page-play.ts';
import { everywhere } from '../everywhere.ts';
import type { PhoneNetwork } from '../room.ts';
import { cutOff, enterRoom, expectStarted, openRoom, reconnect, untilSeated, type Table } from '../table.ts';
import {
  expectBack,
  expectNoStops,
  expectSameWar,
  letThemPlay,
  longestStops,
  expectComputerPlays,
  watch,
} from '../watching.ts';

const inSeconds = (ms: number) => (ms / 1000).toFixed(1);

// ---- a bad moment ------------------------------------------------------------------------

interface Fault {
  seat: number;
  what: string;
  happens: (network: PhoneNetwork) => void;
}
const FAULTS: Fault[] = [
  { seat: 1, what: 'a guest whose network hangs for six seconds', happens: (network) => network.freeze(6) },
  { seat: 1, what: 'a guest whose connection dies unnoticed', happens: (network) => network.die() },
  { seat: 0, what: 'the host whose connection dies unnoticed', happens: (network) => network.die() },
];

// One phone after another has a bad moment, the host's too. Nobody else may notice.
export async function faults(table: Table) {
  const everyone = await table.people('Ana', 'Ben', 'Cy');
  await table.beginWar(everyone, 1);
  await letThemPlay(everyone);
  await watch(everyone);
  for (const { seat, what, happens } of FAULTS) {
    const unlucky = everyone[seat];
    await watch(everyone);
    happens(table.networkOf(unlucky));
    await unlucky.waitForFunction(() => Net.away > 0, null, { timeout: 9000 });
    await unlucky.waitForFunction(() => !Net.away, null, { timeout: 12000 });
    await unlucky.waitForTimeout(500);
    await expectNoStops(
      everyone.filter((page) => page !== unlucky),
      `${what} stops nobody else`,
    );
    const isReplaced = await everywhere(everyone, (i) => __game.s.players[i].ai, seat);
    const [stop] = await longestStops([unlucky]);
    expect.soft(isReplaced, `and is back within ${inSeconds(stop)} s, still in command`).not.toContain(true);
  }
  await expectSameWar(everyone, 8);
}

export async function blip(table: Table) {
  const [ana, ben] = await table.people('Ana', 'Ben');
  await table.beginWar([ana, ben], 1);
  await letThemPlay([ana, ben]);
  await ben.waitForTimeout(3000);
  await watch([ana, ben]);
  await cutOff(ben);
  await ben.waitForTimeout(4500);
  await reconnect(ben);
  await ben.waitForTimeout(3000);
  const isReplaced = await ana.evaluate(() => __game.s.players[1].ai);
  expect.soft((await ben.isHidden('#end')) && !isReplaced, 'a five-second dropout is survived').toBeTruthy();
  await expectNoStops([ana], 'and the other player never waits');
  await expectSameWar([ana, ben], 12);
}

// ---- out of touch for long -----------------------------------------------------------------

// Out of touch for so long that the computer steps in.
export async function dropout(table: Table) {
  const [ana, ben] = await table.people('Ana', 'Ben');
  await table.beginWar([ana, ben], 1);
  await letThemPlay([ana, ben]);
  await cutOff(ben);
  await expectSoon(
    ben,
    'a long dropout says so',
    () => !document.querySelector<HTMLElement>('#away')!.hidden,
    undefined,
    { timeout: 20000 },
  );
  await table.picture(ben, 'away');
  await expectSoon(ana, 'and the computer steps in', () => __game.s.players[1].ai, undefined, {
    timeout: 25000,
  });
  await ana.waitForTimeout(2500);
  await reconnect(ben);
  await expectBack([ana, ben], 1);
  await expectSameWar([ana, ben], 8);

  await cutOff(ana);
  await expectSoon(ben, 'the host may drop out too', () => __game.s.players[0].ai, undefined, {
    timeout: 25000,
  });
  await ben.waitForTimeout(3000);
  await reconnect(ana);
  await expectBack([ana, ben], 0);
  await expectSameWar([ana, ben], 8);
}

// A locked phone runs nothing at all, then goes on as if no time had passed.
const lockPhone = (page: Page) =>
  page.evaluate(() => {
    setTimeout(() => {
      const until = performance.now() + 17000;
      while (performance.now() < until);
    }, 0);
  });

export async function asleep(table: Table) {
  const [ana, ben, cy] = await table.people('Ana', 'Ben', 'Cy');
  const everyone = [ana, ben, cy];
  const code = await openRoom(ana);
  await enterRoom(ben, code);
  await enterRoom(cy, code);
  await untilSeated(ana, 3);
  await ana.check('#frBot-1');
  await lockPhone(cy);
  await ana.click('#frStart');
  await expectStarted([ana, ben]);
  await letThemPlay([ana, ben]);
  await expectSoon(
    ana,
    'the computer plays for somebody who sleeps through the start',
    () => __game.s.players[2].ai,
    undefined,
    { timeout: 25000 },
  );
  // Sleeping through the start is no harm.
  await expectBack(everyone, 2);
  await expectSameWar(everyone, 6);

  await lockPhone(ana);
  await expectComputerPlays(ben, 0, 25000);
  // A host who dozes off comes back.
  await expectBack(everyone, 0);
  await expectSameWar(everyone, 6);
}

// Looking at a message, first for a moment and then for long.
export async function glance(table: Table) {
  const [ana, ben, cy] = await table.people('Ana', 'Ben', 'Cy');
  const everyone = [ana, ben, cy];
  const lookAway = (isAway: boolean) =>
    ben.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', { get: () => hidden, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, isAway);
  await table.beginWar(everyone, 1);
  await watch(everyone);
  await lookAway(true);
  await ana.waitForTimeout(5000);
  await lookAway(false);
  await ana.waitForTimeout(1000);
  const isReplaced = await ana.evaluate(() => __game.s.players[1].ai);
  expect.soft(isReplaced, 'a look at a message costs nothing').toBeFalsy();

  await lookAway(true);
  await expectComputerPlays(ana, 1, 14000);
  await expectNoStops([ana, cy], 'a long one gives the seat to the computer, and nobody waits');
  await lookAway(false);
  await expectBack(everyone, 1);
  await expectSameWar(everyone, 6);
}

// ---- the server and the copies ---------------------------------------------------------------

// The server forgets the war, as when a new version of the game goes live.
export async function restart(table: Table) {
  const everyone = await table.people('Ana', 'Ben', 'Cy');
  await table.beginWar(everyone, 1);
  await letThemPlay(everyone);
  await everyone[0].waitForTimeout(3000);
  const times = () => everywhere(everyone, () => __game.s.t);
  const before = Math.max(...(await times()));
  await watch(everyone);
  table.rooms!.restart();
  await everyone[0].waitForTimeout(5000);
  const stop = Math.max(...(await longestStops(everyone)));
  const hasGoneOn = (await times()).every((time) => time > before);
  const areReplaced = await everywhere(everyone, () => __game.s.players.slice(0, 3).some(({ ai }) => ai));
  expect
    .soft(
      stop < 4000 && hasGoneOn && !areReplaced.includes(true),
      `a new server goes on with the war after ${inSeconds(stop)} s`,
    )
    .toBeTruthy();
  await expectSameWar(everyone, 8);
}

// Checks that the war on this page is replaced by a copy that fits, and goes on.
const expectNewCopy = (page: Page, message: string) =>
  expectSoon(page, message, () => __game.s !== self.copyBefore && Net.debug!.live, undefined, {
    timeout: 25000,
  });

// One copy goes wrong, and later one is too old to go on from: each gets another player's.
export async function drift(table: Table) {
  const [ana, ben, cy] = await table.people('Ana', 'Ben', 'Cy');
  const everyone = [ana, ben, cy];
  await table.beginWar(everyone, 1);
  await watch(everyone);
  table.mayDrift = true;
  await cy.evaluate(() => {
    __game.s.troops[0].x += 9;
    self.copyBefore = __game.s;
  });
  await expectNewCopy(cy, 'a copy that is out of step is replaced');
  await expectSameWar(everyone, 6);
  await ana.evaluate(() => {
    self.copyBefore = __game.s;
    Net.debug!.eras = [['another', 0]];
    Net.debug!.live = false;
  });
  await expectNewCopy(ana, 'and one from another course of the war');
  await expectNoStops([ben], 'without stopping the others');
  await expectSameWar(everyone, 6);
}
