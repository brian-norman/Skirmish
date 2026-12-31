// Troops and the map in a war: gathering, sending, the keys, and moving the map by hand.
import type { Point } from '../../../src/sim/types.ts';
import { expect } from '../../support/game-page.ts';
import { tap } from '../../support/page-play.ts';
import { cameraPlace, chosenSpeed, howManySelected, type Player } from './player.ts';

export async function holdToGather({ page, hand, picture, base }: Player) {
  await hand.down(base);
  await page.waitForTimeout(750);
  await picture(page, '2gather');
  await page.waitForTimeout(250);
  await hand.up();
  const gathered = await howManySelected(page);
  expect.soft(gathered, `hold gathers troops: ${gathered}`).toBeGreaterThanOrEqual(12);
}

export async function tapToSend({ page, hand, base }: Player) {
  await tap(hand, [base[0] + 90, base[1] - 90]);
  await page.waitForTimeout(150);
  const isSent = await page.evaluate(() => __game.s.troops.some(({ o, moving }) => o === 0 && moving));
  expect.soft(isSent, 'tap sends them').toBeTruthy();
  const { selected, chip, all } = await page.evaluate(() => ({
    selected: __game.view.sel.size,
    chip: document.querySelector<HTMLElement>('#selChip')!.hidden,
    all: document.querySelector<HTMLElement>('#allBtn')!.hidden,
  }));
  expect.soft(!selected && chip && !all, 'and lets go of them').toBeTruthy();
}

async function holdKeysUntil({ page }: Player, keys: [string, string], from: Point, way: 1 | -1) {
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForFunction(
    ([x, y, sign]) => (__game.cam.x - x) * sign > 0 && (__game.cam.y - y) * sign < 0,
    [...from, way] as const,
    { timeout: 3000 },
  );
  for (const key of keys) await page.keyboard.up(key);
}

// Only with a mouse, as there are no keys on a phone.
export async function playWithKeys(player: Player) {
  const { page } = player;
  await holdKeysUntil(player, ['a', 's'], await cameraPlace(page), -1);
  const leftAt = await cameraPlace(page);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
  expect.soft(await cameraPlace(page), 'releasing A and S stops the map').toEqual(leftAt);
  const isAlone = await page.evaluate(
    () => !__game.view.sel.size && document.querySelector<HTMLElement>('#pace')!.hidden,
  );
  expect.soft(isAlone, 'panning leaves selection and speed alone').toBeTruthy();

  await holdKeysUntil(player, ['w', 'd'], leftAt, 1);
  await page.keyboard.press('q');
  await page.keyboard.press('0');
  expect
    .soft(
      (await howManySelected(page)) > 0 && (await chosenSpeed(page)) === '0.5',
      'Q selects troops and 0 slows the game',
    )
    .toBeTruthy();
  await page.keyboard.press('Escape');
  await page.keyboard.press('1');
}

// The same after Select all, but moving the map keeps them.
export async function moveTheMapWithEveryone({ page, hand }: Player) {
  // In one go, before another is trained.
  const hasAll = await page.evaluate(() => {
    self.tools.press('#allBtn');
    return __game.view.sel.size === Sim.troopCount(__game.s, 0);
  });
  expect.soft(hasAll, 'Select all takes everyone').toBeTruthy();

  const { width, height } = page.viewportSize()!;
  const middle: Point = [width / 2, height / 2];
  const [before] = await cameraPlace(page);
  // Away from the nearer edge of the map.
  const way = before < 800 ? -1 : 1;
  await hand.down(middle);
  for (let i = 1; i < 6; i++) await hand.move([middle[0] + i * 12 * way, middle[1]]);
  await hand.up();
  const [after] = await cameraPlace(page);
  expect.soft(Math.abs(after - before), 'drag pans').toBeGreaterThan(20);
  expect.soft(await howManySelected(page), 'pan keeps selection').toBeGreaterThan(0);

  // The map coasts to a stop.
  await page.waitForTimeout(1300);
  await tap(hand, middle);
  const isSent = await page.evaluate(() => !__game.view.sel.size && !!__game.view.goal);
  expect.soft(isSent, 'sending everyone lets go too').toBeTruthy();
}
