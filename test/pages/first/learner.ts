// Somebody in their first war, and how to follow its coach from outside: which card is up, and what it says and points at.
import type { Page } from '@playwright/test';
import type { CueId } from '../../../src/coach/types.ts';
import { expect, type Picture } from '../../support/game-page.ts';
import { comesTrue, expectShortCard, type Hand } from '../../support/page-play.ts';

export interface Learner {
  page: Page;
  hand: Hand;
  picture: Picture;
}

// How often to look at the card, in ms: it can be gone again soon.
const LOOK_EVERY = 50;

// The step or prompt that is up, or '' when there is no card.
export const cardUp = (page: Page) =>
  page.evaluate(() => {
    if (document.querySelector<HTMLElement>('#lesson')!.hidden) return '';
    return document.querySelector<HTMLElement>('#route')!.dataset.step;
  });

// Checks that this card comes up, and looks at it. `within`: ms of real time.
export async function expectCard({ page, picture }: Learner, id: string, within = 8000) {
  const comes = await comesTrue(
    page,
    (step) =>
      document.querySelector<HTMLElement>('#route')!.dataset.step === step &&
      !document.querySelector<HTMLElement>('#lesson')!.hidden,
    id,
    { timeout: within, polling: LOOK_EVERY },
  );
  expect.soft(comes, `reaches ${id}`).toBeTruthy();
  // The camera may still be on its way.
  await page.waitForTimeout(900);
  await expectShortCard(page, picture, id);
}

// Does the card begin with these words, now or in a moment?
export const cardBegins = (page: Page, words: string) =>
  comesTrue(page, (start) => self.tools.textOf('#lessonText').startsWith(start), words, {
    timeout: 2000,
    polling: LOOK_EVERY,
  });

// Presses the button of a card that points at something out of sight, which brings the camera there. Says whether it did.
export async function letItShow(page: Page) {
  if ((await page.textContent('#lessonSkip')) !== 'Show me') return false;
  await page.click('#lessonSkip');
  await page.waitForTimeout(1500);
  return true;
}

// Takes the card away and keeps every prompt from coming, or all but one, whatever happens in the war.
export async function quiet(page: Page, except?: CueId) {
  await page.evaluate(() => {
    const { s } = __game;
    const coach = s.coach!;
    coach.now = null;
    coach.rest = 0;
    for (const { id } of Coach.CUES) coach.told[id] = s.t + 1e6;
  });
  if (except) await allow(page, except);
}

// Lets a prompt come up as soon as there is a reason for it.
export const allow = (page: Page, id: CueId) =>
  page.evaluate((cue) => {
    delete __game.s.coach!.told[cue];
  }, id);
