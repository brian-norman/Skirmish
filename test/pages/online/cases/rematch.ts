// After a war, the same again: who asks first opens the room, the others follow or stay out, and two may ask at once.
import type { Page } from '@playwright/test';
import { expect, test } from '../../../support/game-page.ts';
import { expectSoon } from '../../../support/page-play.ts';
import { everywhere, expectEverywhere, isSameForAll } from '../everywhere.ts';
import { enterRoom, expectStarted, latestTurn, PHONE_SIZE, type Table } from '../table.ts';
import { expectSameWar, letThemPlay, stopPlaying } from '../watching.ts';

interface Players {
  ana: Page;
  ben: Page;
  cy: Page;
}

const A_SOLO_WAR = '{"s":{"day":1}}';

const untilInLobby = (page: Page, people: number) =>
  page.waitForFunction((n) => Net.phase === 'lobby' && Net.view?.seats.length === n, people, {
    timeout: 9000,
  });

// In the page. Leaves the first two players in the endgame at this turn, so that one of them can concede.
function beginEndgameAt(turn: number) {
  const { step } = Net.parts.Sim;
  const stepOrEnd: typeof step = (s, dt) => {
    if (Net.debug?.at === turn) {
      s.players[2].alive = false;
      s.final = 1;
      s.siegeAt = 1e6;
      Net.parts.Sim = { ...Net.parts.Sim, step };
    }
    return step(s, dt);
  };
  Net.parts.Sim = { ...Net.parts.Sim, step: stepOrEnd };
}

// The end is brought about by hand, at the same turn in every copy so that they stay alike.
async function endTheWar({ ana, ben, cy }: Players) {
  const everyone = [ana, ben, cy];
  await everywhere(everyone, beginEndgameAt, (await latestTurn(everyone)) + 20);
  await Promise.all(everyone.map((page) => page.waitForFunction(() => __game.s.final === 1)));
  const loser = (await ana.evaluate(() => __game.me)) === 0 ? ben : ana;
  await loser.click('#moreBtn');
  await loser.click('#concede');
  await loser.click('#concede');
  await expectEverywhere(
    everyone,
    'the war is over, and everyone is offered a rematch',
    () => __game.s.over !== null && self.tools.textOf('#again') === 'Rematch',
    undefined,
    9000,
  );
}

async function gatherForARematch(table: Table, { ana, ben, cy }: Players, code: string) {
  await ana.evaluate((war) => localStorage.setItem('skirmish.v1', war), A_SOLO_WAR);
  await ben.click('#again');
  await untilInLobby(ben, 1);
  const room = await ben.evaluate(() => Net.host && Net.code);
  expect.soft(room, 'whoever asks first is the host, in the same room').toBe(code);
  await ben.waitForTimeout(400);
  await table.picture(ben, 'rematch-room');
  await expectSoon(ana, 'the others are told', () => self.tools.textOf('#endNote') === 'Ben wants a rematch');
  await table.picture(ana, 'rematch-end');
  const seated = await ben.evaluate(() => Net.view!.seats.length);
  expect.soft(seated, 'and have no seat until they ask too').toBe(1);

  await ana.click('#again');
  await untilInLobby(ben, 2);
  await untilInLobby(ana, 2);
  await cy.waitForFunction(() => /^Ana and Ben want|^Ben and Ana want/.test(self.tools.textOf('#endNote')));
  await cy.click('#toMenu');
  await enterRoom(cy, code);
  await expectSoon(
    ben,
    'someone who had left comes in with the code',
    () => Net.phase === 'lobby' && Net.view?.seats.length === 3,
    undefined,
    { timeout: 9000 },
  );
  const { bots, mode } = await ben.evaluate(() => Net.view!);
  expect.soft(bots === 0 && mode === 'free', 'the settings are as they were').toBeTruthy();
}

async function playAgain({ ana, ben, cy }: Players, firstWar: string | null) {
  const everyone = [ana, ben, cy];
  await ben.click('#frStart');
  await expectStarted(everyone);
  const wars = await everywhere(everyone, () => Net.warId);
  expect
    .soft(
      isSameForAll(wars) && wars[0] !== firstWar && (await ana.isHidden('#end')),
      'another war begins for all',
    )
    .toBeTruthy();
  const solo = await ana.evaluate(() => localStorage.getItem('skirmish.v1'));
  expect.soft(solo, 'a solo war that was left is still there').toBe(A_SOLO_WAR);
  await letThemPlay(everyone);
  await expectSameWar(everyone, 6);
  await stopPlaying(everyone);
}

async function askAtOnce(table: Table, { ana, ben, cy }: Players) {
  await Promise.all([ana.click('#again'), ben.click('#again')]);
  await untilInLobby(ana, 2);
  await untilInLobby(ben, 2);
  const [isAnaHost, isBenHost] = await everywhere([ana, ben], () => Net.host);
  expect.soft(isAnaHost !== isBenHost, 'two who ask at once end up in one room').toBeTruthy();

  const host = isAnaHost ? ana : ben;
  await table.leaveAndComeBack(host);
  await untilInLobby(host, 2);
  const isHostStill = await host.evaluate(() => Net.host && Net.view!.bots === 0);
  expect.soft(isHostStill, 'its host can reload the page').toBeTruthy();
  await host.click('#frStart');
  await expectStarted([ana, ben]);
  await cy.waitForTimeout(6000);
  const button = (await cy.textContent('#again')) ?? '';
  const players = await ana.evaluate(() => __game.s.players.length);
  expect
    .soft(
      /Rematch/.test(button) && (await cy.isHidden('#away')) && players === 2,
      'who stays out is left in peace',
    )
    .toBeTruthy();
}

export async function rematch(table: Table) {
  const [ana, ben, cy] = await Promise.all([
    table.person('Ana'),
    table.person('Ben', PHONE_SIZE),
    table.person('Cy'),
  ]);
  const players: Players = { ana, ben, cy };
  await table.beginWar([ana, ben, cy], 0);
  const { code, warId } = await ana.evaluate(() => ({ code: Net.code, warId: Net.warId }));
  await test.step('the first war ends', () => endTheWar(players));
  await test.step('one after the other asks', () => gatherForARematch(table, players, code));
  await test.step('another war', () => playAgain(players, warId));
  await test.step('it ends too', () => endTheWar(players));
  await test.step('two ask at once, and one stays out', () => askAtOnce(table, players));
}
