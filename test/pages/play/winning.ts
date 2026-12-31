// The rest of a war: a morning, a fight that is well under way, saving it, and winning.
import type { Page } from '@playwright/test';
import { expect } from '../../support/game-page.ts';
import { endScreen } from '../../support/page-play.ts';
import type { Player } from './player.ts';

export async function takeACard({ page, picture }: Player) {
  await page.evaluate(() => {
    __game.s.t = 44.9;
  });
  await page.waitForSelector('#dawn:not([hidden])');
  await page.waitForTimeout(150);
  await picture(page, '5dawn');
  const inTray = () => page.evaluate(() => JSON.stringify(__game.s.players[0].inv));
  const before = await inTray();
  await page.click('#cards button >> nth=0');
  expect.soft(before, 'choice adds stock').not.toBe(await inTray());
}

// A war well under way: the computer fights for both sides until the fourth day, again with other luck if that ends the war. The war stands
// still from then on, or our base, which nobody defends now, may fall before the test is done. Says whether the war is still on.
function fightForDays() {
  const { s, cam } = __game;
  const before = JSON.stringify(s);
  const isOn = () => s.over === null && s.players[0].alive;
  for (let tries = 0; tries === 0 || (!isOn() && tries < 8); tries++) {
    Object.assign(s, JSON.parse(before));
    s.rng = (s.rng + tries * 7919) >>> 0;
    s.players[0].ai = true;
    for (let i = 0; i < 30 * 45 * 3.4 && isOn(); i++) {
      Sim.step(s, 1 / 30);
      AI.step(s, 1 / 30);
    }
  }
  s.players[0].ai = false;
  s.ev.length = 0;
  const fight = s.structs.find(({ capBy }) => capBy >= 0) ?? s.structs[0];
  cam.x = fight.x;
  cam.y = fight.y;
  self.tools.press('#speed [data-v="0"]');
  return isOn();
}

export async function fightOn({ page, picture }: Player) {
  expect.soft(await page.evaluate(fightForDays), 'a fought war that is still on').toBeTruthy();
  await page.waitForTimeout(900);
  await picture(page, '6war');
}

export async function reloadAndResume({ page }: Player) {
  const left = await page.evaluate(() => {
    self.tools.press('#menuBtn');
    const resume = document.querySelector('#resume')!;
    return {
      leads: resume.className === 'go',
      day: resume.textContent,
      warning: self.tools.textOf('#setupSay'),
    };
  });
  expect(
    left.leads && /replaces/.test(left.warning),
    'a war left behind comes first in the menu',
  ).toBeTruthy();

  // As if saved under the old name.
  await page.evaluate(() => {
    for (const key of ['v1', 'prefs']) {
      localStorage.setItem(`terminus.${key}`, localStorage.getItem(`skirmish.${key}`)!);
      localStorage.removeItem(`skirmish.${key}`);
    }
  });
  await page.reload();
  await page.waitForTimeout(400);
  const haveMoved = await page.evaluate(
    () =>
      !!localStorage.getItem('skirmish.v1') &&
      !localStorage.getItem('terminus.v1') &&
      !localStorage.getItem('terminus.prefs'),
  );
  expect.soft(haveMoved, 'old saves move to the new name').toBeTruthy();

  await page.evaluate(() => {
    self.tools.press('#resume');
    self.tools.press('#speed [data-v="0"]');
  });
  const day = await page.evaluate(() => __game.s.day);
  expect.soft(day, `resume after reload: ${left.day}`).toBeGreaterThanOrEqual(3);
}

// Every rival base is about to fall to us, and no rival troops are left.
function takeEveryBase() {
  const { s } = __game;
  // We may have a base and nobody left.
  const like = s.troops.find(({ o }) => o === 0) ?? s.troops[0];
  for (const base of s.structs.filter(({ k, o }) => k === 'base' && o !== 0)) {
    base.cap = 0.999;
    base.capBy = 0;
    for (let i = 0; i < 8; i++) {
      const troop = { ...like, o: 0, id: s.next };
      s.next += 1;
      self.tools.put(troop, base.x, base.y);
      troop.x = base.x + i;
      s.troops.push(troop);
    }
  }
  s.troops = s.troops.filter(({ o }) => o === 0);
  self.tools.press('#speed [data-v="1"]');
}

// Everything that could keep a war from being won.
const whyNotWon = (page: Page) =>
  page.evaluate(() => {
    const { s } = __game;
    const isShown = (selector: string) => !document.querySelector<HTMLElement>(selector)!.hidden;
    return JSON.stringify({
      time: s.t,
      over: s.over,
      alive: s.players.map(({ alive }) => alive),
      troops: s.players.map(({ id }) => Sim.troopCount(s, id)),
      offer: s.players[0].offer,
      dawn: isShown('#dawn'),
      menu: isShown('#menu'),
      hidden: document.hidden,
      speed: document.querySelector<HTMLElement>('#speed [aria-pressed=true]')?.dataset.v,
      bases: s.structs.filter(({ k }) => k === 'base').map(({ o, capBy, cap }) => [o, capBy, cap]),
    });
  });

export async function win({ page, picture, errors }: Player) {
  await page.evaluate(takeEveryBase);
  await endScreen(page, 5000).catch(async () => {
    throw new Error(`no win: ${errors.join(';')} ${await whyNotWon(page)}`);
  });
  await page.waitForTimeout(150);
  expect.soft(await page.textContent('#endTitle'), 'win screen').toMatch(/Last colour/);
  const players = await page.evaluate(() => __game.s.players.length);
  expect.soft(await page.textContent('#rank'), 'and the rank').toBe(`1st of ${players}`);
  await picture(page, '7end');
}
