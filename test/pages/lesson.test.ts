// Plays the practice map start to finish with real input (lesson/practice.ts), then everything a learner can do instead
// (lesson/detours.ts). The first war has a test of its own, first.
// Whether its fights always end is test/unit/practice-map.test.ts.
import type { BrowserContextOptions, Page } from '@playwright/test';
import type { Prefs } from '../../src/main/types.ts';
import { DESK, PHONE, expect, test, type Picture, type TestFixtures } from '../support/game-page.ts';
import { handOf, inSight, type HandKind } from '../support/page-play.ts';
import {
  leaveAndReturn,
  meetNewThings,
  readSlowly,
  rush,
  seeTheMenuOfOldHands,
  skipEveryStep,
  slip,
  type Detour,
} from './lesson/detours.ts';
import {
  bombTheWall,
  chargeAndRob,
  crossTheWater,
  fightUphill,
  hideInTheForest,
  openACrate,
  openTheSiegeCrate,
  takeTheBase,
  type Learner,
} from './lesson/practice.ts';

const { step } = test;

// Music has to wait for a touch here, as it does in a browser of somebody's own.
test.use({ launchOptions: { args: ['--autoplay-policy=user-gesture-required'] } });

// ---- from start to finish ----------------------------------------------------

// As somebody who has played their first war, and left another one behind.
async function findPracticeInTheMenu(page: Page, picture: Picture) {
  await page.goto('/');
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    localStorage.setItem('skirmish.v1', JSON.stringify({ keep: 1, s: { day: 6 } }));
    localStorage.setItem('skirmish.prefs', JSON.stringify({ learnt: 1, tips: 4, wars: 0 }));
  });
  await page.reload();
  await page.waitForTimeout(500);
  expect.soft(await page.textContent('#learn b'), 'the menu offers practice').toBe('Practice tactics');
  expect.soft(await inSight(page), 'every menu button is on screen').toBeTruthy();
  await picture(page, 'menu');
  await page.click('#learn');
}

async function goOnToARealWar(page: Page) {
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('skirmish.v1')!)?.keep);
  expect.soft(kept, 'a saved war is untouched').toBe(1);
  const { state, steps } = await page.evaluate(() => ({ state: Music.state, steps: Music.steps }));
  expect.soft(state === 'running' && steps > 100, 'music is running').toBeTruthy();

  await page.evaluate(() => self.tools.press('#again'));
  await page.waitForTimeout(200);
  const war = await page.evaluate(() => ({
    isCardHidden: document.querySelector<HTMLElement>('#lesson')!.hidden,
    players: __game.s.players.length,
    level: JSON.parse(localStorage.getItem('skirmish.prefs')!).level,
  }));
  expect
    .soft(war, 'the first real war is an easy one')
    .toEqual({ isCardHidden: true, players: 2, level: 'easy' });

  await page.click('#moreBtn');
  await page.click('.pill.snd');
  await page.waitForTimeout(200);
  expect.soft(await page.evaluate(() => Music.state), 'sound button silences it').toBe('suspended');
}

async function practise({ open, picture }: TestFixtures, device: BrowserContextOptions, kind: HandKind) {
  const { page, errors } = await open(device);
  await step('finding it in the menu', () => findPracticeInTheMenu(page, picture));
  const learner: Learner = { page, hand: await handOf(page, kind), picture };
  await step('charging a camp, and robbing the crown', () => chargeAndRob(learner));
  await step('opening a crate', () => openACrate(learner));
  await step('bombing a wall', () => bombTheWall(learner));
  await step('hiding in the forest', () => hideInTheForest(learner));
  await step('fighting uphill', () => fightUphill(learner));
  await step('crossing the river, and rounding the lake', () => crossTheWater(learner));
  await step('opening the siege crate', () => openTheSiegeCrate(learner));
  await step('taking the rival base', () => takeTheBase(learner));
  await step('going on to a real war', () => goOnToARealWar(page));
  expect.soft(errors, 'no script errors').toEqual([]);
}

test('from start to finish, with a mouse', ({ open, picture }) => practise({ open, picture }, DESK, 'mouse'));
test('from start to finish, on a phone', ({ open, picture }) => practise({ open, picture }, PHONE, 'finger'));

// ---- learners who do something else ------------------------------------------

// Each in a test, and so a browser, of their own. `prefs`: how far they have come.
function learnerWho(
  what: string,
  play: (detour: Detour) => Promise<void>,
  prefs: Partial<Prefs> = { learnt: 1, tips: 4, wars: 1 },
) {
  test(`a learner who ${what}`, async ({ open, picture }) => {
    const { page, errors } = await open(DESK);
    await page.addInitScript((known) => {
      if (localStorage.getItem('skirmish.prefs')) return;
      localStorage.setItem('skirmish.prefs', JSON.stringify(known));
    }, prefs);
    await page.goto('/');
    await page.waitForTimeout(500);
    await play({ page, picture });
    expect.soft(errors, 'no script errors').toEqual([]);
  });
}

learnerWho('slips', slip);
learnerWho('reads slowly', readSlowly);
learnerWho('rushes', rush);
learnerWho('skips every step', skipEveryStep);
learnerWho('leaves and returns', leaveAndReturn);
learnerWho('is out in a real war, and meets new things', meetNewThings);
learnerWho('has nothing left to learn', seeTheMenuOfOldHands, {
  tips: 99,
  rivals: 5,
  level: 'hard',
  learnt: 2,
});
