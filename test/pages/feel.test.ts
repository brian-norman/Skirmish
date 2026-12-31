// Does the game answer the hand? One war on a phone with real touches: tapping, holding, flicking and pinching, and what the phone
// does in return. Time goes at its real pace, as this is about how long a touch takes.
import type { Page } from '@playwright/test';
import type { Point } from '../../src/sim/types.ts';
import { PHONE, expect, test, type Picture } from '../support/game-page.ts';
import {
  handOf,
  leaveForMenu,
  lookedOver,
  onScreen,
  startSingleWar,
  tap,
  type Hand,
} from '../support/page-play.ts';

interface Phone {
  page: Page;
  hand: Hand;
  picture: Picture;
  // A place on the screen, by its shares of the width and the height.
  spot: (across: number, down: number) => Point;
}

// Tests cannot feel a phone buzz or see its screen go dark, so what the game asks for is written down.
function watchThePhone() {
  localStorage.setItem('skirmish.prefs', JSON.stringify({ tips: 99 }));
  self.buzzes = [];
  self.wakeLocks = [];
  navigator.vibrate = (pattern) => {
    self.buzzes.push(pattern);
    return true;
  };
  const request = () => {
    const release = () => {
      self.wakeLocks.push('off');
      lock.dispatchEvent(new Event('release'));
      return Promise.resolve();
    };
    const lock = Object.assign(new EventTarget(), { release });
    self.wakeLocks.push('on');
    return Promise.resolve(lock);
  };
  Object.defineProperty(navigator, 'wakeLock', { value: { request } });
}

// ---- the map -----------------------------------------------------------------

const cameraNow = (page: Page) => page.evaluate(() => ({ ...__game.cam }));
type Camera = Awaited<ReturnType<typeof cameraNow>>;
const between = (a: Camera, b: Camera) => Math.hypot(a.x - b.x, a.y - b.y);

// How far the map still moves in so many ms.
async function movesWithin(page: Page, ms: number) {
  const before = await cameraNow(page);
  await page.waitForTimeout(ms);
  return between(before, await cameraNow(page));
}

const lookAtTheMiddle = (page: Page) =>
  page.evaluate(() => {
    __game.cam.x = __game.s.w / 2;
    __game.cam.y = __game.s.h / 2;
  });

// Puts a finger down and moves it seven times, `step` pixels at a time. It is not lifted yet.
async function swipe({ page, hand, spot }: Phone, step: Point) {
  const [x, y] = spot(0.3, 0.4);
  await hand.down([x, y]);
  for (let i = 1; i <= 7; i++) {
    await hand.move([x + i * step[0], y + i * step[1]]);
    await page.waitForTimeout(12);
  }
}

async function flick(phone: Phone) {
  await swipe(phone, [16, 6]);
  await phone.hand.up();
}

// ---- the stages --------------------------------------------------------------

async function moveTheMapWhileItOpens({ page, spot }: Phone) {
  const zoom = () => page.evaluate(() => __game.cam.z);
  const wide = await zoom();
  await page.mouse.move(...spot(0.5, 0.4));
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(400);
  const chosen = await zoom();
  await page.waitForTimeout(3000);
  const isOver = await page.evaluate(() => !__game.opening);
  expect
    .soft(
      chosen > wide && isOver && Math.abs((await zoom()) - chosen) < 0.01,
      'moving the map ends the opening view',
    )
    .toBeTruthy();
}

async function tapTroopsAndNothing({ page, hand, spot }: Phone) {
  const troop = await page.evaluate((): Point => {
    const { x, y } = __game.s.troops.find(({ o }) => o === 0)!;
    return self.tools.toScreen(x, y);
  });
  await tap(hand, troop);
  await page.waitForTimeout(60);
  const picked = await page.evaluate(() => __game.view.sel.size);
  expect.soft(picked, `a tap on your troops picks up the bunch: ${picked}`).toBeGreaterThanOrEqual(5);
  expect.soft(await page.evaluate(() => self.buzzes.length), 'and buzzes').toBeGreaterThan(0);

  await page.click('#selChip');
  await tap(hand, spot(0.5, 0.28));
  await page.waitForTimeout(60);
  const { isPointedAt, selected } = await page.evaluate(() => ({
    isPointedAt: document.querySelector('#allBtn')!.classList.contains('wiggle'),
    selected: __game.view.sel.size,
  }));
  expect.soft(isPointedAt && !selected, 'a tap on nothing points at Select all').toBeTruthy();
}

async function holdAndSend({ page, hand, picture, spot }: Phone) {
  const base = await page.evaluate((): Point => {
    const { x, y } = __game.s.structs[0];
    return self.tools.toScreen(x, y);
  });
  await page.evaluate(() => {
    self.buzzes.length = 0;
  });
  await hand.down([base[0] - 55, base[1]]);
  await page.waitForTimeout(110);
  await picture(page, 'press');
  await page.waitForTimeout(330);
  await picture(page, 'hold');
  await page.waitForTimeout(500);
  await hand.up();
  const { ticks, gathered } = await page.evaluate(() => ({
    ticks: self.buzzes.length,
    gathered: __game.view.sel.size,
  }));
  expect.soft(ticks >= 2 && gathered >= 12, `gathering ticks as troops join: ${ticks}`).toBeTruthy();

  // The war is a random one, and its base may be near an edge.
  await lookAtTheMiddle(page);
  await page.waitForTimeout(60);
  await tap(hand, spot(0.5, 0.28));
  await page.waitForTimeout(130);
  await picture(page, 'send');
  const isMarked = await page.evaluate(() => !!__game.view.goal && !!__game.view.trail);
  expect.soft(isMarked, 'an order leaves a mark on the map').toBeTruthy();
}

async function tapOffTheMap({ page, hand }: Phone) {
  // An order lets go of the troops, so they have to be picked up again.
  await page.click('#allBtn');
  await page.evaluate(() => {
    __game.cam.x = 0;
    __game.cam.y = __game.s.h / 2;
    __game.view.goal = null;
    self.buzzes.length = 0;
  });
  await page.waitForTimeout(60);
  // Where everyone who is selected is going.
  const aims = () =>
    page.evaluate(() =>
      __game.s.troops
        .filter(({ o, id }) => o === 0 && __game.view.sel.has(id))
        .map(({ id, tx, ty }) => [id, tx, ty].join())
        .join(';'),
    );
  const before = await aims();
  const outside = await onScreen(page, [-60, await page.evaluate(() => __game.s.h / 2)]);
  await tap(hand, outside);
  await page.waitForTimeout(60);
  const after = await aims();
  const isRefused = await page.evaluate(() => !__game.view.goal && self.buzzes.length === 1);
  expect
    .soft(
      outside[0] > 0 && before && before === after && isRefused,
      'a tap off the map sends nobody, and they stay selected',
    )
    .toBeTruthy();
}

async function flickAndCatch(phone: Phone) {
  const { page, hand } = phone;
  await lookAtTheMiddle(page);
  await flick(phone);
  const glided = await movesWithin(page, 350);
  expect.soft(glided, `a flick keeps the map gliding: ${glided.toFixed(0)}`).toBeGreaterThan(15);
  await page.waitForTimeout(1700);
  expect.soft(await movesWithin(page, 300), 'and it comes to rest').toBeLessThan(0.01);

  await lookAtTheMiddle(page);
  await flick(phone);
  const button = (await page.locator('#t-barracks').boundingBox())!;
  await hand.down([button.x + 30, button.y + 30]);
  await page.waitForTimeout(50);
  expect.soft(await movesWithin(page, 250), 'any touch catches it').toBeLessThan(0.01);
  await hand.up();
  await page.waitForTimeout(100);
  // That touch may have taken a barracks in hand, which goes back.
  await page.evaluate(() => {
    const isInHand = document.querySelector('#t-barracks')!.getAttribute('aria-pressed') === 'true';
    if (isInHand) self.tools.press('#t-barracks');
  });
}

async function holdStillBeforeLettingGo(phone: Phone) {
  await swipe(phone, [16, 0]);
  await phone.page.waitForTimeout(160);
  await phone.hand.up();
  expect.soft(await movesWithin(phone.page, 200), 'stopping first means stopping').toBeLessThan(0.01);
}

// Moves two fingers apart, lifts one of them and goes on with the other.
async function pinchThenDrag({ page, hand, spot }: Phone) {
  const { z: usual } = await cameraNow(page);
  const left = spot(0.35, 0.4);
  const right = spot(0.65, 0.4);
  await hand.touches('touchStart', [left, right]);
  for (let i = 1; i <= 6; i++) {
    await hand.touches('touchMove', [
      [left[0] - i * 6, left[1]],
      [right[0] + i * 6, right[1]],
    ]);
    await page.waitForTimeout(12);
  }
  expect.soft((await cameraNow(page)).z, 'pinch zooms').toBeGreaterThan(usual * 1.1);

  const [x, y] = [left[0] - 36, left[1]];
  await hand.touches('touchEnd', [[x, y]]);
  await page.waitForTimeout(30);
  const before = await cameraNow(page);
  for (let i = 1; i <= 6; i++) {
    await hand.move([x + i * 9, y + i * 5]);
    await page.waitForTimeout(12);
  }
  const dragged = between(before, await cameraNow(page));
  expect.soft(dragged, 'one finger left carries on as a drag').toBeGreaterThan(12);
  await page.waitForTimeout(120);
  await hand.up();
}

// Counts the copies of a part of a picture that are drawn from now on.
function countCopies() {
  const counts = { drawn: 0, pastTheEdge: 0 };
  self.copies = counts;
  const canvas = CanvasRenderingContext2D.prototype;
  // Its call signatures cannot be told apart from outside, so it is taken as a function of whatever comes.
  const draw = canvas.drawImage as (...values: unknown[]) => void;
  canvas.drawImage = function drawAndCount(this: CanvasRenderingContext2D, ...values: unknown[]) {
    if (values.length === 9) {
      const [picture, x, y, width, height] = values as [HTMLCanvasElement, ...number[]];
      const isInside =
        x >= 0 && y >= 0 && x + width <= picture.width + 0.01 && y + height <= picture.height + 0.01;
      counts.drawn += 1;
      if (!isInside) counts.pastTheEdge += 1;
    }
    draw.apply(this, values);
  };
}

// Until the whole map is small. A copy from past the edge of a picture is stretched by some browsers, though not by this one, so this
// looks for the copy itself.
async function pinchOut({ page, hand, picture, spot }: Phone) {
  await page.evaluate(countCopies);
  for (let times = 0; times < 4; times++) {
    await hand.touches('touchStart', [spot(0.1, 0.4), spot(0.9, 0.4)]);
    for (let i = 1; i <= 12; i++) {
      await hand.touches('touchMove', [spot(0.1 + i * 0.025, 0.4), spot(0.9 - i * 0.025, 0.4)]);
      await page.waitForTimeout(16);
    }
    await hand.up();
  }
  const { drawn, pastTheEdge } = await page.evaluate(() => self.copies);
  await picture(page, 'pinch');
  expect
    .soft(
      drawn > 0 && !pastTheEdge,
      `pinching out never stretches the map: ${drawn} copies, ${pastTheEdge} from past the edge`,
    )
    .toBeTruthy();
}

test('the game answers the hand', async ({ open, picture }) => {
  const { page, errors } = await open(PHONE, { fast: false });
  await page.addInitScript(watchThePhone);
  await page.goto('/');
  await page.waitForTimeout(300);
  const { width, height } = page.viewportSize()!;
  const hand = await handOf(page, 'finger');
  const phone: Phone = {
    page,
    hand,
    picture,
    spot: (across, down) => [width * across, height * down],
  };
  const locksInMenu = await page.evaluate(() => self.wakeLocks.length);
  expect.soft(locksInMenu, 'the menu does not keep the phone awake').toBe(0);

  await startSingleWar(page);
  await page.waitForTimeout(500);
  await test.step('moving the map while the war opens', () => moveTheMapWhileItOpens(phone));
  await leaveForMenu(page);
  await startSingleWar(page);
  await lookedOver(page);
  const lastLock = await page.evaluate(() => self.wakeLocks.at(-1));
  expect.soft(lastLock, 'a war keeps the phone awake').toBe('on');

  await test.step('tapping troops, and tapping nothing', () => tapTroopsAndNothing(phone));
  await test.step('holding to gather, and sending them', () => holdAndSend(phone));
  await test.step('tapping off the map', () => tapOffTheMap(phone));
  await test.step('flicking the map, and catching it', () => flickAndCatch(phone));
  await test.step('holding still before letting go', () => holdStillBeforeLettingGo(phone));
  await test.step('pinching, and going on with one finger', () => pinchThenDrag(phone));
  await test.step('pinching until the whole map is small', () => pinchOut(phone));
  expect.soft(errors, 'no script errors').toEqual([]);
});
