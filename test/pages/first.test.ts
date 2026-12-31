// The first war, with its coach, in a real browser, with mouse and touch: the basics, the prompts after them, leaving and coming back,
// losing and winning, and what the menu offers before and after. Its longer stages are in first/.
// Whether doing what the coach says wins is test/unit/first-war.test.ts.
import type { BrowserContextOptions, Page } from '@playwright/test';
import { DESK, PHONE, expect, test, type TestFixtures } from '../support/game-page.ts';
import { comesTrue, handOf, inSight, leaveForMenu, lookedOver, type HandKind } from '../support/page-play.ts';
import {
  expectRealWar,
  gatherAndSend,
  leaveHalfwayAndReturn,
  lookAround,
  reachTheFirstMorning,
  takeAndBuild,
} from './first/basics.ts';
import { quiet, type Learner } from './first/learner.ts';
import { beRaided, meetACrate, meetASiegeCrate, useSiegePower, waveOneAway } from './first/prompts.ts';

const { step } = test;

async function begin({ page, picture }: Learner) {
  const menu = await page.evaluate(() => ({
    first: document.querySelector('#firstBtn')!.className,
    label: self.tools.textOf('#firstBtn b'),
    isPracticeHidden: document.querySelector<HTMLElement>('#learn')!.hidden,
  }));
  expect
    .soft(menu, 'the menu points a newcomer at the first war')
    .toEqual({ first: 'go', label: 'Learn to play', isPracticeHidden: true });
  expect.soft(await inSight(page), 'every menu button is on screen').toBeTruthy();
  await picture(page, 'menu');
  await page.click('#firstBtn');
}

async function leaveAndComeBack(page: Page) {
  await leaveForMenu(page);
  await page.waitForTimeout(200);
  const isApart = await page.evaluate(
    () => !!localStorage.getItem('skirmish.first') && !localStorage.getItem('skirmish.v1'),
  );
  expect.soft(isApart, 'an ordinary saved war has a place of its own').toBeTruthy();
  await page.click('#firstBtn');
  await page.waitForTimeout(300);
}

// Has the base of the loser fall in a moment, and says whether the end screen came.
async function bringAboutTheEnd(page: Page, winner: 0 | 1) {
  await quiet(page);
  await page.evaluate((seat) => {
    const { s } = __game;
    const base = self.tools.baseOf(1 - seat);
    s.troops = s.troops.filter(({ o }) => o === seat);
    base.capBy = seat;
    base.cap = 0.999;
    const [troop] = s.troops;
    self.tools.put(troop, base.x + 45, base.y);
    troop.moving = false;
  }, winner);
  return comesTrue(page, () => !document.querySelector<HTMLElement>('#end')!.hidden, undefined, {
    timeout: 9000,
    polling: 50,
  });
}

async function loseThenWin({ page, picture }: Learner) {
  expect.soft(await bringAboutTheEnd(page, 1), 'it can be lost').toBeTruthy();
  await page.waitForTimeout(300);
  await picture(page, 'lost');
  await page.click('#again');
  await page.waitForTimeout(400);
  const isAnew = await page.evaluate(() => {
    const { s } = __game;
    return !!s.coach && !Coach.learning(s) && s.day === 0;
  });
  expect.soft(isAnew, 'and tried again without the basics').toBeTruthy();

  expect.soft(await bringAboutTheEnd(page, 0), 'it can be won').toBeTruthy();
  await page.waitForTimeout(300);
  await picture(page, 'won');
  await page.click('#again');
  await page.waitForTimeout(400);
  const next = await page.evaluate(() => ({
    isCoached: !!__game.s.coach,
    players: __game.s.players.length,
    level: JSON.parse(localStorage.getItem('skirmish.prefs')!).level,
    isCardHidden: document.querySelector<HTMLElement>('#lesson')!.hidden,
    saved: localStorage.getItem('skirmish.first'),
  }));
  expect
    .soft(next, 'and leads to an easy war against two')
    .toEqual({ isCoached: false, players: 3, level: 'easy', isCardHidden: true, saved: null });
}

async function lookAtTheMenuAfterwards({ page, picture }: Learner) {
  await lookedOver(page);
  await leaveForMenu(page);
  await page.waitForTimeout(300);
  const offers = await page.evaluate(() => {
    const practice = document.querySelector('#learn')!;
    const first = document.querySelector<HTMLElement>('#firstBtn')!;
    return {
      practice: [practice.className, practice.textContent],
      isFirstHidden: first.hidden,
      firstIsAmong: first.parentElement!.id,
    };
  });
  expect
    .soft(offers, 'the menu now offers tactics, and the first war as a link')
    .toEqual({ practice: ['pill', 'Practice tactics'], isFirstHidden: false, firstIsAmong: 'links' });
  expect.soft(await inSight(page), 'and every button still fits').toBeTruthy();
  await picture(page, 'menu2');
}

// Somebody else, on a browser that has never seen the game.
async function skipTheBasics(page: Page) {
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(400);
  await page.click('#firstBtn');
  await page.waitForTimeout(300);
  await page.click('#lessonSkip');
  await page.waitForTimeout(300);
  for (let i = 0; i < 3 && (await page.isVisible('#lesson')); i++) {
    await page.click('#lessonSkip');
    await page.waitForTimeout(900);
  }
  expect
    .soft(await page.textContent('#news'), 'whoever skips the basics is told how to win')
    .toMatch(/base to win/);
  const isRealWar = await page.evaluate(() => {
    const { s } = __game;
    return !Coach.learning(s) && s.players[1].ai;
  });
  expect.soft(isRealWar, 'whoever knows the basics skips them all at once').toBeTruthy();
}

async function firstWar({ open, picture }: TestFixtures, device: BrowserContextOptions, kind: HandKind) {
  const { page, errors } = await open(device);
  await page.goto('/');
  await page.waitForTimeout(400);
  const learner: Learner = { page, hand: await handOf(page, kind), picture };
  await step('beginning from the menu', () => begin(learner));
  await step('gathering troops and sending them', () => gatherAndSend(learner));
  await step('leaving halfway, and coming back', () => leaveHalfwayAndReturn(learner));
  await step('taking a barracks and building one', () => takeAndBuild(learner));
  await step('looking around', () => lookAround(learner));
  await step('the rival wakes up', () => expectRealWar(learner));
  await step('the first morning', () => reachTheFirstMorning(learner));
  await step('waving a prompt away', () => waveOneAway(learner));
  await step('a raid', () => beRaided(learner));
  await step('a crate', () => meetACrate(learner));
  await step('a siege crate', () => meetASiegeCrate(learner));
  await step('using siege power', () => useSiegePower(learner));
  await step('leaving the war, and coming back', () => leaveAndComeBack(page));
  await step('losing, then winning', () => loseThenWin(learner));
  await step('the menu afterwards', () => lookAtTheMenuAfterwards(learner));
  await step('skipping the basics', () => skipTheBasics(page));
  expect.soft(errors, 'no script errors').toEqual([]);
}

test('the first war, with a mouse', ({ open, picture }) => firstWar({ open, picture }, DESK, 'mouse'));
test('the first war, on a phone', ({ open, picture }) => firstWar({ open, picture }, PHONE, 'finger'));
