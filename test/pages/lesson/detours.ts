// What learners do on the practice map instead of what they are told, one of them at a time.
import type { Page } from '@playwright/test';
import type { Point } from '../../../src/sim/types.ts';
import { expect, type Picture } from '../../support/game-page.ts';
import { comesTrue, leaveForMenu, pointedAt, stepOf, warTime } from '../../support/page-play.ts';

export interface Detour {
  page: Page;
  picture: Picture;
}

// Checks that the card says so, now or in a moment.
async function expectTold(page: Page, words: RegExp) {
  let card = '';
  for (let looks = 0; looks <= 30; looks++) {
    card = (await page.textContent('#lessonText')) ?? '';
    if (words.test(card)) break;
    await page.waitForTimeout(50);
  }
  expect.soft(card, `is told: ${card}`).toMatch(words);
}

const skipStep = (page: Page) => page.click('#lessonSkip');

async function openPractice(page: Page) {
  await page.click('#learn');
  await page.waitForTimeout(900);
}

// Unfolds the menu, chooses a speed there, and folds it away again.
async function setSpeed(page: Page, speed: number) {
  await page.click('#moreBtn');
  await page.click(`#speed [data-v="${speed}"]`);
  await page.click('#moreBtn');
}

async function sendEveryoneWhereTold(page: Page) {
  await page.click('#allBtn');
  await page.waitForTimeout(200);
  await page.mouse.click(...(await pointedAt(page)));
}

// ---- mistakes, and being slow or quick ---------------------------------------------

export async function slip({ page }: Detour) {
  await openPractice(page);
  const nowhere: Point = [640, 330];
  await page.mouse.click(...nowhere);
  await expectTold(page, /^Nearly/);
  await page.click('#allBtn');
  await page.waitForTimeout(300);
  await page.mouse.click(...nowhere, { button: 'right' });
  await expectTold(page, /^You let your troops go/);
  await setSpeed(page, 0);
  await expectTold(page, /^Paused/);
}

// Everybody else's troops are gone, but for those at the rival base, so the charge is won.
const winTheCharge = (page: Page) =>
  page.evaluate(() => {
    const { s } = __game;
    const base = self.tools.baseOf(1);
    s.troops = s.troops.filter(({ o, x, y }) => o === 0 || Math.hypot(x - base.x, y - base.y) < 150);
  });

async function charge(page: Page) {
  await sendEveryoneWhereTold(page);
  await expectTold(page, /^See the tails/);
  await winTheCharge(page);
}

export async function readSlowly({ page, picture }: Detour) {
  await openPractice(page);
  await charge(page);
  await page.waitForTimeout(4000);
  const card = (await page.textContent('#lessonText')) ?? '';
  const isThereStill = (await stepOf(page)) === 'charge' && /^See the tails/.test(card);
  expect
    .soft(
      isThereStill && (await page.textContent('#lessonSkip')) === 'Next',
      'an explanation outlasts the fight it is about',
    )
    .toBeTruthy();
  await picture(page, 'reader');
  await page.waitForTimeout(5500);
  expect
    .soft(
      (await stepOf(page)) === 'crown' && (await page.textContent('#lessonSkip')) === 'Skip step',
      'and then makes way for the next step',
    )
    .toBeTruthy();

  await leaveForMenu(page);
  await page.click('#relearn');
  await page.waitForTimeout(900);
  await charge(page);
  await page.waitForTimeout(500);
  await skipStep(page);
  expect.soft(await stepOf(page), 'or sooner, for a fast reader').toBe('crown');
}

export async function rush({ page }: Detour) {
  await openPractice(page);
  const start = await warTime(page);
  await page.waitForTimeout(3000);
  expect.soft((await warTime(page)) - start, 'the war stands still until the learner acts').toBeLessThan(0.1);
  await sendEveryoneWhereTold(page);
  await page.waitForTimeout(500);
  expect.soft((await warTime(page)) - start, 'and goes on once they do').toBeGreaterThan(0.2);
  await page.evaluate(() => {
    const { x, y } = self.tools.baseOf(1);
    Sim.apply(__game.s, 0, ['go', x, y, '*']);
  });
  await setSpeed(page, 2.5);
  await page.waitForTimeout(32000);
  const isOn = await page.evaluate(
    () => document.querySelector<HTMLElement>('#end')!.hidden && __game.s.over === null,
  );
  expect.soft(isOn, 'storming the rival base does not end the lesson').toBeTruthy();
}

export async function skipEveryStep({ page }: Detour) {
  await openPractice(page);
  for (let i = 0; i < 11; i++) {
    await page.waitForTimeout(120);
    await skipStep(page);
  }
  await page.waitForTimeout(400);
  const card = (await page.textContent('#lessonText')) ?? '';
  expect
    .soft(
      /Now win/.test(card) && (await page.isHidden('#lessonSkip')),
      'skipping it all reaches the last step',
    )
    .toBeTruthy();
  await leaveForMenu(page);
}

// ---- leaving and coming back ---------------------------------------------------------

async function leaveAndReload(page: Page) {
  await leaveForMenu(page);
  await page.reload();
  await page.waitForTimeout(400);
}

async function foldTheMenu(page: Page) {
  expect.soft(await page.isHidden('#menuBtn'), 'the menu and sound start folded away').toBeTruthy();
  await page.click('#moreBtn');
  expect.soft(await page.isVisible('#menuBtn'), 'and unfold').toBeTruthy();
  await page.mouse.click(300, 700);
  expect.soft(await page.isHidden('#menuBtn'), 'and a touch elsewhere folds them').toBeTruthy();
}

// Leaves in the middle of a step whose war stands still, and checks that nothing is different on coming back.
async function leaveDuring(id: string, { page, picture }: Detour) {
  const howMany = () =>
    page.evaluate(() => {
      const { troops, structs, walls } = __game.s;
      return [troops.length, structs.length, walls.length].join();
    });
  const before = await howMany();
  await leaveAndReload(page);
  if (id === 'crown') await picture(page, 'return-menu');
  await page.evaluate(() => {
    self.tools.press('#learn');
    self.tools.press('[data-v="0"]');
  });
  await page.waitForTimeout(100);
  expect
    .soft((await stepOf(page)) === id && (await howMany()) === before, `comes back to ${id} as it was`)
    .toBeTruthy();
}

async function leaveDuringTheDice({ page }: Detour) {
  await page.waitForTimeout(2000);
  await leaveAndReload(page);
  await page.click('#learn');
  await page.waitForTimeout(400);
  const time = await page.evaluate(() => __game.s.duel?.t ?? -1);
  expect.soft(time >= 0 && time < 2, 'the round starts over').toBeTruthy();
  await page.waitForTimeout(9300);
  await expectTold(page, /^Your best die/);
}

export async function leaveAndReturn(detour: Detour) {
  const { page } = detour;
  await page.click('#learn');
  await foldTheMenu(page);
  await leaveForMenu(page);
  expect
    .soft(await page.isHidden('#relearn'), 'nothing to resume before the first step is done')
    .toBeTruthy();
  await page.click('#learn');
  await page.waitForTimeout(300);
  for (const id of await page.evaluate(() => Lesson.STEPS.map((step) => step.id))) {
    await setSpeed(page, 0);
    await page.waitForTimeout(100);
    if (id !== 'charge') await leaveDuring(id, detour);
    await setSpeed(page, 1);
    if (id === 'slope') await leaveDuringTheDice(detour);
    if (id === 'take') continue;
    await page.waitForTimeout(100);
    await skipStep(page);
    await page.waitForTimeout(150);
  }
  await leaveForMenu(page);
  await page.click('#relearn');
  await page.waitForTimeout(300);
  expect.soft(await stepOf(page), 'or starts over from the first step').toBe('charge');
}

// ---- after the lessons -----------------------------------------------------------------

// Puts one of our troops in a forest, one on a hill and one on a bridge, and keeps crates away.
function standOnEverything() {
  const { s } = __game;
  const [first, second, third] = s.troops.filter(({ o }) => o === 0);
  s.nextDrop = 1e9;
  self.tools.put(first, s.woods[0][0], s.woods[0][1]);
  self.tools.put(second, s.hills[0][0], s.hills[0][1]);
  self.tools.put(third, s.bridges[0][0], s.bridges[0][1]);
}

export async function meetNewThings({ page, picture }: Detour) {
  await page.evaluate(() => {
    const war = Sim.create({ players: 2, seed: 42, shape: 'plains', climate: 'meadow' });
    __game.begin(war, 'easy');
  });
  await page.evaluate(standOnEverything);
  const explained: string[] = [];
  for (let i = 0; i < 3; i++) {
    await page.waitForFunction(
      (known) => {
        const hint = self.tools.textOf('#hintText');
        return /^(Forest|Hill|River)/.test(hint) && !known.includes(hint);
      },
      explained,
      { timeout: 16000 },
    );
    explained.push((await page.textContent('#hintText')) ?? '');
    if (i === 0) await picture(page, 'note');
  }
  const subjects = explained.map((hint) => hint.match(/^(Forest|Hill|River)/)?.[0]).sort();
  expect
    .soft(subjects, 'forest, hill and river are each explained when met')
    .toEqual(['Forest', 'Hill', 'River']);

  await page.evaluate(() => {
    __game.s.nextDrop = __game.s.t;
  });
  await expectHint(page, 'crate', 'A supply crate');
  await page.click('#hintX');
  const { isHidden, seen } = await page.evaluate(() => ({
    isHidden: document.querySelector<HTMLElement>('#hint')!.hidden,
    seen: JSON.parse(localStorage.getItem('skirmish.prefs')!).seen.length,
  }));
  expect.soft(isHidden && seen === 16, 'and hiding tips hides them for good').toBeTruthy();
}

async function expectHint(page: Page, thing: string, words: string) {
  const isExplained = await comesTrue(
    page,
    (start) =>
      !document.querySelector<HTMLElement>('#hint')!.hidden &&
      self.tools.textOf('#hintText').startsWith(start),
    words,
    { timeout: 26000 },
  );
  expect.soft(isExplained, `meeting a ${thing} explains it`).toBeTruthy();
}

export async function seeTheMenuOfOldHands({ page }: Detour) {
  const { campaign, practiceIsAmong } = await page.evaluate(() => ({
    campaign: document.querySelector('#campaignBtn')!.className,
    practiceIsAmong: document.querySelector('#learn')!.parentElement!.id,
  }));
  expect.soft(campaign === 'go' && practiceIsAmong === 'links', 'keeps their menu').toBeTruthy();
}
