// People leave the war, on purpose or because the page was closed, and come back to it.
import { expect } from '../../../support/game-page.ts';
import { expectSoon, leaveForMenu, warTime } from '../../../support/page-play.ts';
import { expectEverywhere } from '../everywhere.ts';
import { comeBack, type Table } from '../table.ts';
import {
  expectBack,
  expectNoStops,
  expectSameWar,
  letThemPlay,
  expectComputerPlays,
  watch,
} from '../watching.ts';

export async function hostLeaves(table: Table) {
  const [ana, ben, cy] = await table.people('Ana', 'Ben', 'Cy');
  await table.beginWar([ana, ben, cy], 1);
  await letThemPlay([ana, ben, cy]);
  await ana.waitForTimeout(4000);
  await watch([ben, cy]);
  await ana.close();
  await expectComputerPlays(ben, 0, 15000);
  await expectNoStops([ben, cy], 'the war goes on without the host');
  const lines = await ben.evaluate(() => self.linesSeen);
  expect.soft(lines?.join('\n'), 'a line says so').toMatch(/computer plays for Ana/);
  await expectSameWar([ben, cy], 8);
  await leaveForMenu(ben);
  await expectSoon(
    cy,
    'whoever leaves on purpose is replaced at once',
    () => __game.s.players[1].ai,
    undefined,
    { timeout: 3000 },
  );
  await expectNoStops([cy], 'and with only one person left it goes on');
}

// The page is closed in the middle of a war, by a guest and then by the host.
export async function reload(table: Table) {
  const [ana, ben, cy] = await table.people('Ana', 'Ben', 'Cy');
  const everyone = [ana, ben, cy];
  await table.beginWar(everyone, 1);
  await letThemPlay(everyone);
  await ana.waitForTimeout(6000);
  await table.leaveAndComeBack(ben);
  await expectBack(everyone, 1);
  await expectSameWar(everyone, 8);
  await table.leaveAndComeBack(ana);
  await expectBack(everyone, 0);
  await expectSameWar(everyone, 8);

  await leaveForMenu(cy);
  expect.soft(await cy.isVisible('#rejoin'), 'the menu offers the way back').toBeTruthy();
  await table.picture(cy, 'rejoin');
  await expectComputerPlays(ana, 2, 9000);
  await comeBack(cy);
  await expectBack(everyone, 2);
  await expectSameWar(everyone, 6);
}

// Everyone closed the page, so nobody can hand the war over: the browser's own copy has to do.
export async function alone(table: Table) {
  const both = await table.people('Ana', 'Ben');
  const [ana] = both;
  await table.beginWar(both, 1);
  await letThemPlay(both);
  await ana.waitForTimeout(6000);
  const before = await warTime(ana);
  for (const page of both) await table.leave(page);
  await ana.waitForTimeout(1000);
  for (const page of both) await comeBack(page);
  await expectEverywhere(
    both,
    'both come back to an empty room',
    () => {
      const { s, me } = __game;
      const war = Net.debug;
      return Net.phase === 'play' && war?.s && !war.back && s === war.s && !s.players[me].ai;
    },
    undefined,
    30000,
  );
  expect.soft(await warTime(ana), 'about where they left').toBeGreaterThan(before - 7);
  await expectSameWar(both, 8);
}
