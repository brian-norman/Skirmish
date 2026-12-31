// Playing the practice map: how to follow its card, and the steps of it one after the other.
import type { Page } from '@playwright/test';
import type { Point } from '../../../src/sim/types.ts';
import type { StepId } from '../../../src/tutorial/types.ts';
import { expect, type Picture } from '../../support/game-page.ts';
import {
  comesTrue,
  dragFromTray,
  endScreen,
  expectNotCovered,
  expectShortCard,
  pointedAt,
  stepOf,
  tap,
  threeLines,
  type Hand,
} from '../../support/page-play.ts';

export interface Learner {
  page: Page;
  hand: Hand;
  picture: Picture;
}

// How often to look at the page, in ms: what is waited for can be over soon.
const LOOK_EVERY = 50;

// Checks that the lesson gets to this step, and looks at its card. `within`: ms of real time.
async function expectStep({ page, picture }: Learner, id: StepId, within = 6000) {
  const comes = await comesTrue(
    page,
    (step) => document.querySelector<HTMLElement>('#route')!.dataset.step === step,
    id,
    { timeout: within, polling: LOOK_EVERY },
  );
  expect.soft(comes, `reaches ${id}`).toBeTruthy();
  // The camera may still be on its way.
  await page.waitForTimeout(900);
  await expectShortCard(page, picture, id);
}

// Sends everyone to where the card points. `what` is there.
async function sendEveryone({ page, hand }: Learner, what: string) {
  await page.click('#allBtn');
  await page.waitForTimeout(150);
  const goal = await pointedAt(page);
  await expectNotCovered(page, what, goal);
  await tap(hand, goal);
}

async function pictureAfter({ page, picture }: Learner, ms: number, name: string) {
  await page.waitForTimeout(ms);
  await picture(page, name);
}

// ---- the camp, the crate and the wall --------------------------------------------

export async function chargeAndRob(learner: Learner) {
  const { page } = learner;
  await expectStep(learner, 'charge');
  const start = await page.evaluate(() => {
    const ours = __game.s.structs.filter(({ o }) => o === 0);
    return {
      barracks: ours.filter(({ k }) => k === 'barracks').length,
      castles: ours.filter(({ k }) => k === 'castle').length,
      day: __game.s.day,
    };
  });
  expect.soft(start, 'the basics are in place').toEqual({ barracks: 2, castles: 1, day: 1 });
  await sendEveryone(learner, 'camp');
  await pictureAfter(learner, 1500, '10charge');
  await expectStep(learner, 'crown', 30000);
  // Whoever is on the way there already need not be sent.
  const isAsked = await page.evaluate(() => __game.view.marks?.length);
  if (isAsked) await sendEveryone(learner, 'crowned barracks');
  await pictureAfter(learner, 2500, '11crown');
}

export async function openACrate(learner: Learner) {
  await expectStep(learner, 'crate', 40000);
  await sendEveryone(learner, 'crate');
  await pictureAfter(learner, 11000, '12hold');
}

export async function bombTheWall(learner: Learner) {
  const { page, hand } = learner;
  await expectStep(learner, 'strike', 30000);
  const wall = await pointedAt(page);
  await expectNotCovered(page, 'wall', wall);
  await dragFromTray(page, hand, 'strike', wall, 60);
  await pictureAfter(learner, 1000, '13aim');
  await expectStep(learner, 'wood');
  const left = await page.evaluate(() => __game.s.walls.filter(({ o }) => o === 1).length);
  expect.soft(left, 'the airstrike breached the wall').toBeLessThan(20);
}

// ---- the forest and the hill -------------------------------------------------------

export async function hideInTheForest(learner: Learner) {
  const { page } = learner;
  await sendEveryone(learner, 'forest');
  await page.evaluate(() => {
    const { s } = __game;
    s.t = (s.day + 1) * 45 - 0.3;
  });
  await page.waitForTimeout(900);
  const { day, isDawnHidden } = await page.evaluate(() => ({
    day: __game.s.day,
    isDawnHidden: document.querySelector<HTMLElement>('#dawn')!.hidden,
  }));
  expect.soft(day > 1 && isDawnHidden, 'later mornings do not interrupt').toBeTruthy();
  const isThere = await comesTrue(page, () => __game.s.lured, undefined, { timeout: 40000 });
  expect.soft(isThere, 'troops reach the forest').toBeTruthy();
  await pictureAfter(learner, 3500, '14ambush');
}

// Has the slow roll of the dice got to round `n`, and `t` seconds into it, soon?
const duelReaches = (page: Page, n: number, t: number) =>
  comesTrue(
    page,
    ([round, seconds]) => {
      const { duel } = __game.view;
      return duel?.n === round && duel.t >= seconds;
    },
    [n, t] as const,
    { timeout: 15000, polling: LOOK_EVERY },
  );

// The dice roll by themselves, and tapping changes nothing.
async function watchTheDice({ page, hand, picture }: Learner, rounds: number) {
  const id = await stepOf(page);
  const { width, height } = page.viewportSize()!;
  const middle: Point = [width / 2, height * 0.4];
  for (let round = 0; round < rounds; round++) {
    await duelReaches(page, round, 0.5);
    await picture(page, `meet-${id}${round + 1}`);
    const before = await page.evaluate(() => __game.view.duel!.t);
    await tap(hand, middle);
    const { n, t, card } = await page.evaluate(() => {
      const duel = __game.view.duel!;
      return { n: duel.n, t: duel.t, card: self.tools.textOf('#lessonText') };
    });
    expect.soft(n === round && t - before < 1.5 && !/tap/i.test(card), `${id} ignores a tap`).toBeTruthy();
    const isRolled = await duelReaches(page, round, 9.4);
    expect.soft(isRolled, `${id} rolls by itself, round ${round + 1}`).toBeTruthy();
    await picture(page, `roll-${id}${round + 1}`);
    expect.soft(await threeLines(page), `${id} says what came of it in three lines`).toBeTruthy();
  }
}

export async function fightUphill(learner: Learner) {
  const { page } = learner;
  await expectStep(learner, 'slope', 40000);
  await watchTheDice(learner, 2);
  await expectStep(learner, 'hill', 12000);
  await sendEveryone(learner, 'hill');
  await expectStep(learner, 'uphill', 40000);
  const isFighting = await comesTrue(
    page,
    () => /fighting uphill/.test(self.tools.textOf('#lessonText')),
    undefined,
    { timeout: 15000 },
  );
  expect.soft(isFighting, 'they fight uphill').toBeTruthy();
  await pictureAfter(learner, 700, 'uphill-fight');
}

// ---- the water, and the end ----------------------------------------------------------

export async function crossTheWater(learner: Learner) {
  await expectStep(learner, 'bridge', 40000);
  await sendEveryone(learner, 'far bank');
  await pictureAfter(learner, 6000, '16bridge');
  await expectStep(learner, 'lake', 40000);
  await sendEveryone(learner, 'far shore');
  await pictureAfter(learner, 3000, '16lake');
}

export async function openTheSiegeCrate(learner: Learner) {
  await expectStep(learner, 'siege', 40000);
  await sendEveryone(learner, 'siege crate');
  await pictureAfter(learner, 9000, '16siege');
  const isOpen = await comesTrue(learner.page, () => Sim.sieging(__game.s, 0), undefined, {
    timeout: 40000,
  });
  expect.soft(isOpen, 'the siege crate opens').toBeTruthy();
}

export async function takeTheBase(learner: Learner) {
  const { page } = learner;
  await expectStep(learner, 'take', 40000);
  const canSkip = await page.evaluate(() => !document.querySelector<HTMLElement>('#lessonSkip')!.hidden);
  expect.soft(canSkip, 'the last step cannot be skipped').toBeFalsy();
  await sendEveryone(learner, 'rival base');
  await pictureAfter(learner, 8000, '17fight');
  await endScreen(page, 60000);
  await page.waitForTimeout(500);
  expect.soft(await page.textContent('#endTitle'), 'ends ready').toMatch(/ready/);
  await learner.picture(page, 'end');
}
