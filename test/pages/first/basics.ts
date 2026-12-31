// The five basics of the first war, which come one after the other while the rival sleeps, up to the first morning.
import type { Page } from '@playwright/test';
import type { BasicId } from '../../../src/coach/types.ts';
import type { Point } from '../../../src/sim/types.ts';
import { expect } from '../../support/game-page.ts';
import {
  comesTrue,
  dragFromTray,
  expectNotCovered,
  leaveForMenu,
  pointedAt,
  tap,
  warTime,
} from '../../support/page-play.ts';
import { cardBegins, cardUp, expectCard, type Learner } from './learner.ts';

const isSeen = (page: Page, selector: string) =>
  page.evaluate((sought) => {
    const element = document.querySelector(sought)!;
    const { width } = element.getBoundingClientRect();
    return !!width && getComputedStyle(element).visibility === 'visible';
  }, selector);

async function areAllGone(page: Page, ...selectors: string[]) {
  const seen = await Promise.all(selectors.map((selector) => isSeen(page, selector)));
  return !seen.some(Boolean);
}

// The card that says that a basic is done stays until its button is pressed, so that everybody reads at their own pace.
async function readAndGoOn(learner: Learner, id: BasicId, within?: number) {
  const { page } = learner;
  await expectCard(learner, `${id}Well`, within);
  expect.soft(await page.textContent('#lessonSkip'), 'and waits to be read').toBe('Next');
  await page.waitForTimeout(12000);
  expect.soft(await cardUp(page), 'however long that takes').toBe(`${id}Well`);
  await page.click('#lessonSkip');
}

async function expectFingerAt(page: Page, [x, y]: Point) {
  await comesTrue(page, () => !document.querySelector<HTMLElement>('#finger')!.hidden, undefined, {
    timeout: 8000,
    polling: 50,
  });
  const tip = await page.evaluate(() => {
    const finger = document.querySelector('#finger')!.getBoundingClientRect();
    return { x: finger.x + 18, y: finger.y + 8 };
  });
  expect
    .soft(Math.abs(tip.x - x) < 3 && Math.abs(tip.y - y) < 14, 'a finger shows where to hold')
    .toBeTruthy();
}

// With a slip on the way.
export async function gatherAndSend(learner: Learner) {
  const { page, hand, picture } = learner;
  await expectCard(learner, 'gather');
  const base = await pointedAt(page);
  const later = ['#t-barracks', '#t-castle', '#t-wall', '#allBtn', '.date', '#powers'];
  expect
    .soft(
      (await areAllGone(page, ...later)) && (await isSeen(page, '#moreBtn')),
      'the screen begins almost empty',
    )
    .toBeTruthy();
  await expectFingerAt(page, base);
  await picture(page, 'finger');
  await expectNotCovered(page, 'the base', base);
  await tap(hand, [base[0], base[1] - 105]);
  expect.soft(await cardBegins(page, 'Nearly'), 'a tap is answered').toBeTruthy();
  await hand.down(base);
  await page.waitForTimeout(900);
  await hand.up();

  await expectCard(learner, 'send');
  const barracks = await pointedAt(page);
  await expectNotCovered(page, 'the barracks', barracks);
  await tap(hand, barracks);
  await expectCard(learner, 'hold');
  const isRivalAwake = await page.evaluate(() => __game.s.players[1].ai);
  expect.soft(isRivalAwake, 'the rival sleeps meanwhile').toBeFalsy();
}

export async function leaveHalfwayAndReturn({ page }: Learner) {
  await leaveForMenu(page);
  await page.waitForTimeout(300);
  const label = await page.textContent('#firstBtn b');
  const look = await page.getAttribute('#firstBtn', 'class');
  expect
    .soft(label === 'Resume first war' && look === 'go', 'left halfway, the menu leads back')
    .toBeTruthy();
  await page.reload();
  await page.waitForTimeout(400);
  await page.click('#firstBtn');
  await page.waitForTimeout(300);
  expect.soft(await cardUp(page), 'and goes on where it was').toBe('hold');
}

export async function takeAndBuild(learner: Learner) {
  const { page, hand } = learner;
  await readAndGoOn(learner, 'hold', 30000);
  await expectCard(learner, 'build');
  expect
    .soft(
      (await isSeen(page, '#t-barracks')) && (await areAllGone(page, '#t-castle', '#t-wall', '.date')),
      'now there is a barracks to build, and nothing else',
    )
    .toBeTruthy();
  const spot = await pointedAt(page);
  await expectNotCovered(page, 'the building spot', spot);
  await dragFromTray(page, hand, 'barracks', spot, 80);
  await readAndGoOn(learner, 'build');
}

export async function lookAround(learner: Learner) {
  const { page, hand } = learner;
  await expectCard(learner, 'look');
  await page.evaluate(() => {
    __game.s.t = 44;
  });
  await page.waitForTimeout(500);
  const isWaiting = await page.evaluate(
    () => __game.s.day === 0 && document.querySelector<HTMLElement>('#dawn')!.hidden,
  );
  expect.soft(isWaiting, 'the first morning waits').toBeTruthy();
  const { width, height } = page.viewportSize()!;
  const [x, y] = [width / 2, height * 0.4];
  await hand.down([x, y]);
  for (let i = 1; i < 14; i++) await hand.move([x - i * 8, y + i * 3]);
  await hand.up();
  await readAndGoOn(learner, 'look', 30000);
}

export async function expectRealWar({ page, picture }: Learner) {
  const wakes = await comesTrue(page, () => __game.s.players[1].ai, undefined, {
    timeout: 15000,
    polling: 50,
  });
  expect.soft(wakes, 'then it is a real war').toBeTruthy();
  await page.waitForTimeout(300);
  await picture(page, 'go');
  const news = await page.textContent('#news');
  expect.soft(news, `without a banner on top of it ${news}`).toBeFalsy();
  const isAtHome = await page.evaluate(() => {
    const { cam } = __game;
    return Math.abs(self.tools.baseOf(0).x - cam.x) * cam.z < innerWidth / 2;
  });
  expect.soft(isAtHome, 'back at your own base').toBeTruthy();
  const learnt = await page.evaluate(() => JSON.parse(localStorage.getItem('skirmish.prefs')!).learnt);
  expect.soft(learnt, 'and the basics are remembered').toBe(1);

  // Only when there is a reason for one by now.
  if (await page.isVisible('#lesson')) {
    const before = await warTime(page);
    await page.waitForTimeout(2000);
    expect
      .soft((await warTime(page)) - before, 'the war stands still while a prompt asks for something')
      .toBeLessThan(0.1);
  }
}

export async function reachTheFirstMorning({ page, picture }: Learner) {
  await page.evaluate(() => {
    const coach = __game.s.coach!;
    coach.now = null;
    for (const { id } of Coach.CUES) coach.told[id] = 1e6;
  });
  const comes = await comesTrue(
    page,
    () => !document.querySelector<HTMLElement>('#dawn')!.hidden,
    undefined,
    { timeout: 40000, polling: 50 },
  );
  expect.soft(comes, 'the first morning comes').toBeTruthy();
  await picture(page, 'dawn');
  await page.click('#cards button >> nth=1');
}
