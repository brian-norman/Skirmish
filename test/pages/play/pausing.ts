// The war stands still while nobody looks at it, and goes as fast as the player says.
import type { Page } from '@playwright/test';
import { expect } from '../../support/game-page.ts';
import { warTime } from '../../support/page-play.ts';
import { chosenSpeed, type Player } from './player.ts';

// What the page notices of somebody who looks at another one, and comes back.
async function lookAway(page: Page) {
  for (const isHidden of [true, false]) {
    await page.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, isHidden);
  }
}

export async function leaveAndComeBack({ page, picture }: Player) {
  await lookAway(page);
  expect.soft(await page.isVisible('#paused'), 'coming back shows the paused popup').toBeTruthy();
  const left = await warTime(page);
  await page.waitForTimeout(400);
  expect.soft(left, 'time stands still meanwhile').toBe(await warTime(page));
  await picture(page, 'paused');
  await page.click('#unpause');
  await page.waitForTimeout(400);
  expect
    .soft(!(await page.isVisible('#paused')) && (await warTime(page)) > left, 'Resume carries on')
    .toBeTruthy();
}

export async function changeTheSpeed({ page }: Player) {
  expect.soft(await page.isHidden('#speed'), 'the speeds start folded away').toBeTruthy();
  await page.click('#moreBtn');
  await page.click('#speed button >> nth=0');
  expect.soft(await page.isVisible('#pace'), 'the menu button shows the war is paused').toBeTruthy();
  await lookAway(page);
  expect.soft(await page.isVisible('#paused'), 'no popup if you had paused it yourself').toBeFalsy();

  await page.click('#speed [data-v="0.5"]');
  const began = await page.evaluate(() => ({ war: __game.s.t, clock: performance.now() }));
  await page.waitForTimeout(1500);
  const pace = await page.evaluate(
    ({ war, clock }) => ((__game.s.t - war) / (performance.now() - clock)) * 1000,
    began,
  );
  expect.soft(pace > 0.35 && pace < 0.6, `slow runs the war at half speed: ${pace.toFixed(2)}`).toBeTruthy();
  await lookAway(page);
  await page.click('#unpause');
  expect.soft(await chosenSpeed(page), 'slow is kept after a break').toBe('0.5');

  await page.click('#moreBtn');
  await page.click('#speed [data-v="0"]');
  await page.keyboard.press('Escape');
  // On a button that has the focus, the space bar would press it.
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  await page.keyboard.press(' ');
  expect.soft(await chosenSpeed(page), 'space goes back to slow').toBe('0.5');
  await page.click('#speed [data-v="1"]');
  expect.soft(await page.isHidden('#pace'), 'and nothing at the usual speed').toBeTruthy();
  await page.click('#moreBtn');
}
