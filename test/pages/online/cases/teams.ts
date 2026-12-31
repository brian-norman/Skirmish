// Wars in teams: picking sides, falling and winning together, and people against computers.
import type { Page } from '@playwright/test';
import { expect, test } from '../../../support/game-page.ts';
import { expectSoon } from '../../../support/page-play.ts';
import { everywhere } from '../everywhere.ts';
import { enterRoom, expectStarted, openRoom, PHONE_SIZE, untilSeated, type Table } from '../table.ts';
import { expectBack, expectSameWar, letThemPlay, expectComputerPlays } from '../watching.ts';

interface Players {
  ana: Page;
  ben: Page;
  cy: Page;
}

// The team of every player of the war to come, as this page sees it.
const teamsIn = (page: Page) => page.evaluate(() => Net.teams(Net.view!) ?? []);
// As a list in one text, as the pages have it on their screens.
const teamsInWar = (pages: Page[]) =>
  everywhere(pages, () => __game.s.players.map(({ team }) => team).join());

// Ana's team, with Ben on it, against Cy and a computer. Returns which team Ana is on.
async function pickSides(table: Table, { ana, ben, cy }: Players) {
  await ana.check('#frMode-sides');
  await ana.check('#frBot-1');
  await ben.waitForFunction(() => Net.view!.mode === 'sides');
  const sides = await teamsIn(ana);
  expect
    .soft(
      sides.reduce((sum, side) => sum + side, 0),
      `people and computers are spread evenly: ${sides.join()}`,
    )
    .toBe(2);
  const [ours, bens] = sides;
  const theirs = 1 - ours;
  if (bens !== ours) await ben.click(`#frSide${ours} button`);
  // Cy may be there already, and then there is nothing to press.
  await cy.click(`#frSide${theirs} button`, { timeout: 800 }).catch(() => {});
  const picked = [ours, ours, theirs, theirs].join();
  await expectSoon(
    ana,
    'a guest can switch, and the computer fills the smaller team',
    (wanted) => Net.teams(Net.view!)?.join() === wanted,
    picked,
    { timeout: 5000 },
  );
  await ben.waitForFunction((wanted) => Net.teams(Net.view!)?.join() === wanted, picked);
  await ana.waitForTimeout(400);
  await table.picture(ana, 'teams-host');
  await table.picture(ben, 'teams-guest');

  const canStart = (isWanted: boolean) =>
    ana.waitForFunction(
      (wanted) => document.querySelector<HTMLButtonElement>('#frStart')!.disabled !== wanted,
      isWanted,
    );
  await ana.check('#frBot-0');
  await cy.click(`#frSide${ours} button`);
  await canStart(false);
  expect.soft(await ana.textContent('#frSay'), 'no war without somebody to fight').toMatch(/same team/);
  await cy.click(`#frSide${theirs} button`);
  await canStart(true);
  await ana.check('#frBot-1');
  return picked;
}

async function fightInTeams(table: Table, { ana, ben, cy }: Players, picked: string) {
  const everyone = [ana, ben, cy];
  await ana.waitForTimeout(300);
  await ana.click('#frStart');
  await expectStarted(everyone);
  expect.soft(await teamsInWar(everyone), 'everyone has the same teams').toEqual(everyone.map(() => picked));
  await ana.waitForTimeout(300);
  await table.picture(ben, 'teams-play');
  await letThemPlay(everyone);
  await expectSameWar(everyone, 14);
  await table.picture(ana, 'teams-war');
}

const untilTitleSays = (page: Page, words: string) =>
  page.waitForFunction((text) => self.tools.textOf('#endTitle').includes(text), words);

// Ben falls, then his team wins. The same is done to every copy, so this checks the screens and not the network.
async function fallAndWin(table: Table, { ana, ben, cy }: Players) {
  const everyone = [ana, ben, cy];
  await everywhere(everyone, () => {
    const [, fallen] = __game.s.players;
    fallen.alive = false;
    fallen.by = 2;
  });
  await ben.waitForSelector('#end:not([hidden])');
  const toBen = (await ben.textContent('#endText')) ?? '';
  expect.soft(toBen, `and by whom: ${toBen}`).toMatch(/^Cy took your last base\. /);
  expect
    .soft(
      /team fights on/.test(toBen) && (await ben.isVisible('#watch')) && (await ana.isHidden('#end')),
      'someone who falls is told the team fights on',
    )
    .toBeTruthy();
  await everywhere(everyone, () => {
    __game.s.over = 0;
  });
  await untilTitleSays(ben, 'team wins');
  await untilTitleSays(ana, 'team wins');
  await untilTitleSays(cy, 'beaten');
  const toCy = (await cy.textContent('#endText')) ?? '';
  expect.soft(toCy, `and wins or loses with it: ${toCy}`).toMatch(/Ana and Ben/);
  await ben.waitForTimeout(300);
  await table.picture(ben, 'teams-end');
}

// Picking sides, then a war in which two people are on one team.
export async function teams(table: Table) {
  const ana = await table.person('Ana');
  const ben = await table.person('Ben', PHONE_SIZE);
  const cy = await table.person('Cy');
  const players: Players = { ana, ben, cy };
  const code = await openRoom(ana);
  await enterRoom(ben, code);
  await enterRoom(cy, code);
  await untilSeated(ana, 3);
  const picked = await test.step('picking sides', () => pickSides(table, players));
  await test.step('fighting in teams', () => fightInTeams(table, players, picked));
  await test.step('falling, and winning as a team', () => fallAndWin(table, players));
}

const areAllies = (page: Page) => page.evaluate(() => Sim.ally(__game.s, 0, 1));

export async function coop(table: Table) {
  const [ana, ben] = await table.people('Ana', 'Ben');
  const code = await openRoom(ana);
  await enterRoom(ben, code);
  await untilSeated(ana, 2);
  await ana.check('#frBot-0');
  await ana.check('#frMode-coop');
  await ana.waitForFunction(() => Net.view!.bots === 1);
  expect.soft(await ana.isDisabled('#frBot-0'), 'there is always a computer to fight').toBeTruthy();
  await ana.check('#frBot-3');
  await ana.waitForTimeout(300);
  await table.picture(ana, 'coop-host');
  await ana.click('#frStart');
  await expectStarted([ana, ben]);
  expect
    .soft(await teamsInWar([ana, ben]), 'people are one team and computers the other')
    .toEqual(['0,0,1,1,1', '0,0,1,1,1']);

  await letThemPlay([ana, ben]);
  await table.leaveAndComeBack(ben);
  await expectBack([ana, ben], 1);
  expect.soft(await areAllies(ben), 'coming back to a team war').toBeTruthy();
  await expectSameWar([ana, ben], 12);
  await ana.close();
  await expectComputerPlays(ben, 0, 25000);
  expect.soft(await areAllies(ben), 'a computer that takes over stays on the team').toBeTruthy();
}
