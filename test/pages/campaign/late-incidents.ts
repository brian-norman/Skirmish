// What is special about each mission of the second half of the story, after the siege.
import { expect } from '../../support/game-page.ts';
import {
  setTime,
  soon,
  takeMorningCard,
  tryAgain,
  untilTheEnd,
  type Incidents,
  type Visit,
} from './visit.ts';

async function raidThePantry({ page }: Visit) {
  const { isQuick, stashes } = await page.evaluate(() => ({
    isQuick: __game.s.players[0].quick,
    stashes: __game.s.drops.filter(({ own }) => own === 1).length,
  }));
  expect.soft(isQuick, 'crates open faster now').toBe(true);
  expect.soft(stashes, 'six stashes').toBe(6);
  await page.evaluate(() => {
    __game.s.drops = __game.s.drops.slice(0, 3);
  });
  const isMoved = await soon(page, () => {
    const { s } = __game;
    const { run } = self.tools.mission('pantry');
    const stash = s.drops.find(({ id }) => id === run);
    if (!stash || !Campaign.isMissionWar(s)) return false;
    return (stash.band ?? []).length > 3 && stash.set && Campaign.look(s, stash) === 'cart';
  });
  expect.soft(isMoved, 'one leaves on a cart').toBeTruthy();
}

async function loseATwin({ page }: Visit) {
  await page.evaluate(() => {
    __game.s.players[2].alive = false;
  });
  await untilTheEnd(page);
  expect.soft(await page.textContent('#endText'), 'losing a twin loses').toMatch(/Mason has lost/);
  await tryAgain(page);
}

async function stopTheCoach({ page }: Visit) {
  await setTime(page, (12 / 24) * 45 - 0.1);
  const setsOut = await soon(page, () => {
    const { s } = __game;
    const coach = s.drops.at(0);
    if (!coach || !Campaign.isMissionWar(s)) return false;
    return coach.capBy === 1 && coach.to && Campaign.look(s, coach) === 'coach';
  });
  expect.soft(setsOut, 'a coach sets out, under guard').toBeTruthy();
}

async function haveTheGiftsOfTheTwins({ page }: Visit) {
  const isGiven = await page.evaluate(() => {
    const { mends, pace = 1 } = __game.s.players[0];
    return mends && pace > 1;
  });
  expect.soft(isGiven, "the twins' gifts are yours").toBeTruthy();
}

async function seeWhoWearsTheCrown({ page }: Visit) {
  expect.soft(await page.evaluate(() => __game.s.crown), 'she already wears the crown').toBe(1);
}

async function waitForTheHammer({ page }: Visit) {
  await setTime(page, 45 - 7);
  const isComing = await soon(page, () => __game.s.drops.some(({ k }) => k === 'siege'));
  expect.soft(isComing, 'the hammer is on its way').toBeTruthy();
}

// Is a piece missing where the ring round the palace has its weak joint? Only in the ring itself: she may have built a wall of her own
// outside it.
function hasTheJointGivenWay() {
  return !__game.s.walls.some(({ x1, y1, x2, y2, o }) => {
    const [x, y] = [(x1 + x2) / 2, (y1 + y2) / 2];
    return o === 1 && Math.hypot(x - 1261, y - 628) < 30 && Math.hypot(x - 1480, y - 540) < 245;
  });
}

async function waitForTheWeakJoint({ page }: Visit) {
  expect.soft(await page.evaluate(hasTheJointGivenWay), 'the ring is whole').toBeFalsy();
  await page.evaluate(() => {
    __game.s.day = 3;
    __game.s.t = 4 * 45 - 0.2;
  });
  expect.soft(await soon(page, hasTheJointGivenWay), 'until the weak joint gives way').toBeTruthy();
  await takeMorningCard(page);
}

async function meetEveryoneAtOnce({ page }: Visit) {
  const isRealWar = await page.evaluate(() => {
    const { s } = __game;
    return s.players.length === 7 && !Sim.tale(s) && !s.scripted;
  });
  expect.soft(isRealWar, 'all seven are here, with every rule').toBeTruthy();
}

export const LATE_INCIDENTS: Incidents = {
  pantry: raidThePantry,
  orchard: loseATwin,
  mail: stopTheCoach,
  parade: haveTheGiftsOfTheTwins,
  crowning: seeWhoWearsTheCrown,
  hammer: waitForTheHammer,
  masterpiece: waitForTheWeakJoint,
  friday: meetEveryoneAtOnce,
};
