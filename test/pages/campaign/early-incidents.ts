// What is special about each mission of the first half of the story, up to the Duchess showing her colours in `bridge`.
import type { Page } from '@playwright/test';
import { expect } from '../../support/game-page.ts';
import { leaveForMenu } from '../../support/page-play.ts';
import { NEARLY_WON } from './nearly-won.ts';
import {
  isWithinReach,
  setTime,
  soon,
  takeMorningCard,
  tryAgain,
  untilTheEnd,
  type Incidents,
  type Visit,
} from './visit.ts';

async function meetTheFirstCrate({ page }: Visit) {
  expect.soft(await page.evaluate(() => __game.opening), 'the whole map first').toBeTruthy();
  await setTime(page, 6);
  expect.soft(await soon(page, () => __game.s.drops.length > 0), 'a crate falls').toBeTruthy();
  await page.evaluate(() => {
    __game.s.players[1].opened = 1;
  });
  const isSaid = await page.waitForSelector('#news .say .face svg', { timeout: 4000 }).then(
    () => true,
    () => false,
  );
  expect.soft(isSaid, 'they say something, to your face').toBeTruthy();
}

async function loseAndTryAgain({ page }: Visit) {
  await page.evaluate(() => {
    __game.s.structs.find(({ x, y }) => x === 490 && y === 330)!.o = 1;
    self.tools.mission('posts').sack = 1.999;
  });
  await untilTheEnd(page);
  const title = (await page.textContent('#endTitle')) ?? '';
  const text = (await page.textContent('#endText')) ?? '';
  expect.soft(/sack is full/.test(text) && /Not this time/.test(title), 'a full sack loses').toBeTruthy();
  const advice = (await page.textContent('#endPrize')) ?? '';
  expect.soft(advice.length, 'a loss comes with advice').toBeGreaterThan(20);

  const push = () => page.evaluate(() => self.tools.mission('posts').push ?? Number.NaN);
  const before = await push();
  await tryAgain(page);
  const isAnew = await page.evaluate(() => __game.s.t < 2 && self.tools.mission('posts').sack === 0);
  expect.soft(isAnew, 'Try again starts it over').toBeTruthy();
  const after = await push();
  expect.soft(after < before && after > before * 0.8, 'and goes a little easier').toBeTruthy();
}

async function leaveReloadAndCarryOn({ page }: Visit) {
  expect
    .soft(await isWithinReach(page, '#powers button:last-child'), 'nothing covers the troop counts')
    .toBeTruthy();
  await page.evaluate(() => {
    __game.s.t = 30;
    self.tools.mission('hill').held = 1.5;
  });
  await leaveForMenu(page);
  await page.reload();
  await page.waitForTimeout(300);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('skirmish.v1')!)?.keep);
  expect.soft(kept, 'a saved war is untouched').toBe(1);

  const isAsLeft = () => page.evaluate(() => __game.s.t >= 30 && self.tools.mission('hill').held >= 1.5);
  await page.click('#campaignBtn');
  expect.soft(await isAsLeft(), 'the map is as you left it').toBeTruthy();
  const button = (await page.textContent('#cpGo')) ?? '';
  expect
    .soft(/Continue day 1/.test(button) && (await page.isVisible('#cpOver')), 'it offers to continue')
    .toBeTruthy();
  await page.click('#cpGo');
  await page.waitForTimeout(300);
  expect.soft(await isAsLeft(), 'and picks up where it was').toBeTruthy();
}

const isDuchessWithUs = (page: Page, seat: number) =>
  page.evaluate(
    (duchess) => Sim.ally(__game.s, 0, duchess) && __game.s.players[duchess].mind === 'duchess',
    seat,
  );

async function meetADuchessAsAFriend({ page }: Visit) {
  expect.soft(await isDuchessWithUs(page, 2), 'the Duchess is on your side').toBeTruthy();
}

async function overhearATalk({ page }: Visit) {
  await page.evaluate(() => {
    __game.s.t = 45 * 1.56;
    __game.s.day = 1;
  });
  const isTalk = await soon(page, () => document.querySelectorAll('#news .say .face').length > 1);
  expect.soft(isTalk, 'two of them get talking').toBeTruthy();
  const talks = await page.evaluate(() => self.tools.mission('stones').chat);
  expect.soft(talks, 'and only once').toBe(1);
}

async function meetAWagon({ page }: Visit) {
  const falls = await soon(page, () => __game.s.drops.some(({ k }) => k === 'wagon'));
  expect.soft(falls, 'a wagon falls').toBeTruthy();
}

async function winTheCrown({ page }: Visit) {
  const { teams, tempers, areKnown } = await page.evaluate(() => {
    const { players } = __game.s;
    const others = players.slice(1).map(({ temper }) => temper ?? '');
    return {
      teams: new Set(players.map(({ team }) => team)).size,
      tempers: new Set(others).size,
      areKnown: others.every((temper) => temper in AI.TEMPERS),
    };
  });
  expect.soft(teams, 'everyone is out for themselves').toBe(5);
  expect.soft(areKnown && tempers === 4, 'each plays by a temper of their own').toBeTruthy();
  await page.evaluate(() => {
    const { s } = __game;
    s.t = 42;
    for (let i = 0; i < 9; i++) Sim.addStruct(s, 'barracks', 0, 60 + i * 5, 40);
  });
  const isOurs = await soon(page, () => __game.s.crown === 0);
  expect.soft(isOurs, 'the strongest wears the crown').toBeTruthy();
}

async function seeTheDuchessTurn({ page, picture }: Visit) {
  expect.soft(await isDuchessWithUs(page, 3), 'she is on your side').toBeTruthy();
  // Taking both ends of the bridge is not the end of it.
  await NEARLY_WON.bridge(page);
  const hasTurned = await soon(page, () => {
    const { s } = __game;
    const areAgainstUs = !Sim.ally(s, 0, 3) && !Sim.ally(s, 0, 2) && Sim.ally(s, 2, 3);
    return s.mission?.turned && areAgainstUs && Sim.troopCount(s, 3) > 40;
  });
  expect.soft(hasTurned, 'her army comes out of the trees, and is not yours').toBeTruthy();
  await page.waitForTimeout(1500);
  await picture(page, 'bridge-army');
  const guardLeaves = await soon(
    page,
    () => __game.s.mission?.said.includes('back') && Sim.troopCount(__game.s, 0) < 20,
  );
  expect.soft(guardLeaves, 'the twelve she lent you go back to her').toBeTruthy();
  await page.waitForTimeout(500);
  await picture(page, 'bridge-guard');
}

async function bePickedBySomebody({ page, picture }: Visit) {
  const isAlone = await page.evaluate(() => !Sim.ally(__game.s, 0, 2));
  expect.soft(isAlone, 'the Magpie has not picked a side').toBeTruthy();
  await page.evaluate(() => {
    __game.s.day = 0;
    __game.s.t = 38;
    self.tools.mission('siege').sent = 1;
  });
  const isAtTheDoor = await soon(page, () => {
    const band = __game.s.mission?.pals?.[2]?.band ?? [];
    return band.length > 9 && !Sim.ally(__game.s, 0, 2);
  });
  expect.soft(isAtTheDoor, 'and comes to your back door').toBeTruthy();
  await takeMorningCard(page);
  await setTime(page, 63);
  const hasJoined = await soon(page, () => Sim.ally(__game.s, 0, 2) && !Sim.ally(__game.s, 1, 2));
  expect.soft(hasJoined, 'then turns on the Major, beside you').toBeTruthy();
  await page.waitForTimeout(1500);
  await picture(page, 'siege-join');
  expect.soft(await page.locator('#powers .mate').count(), 'and is edged in your colour').toBe(1);
}

export const EARLY_INCIDENTS: Incidents = {
  crates: meetTheFirstCrate,
  posts: loseAndTryAgain,
  tea: meetADuchessAsAFriend,
  hill: leaveReloadAndCarryOn,
  stones: overhearATalk,
  parcels: meetAWagon,
  king: winTheCrown,
  bridge: seeTheDuchessTurn,
  siege: bePickedBySomebody,
};
