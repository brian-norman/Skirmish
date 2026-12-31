// From the first screen into a war: the rules, the menu, the opening view, and the rules again while the war waits.
import type { Page } from '@playwright/test';
import { expect, type Picture } from '../../support/game-page.ts';
import { startSingleWar, warTime } from '../../support/page-play.ts';

export async function readTheRules(page: Page, picture: Picture) {
  await page.click('#guideBtn');
  const isWhole = await page.evaluate(() => {
    const sections = document.querySelectorAll('#guide section').length;
    return sections === Guide.PAGES.length && !/undefined|NaN|null/.test(self.tools.textOf('#guide'));
  });
  const [rules, menu] = [await page.isVisible('#rules'), await page.isVisible('#menu')];
  expect.soft(rules && !menu && isWhole, 'the menu opens the rules').toBeTruthy();
  const areShort = await page.evaluate(() => {
    const words = (text: string) => text.split(/\s+/).length;
    const lines = Guide.PAGES.flatMap((part): readonly { 1: string }[] => part.lines ?? []);
    return words(self.tools.textOf('#guide')) <= Guide.WORDS && lines.every((line) => words(line[1]) <= 34);
  });
  expect.soft(areShort, 'and they are short').toBeTruthy();
  await picture(page, '1rules');
  await page.click('#rulesBack');
  const isBack = (await page.isVisible('#menu')) && !(await page.isVisible('#rules'));
  expect.soft(isBack, 'and Back returns to it').toBeTruthy();
}

export async function chooseInTheMenu(page: Page, picture: Picture) {
  const text = (await page.textContent('#menu')) ?? '';
  const leading = await page.locator('#menu .go:visible').count();
  expect
    .soft(
      !/null|undefined/.test(text) && leading === 1 && !(await page.isVisible('#rivals')),
      'one thing leads the menu',
    )
    .toBeTruthy();
  await page.click('#c3');
  expect.soft(await page.textContent('#inkName'), 'the chosen colour is named').toBe('Green');
  await page.click('#c0');

  await page.click('#soloBtn');
  const isAsked = (await page.isVisible('#rivals')) && (await page.isVisible('#levels'));
  expect
    .soft(isAsked && !(await page.isVisible('#choices')), 'a single war asks for its settings')
    .toBeTruthy();
  await picture(page, '1setup');
  await page.click('#setupBack');
  expect.soft(await page.isVisible('#choices'), 'and can be left again').toBeTruthy();
}

// What the camera shows.
const outlook = (page: Page) =>
  page.evaluate(() => {
    const { cam, s } = __game;
    const base = self.tools.baseOf(0);
    return {
      zoom: cam.z,
      isWholeMap: s.w * cam.z <= innerWidth + 1 && s.h * cam.z <= innerHeight + 1,
      isAtHome: Math.hypot(base.x - cam.x, base.y - cam.y) < 1,
    };
  });

// The whole map first, then home.
export async function beginTheWar(page: Page, picture: Picture) {
  await startSingleWar(page);
  await page.waitForTimeout(500);
  const wide = await outlook(page);
  expect.soft(wide.isWholeMap && !wide.isAtHome, 'it opens on the whole map').toBeTruthy();
  await picture(page, '1open');
  await page.waitForFunction(() => !__game.opening, null, { timeout: 9000 });
  const near = await outlook(page);
  expect.soft(near.isAtHome && near.zoom > wide.zoom, 'then zooms in on your base').toBeTruthy();
}

export async function readTheRulesDuringTheWar(page: Page) {
  await page.click('#moreBtn');
  await page.click('#rulesBtn');
  const began = await warTime(page);
  await page.waitForTimeout(400);
  expect
    .soft(
      (await page.isVisible('#rules')) && (await warTime(page)) === began,
      'the war waits while you read the rules',
    )
    .toBeTruthy();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  expect
    .soft(!(await page.isVisible('#rules')) && (await warTime(page)) > began, 'and goes on after')
    .toBeTruthy();
}
