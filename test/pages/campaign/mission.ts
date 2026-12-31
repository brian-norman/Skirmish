// One mission of the story from its briefing to the next one. What only that mission has is in the incidents.
import type { Page } from '@playwright/test';
import type { MissionId } from '../../../src/campaign/state.ts';
import { expect } from '../../support/game-page.ts';
import { EARLY_INCIDENTS } from './early-incidents.ts';
import { LATE_INCIDENTS } from './late-incidents.ts';
import { NEARLY_WON } from './nearly-won.ts';
import { isWhole, isWithinReach, untilTheEnd, type Visit } from './visit.ts';

const INCIDENTS = { ...EARLY_INCIDENTS, ...LATE_INCIDENTS };
const WITH_A_PRIZE: MissionId[] = ['siege', 'tower', 'orchard', 'mail', 'medal', 'masterpiece', 'friday'];

// Is the map behind the briefing this mission's own, all of it in the free part of the screen, and standing still?
const isMapBehind = (page: Page, id: MissionId) =>
  page.evaluate(async (mission) => {
    const { s } = __game;
    const { t } = s;
    const panel = document.querySelector('#campaign')!.getBoundingClientRect();
    await new Promise((resolve) => setTimeout(resolve, 120));
    const [left, top] = self.tools.toScreen(0, 0);
    const [right, bottom] = self.tools.toScreen(s.w, s.h);
    // The panel is beside the map on a desk, and below it on a phone.
    const isBeside = panel.width < innerWidth;
    const isAllInSight =
      left >= (isBeside ? panel.right : 0) &&
      right <= innerWidth &&
      top >= 0 &&
      bottom <= (isBeside ? innerHeight : panel.top);
    return s.mission?.id === mission && __game.s === s && s.t === t && isAllInSight;
  }, id);

async function readTheBriefing(page: Page, id: MissionId) {
  const text = await page.evaluate(() => `${self.tools.textOf('#cpQuote')} ${self.tools.textOf('#cpBrief')}`);
  const words = text.split(/\s+/).length;
  const face = await page.innerHTML('#cpFace');
  expect.soft(words <= 50 && isWhole(face), `${id}: the briefing is short (${words} words)`).toBeTruthy();
  expect
    .soft(await isMapBehind(page, id), `${id}: its own map is behind it, all of it, standing still`)
    .toBeTruthy();
  const canBeRead = await page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
    document.querySelector('#campaign')!.scrollTop = 0;
    return box('#cpBrief p').bottom <= box('#campaign .row').top;
  });
  expect.soft(canBeRead, `${id}: the task and how it works can be read without scrolling`).toBeTruthy();
  const isStopInSight = await page.evaluate(() => {
    const stop = document.querySelector('#cpList [aria-pressed=true]')!.getBoundingClientRect();
    return stop.left >= 0 && stop.right <= innerWidth;
  });
  expect.soft(isStopInSight, `${id}: its stop on the line is in sight`).toBeTruthy();
}

async function seeItWon(page: Page, id: MissionId, isLast: boolean) {
  const text = (await page.textContent('#endText')) ?? '';
  const face = await page.innerHTML('#endFace');
  const button = (await page.textContent('#again')) ?? '';
  const goesOn = isLast ? /Campaign/ : /Next mission/;
  expect
    .soft(
      /“.+”/.test(text) && isWhole(face) && goesOn.test(button) && (await isWithinReach(page, '#again')),
      `${id} is won, and they have the last word`,
    )
    .toBeTruthy();
  if (id === 'bridge') {
    const side = await page.evaluate(() => {
      const won = JSON.parse(localStorage.getItem('skirmish.campaign')!);
      return Campaign.people(won).find((person) => person.id === 'duchess')!.side;
    });
    expect.soft(/Duchess/.test(text) && side === 'foe', 'the Duchess shows her colours').toBeTruthy();
  }
  if (WITH_A_PRIZE.includes(id)) {
    const prize = (await page.textContent('#endPrize')) ?? '';
    expect.soft(prize.length, `${id} has a prize`).toBeGreaterThan(20);
  }
}

// `next` is the mission that follows, if there is one.
export async function playMission(visit: Visit, id: MissionId, number: number, next?: MissionId) {
  const { page, picture } = visit;
  await readTheBriefing(page, id);
  await page.click('#cpGo');
  await page.waitForTimeout(400);
  const started = await page.evaluate(() => __game.s.mission?.id);
  const goal = await page.textContent('#goal');
  expect.soft(started === id && isWhole(goal), `${id}: starts, with a goal`).toBeTruthy();
  await INCIDENTS[id]?.(visit);
  await page.waitForTimeout(300);
  await picture(page, `${number}${id}`);

  await NEARLY_WON[id](page);
  await untilTheEnd(page);
  await picture(page, `${number}${id}-won`);
  await seeItWon(page, id, !next);
  await page.click('#again');
  await page.waitForTimeout(200);
  if (!next) return;
  const chosen = await page.evaluate(
    () => document.querySelector<HTMLElement>('#cpList [aria-pressed=true]')!.dataset.id,
  );
  expect.soft(chosen, 'on to the next').toBe(next);
}
