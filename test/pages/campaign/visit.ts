// Somebody playing the campaign, and what more than one part of the story asks of the page.
import type { Page } from '@playwright/test';
import type { MissionId } from '../../../src/campaign/state.ts';
import type { Picture } from '../../support/game-page.ts';
import { comesTrue, endScreen } from '../../support/page-play.ts';

export interface Visit {
  page: Page;
  picture: Picture;
}

// How long anything in a mission may take to happen, in ms of real time.
const SOON = 8000;

// Does this come true soon?
export const soon = (page: Page, condition: () => unknown) =>
  comesTrue(page, condition, undefined, { timeout: SOON });

export async function untilTheEnd(page: Page) {
  await endScreen(page, SOON);
  await page.waitForTimeout(150);
}

export async function tryAgain(page: Page) {
  await page.click('#again');
  await page.waitForTimeout(300);
}

// Waits for the morning, and takes the first card.
export async function takeMorningCard(page: Page) {
  await soon(page, () => !document.querySelector<HTMLElement>('#dawn')!.hidden);
  await page.click('#cards button');
}

// Words and pictures that were made whole.
export const isWhole = (text: string | null) => !!text && !/NaN|undefined/.test(text);

// Can the middle of it be touched, with nothing in front of it?
export const isWithinReach = (page: Page, selector: string) =>
  page.evaluate((sought) => {
    const element = document.querySelector(sought)!;
    const { x, y, width, height } = element.getBoundingClientRect();
    const middle = { x: x + width / 2, y: y + height / 2 };
    return middle.y < innerHeight && element.contains(document.elementFromPoint(middle.x, middle.y));
  }, selector);

export const setTime = (page: Page, seconds: number) =>
  page.evaluate((t) => {
    __game.s.t = t;
  }, seconds);

export type Incidents = Partial<Record<MissionId, (visit: Visit) => Promise<void>>>;
