// What people do and see in more than one of the page tests: a hand on the map and the tray, ways through the menus, and waiting for something.
import type { Page } from '@playwright/test';
import type { Piece, Point } from '../../src/sim/types.ts';
import { expect, type Picture } from './game-page.ts';

// ---- a hand ------------------------------------------------------------------

export interface Hand {
  // It is a finger and not a mouse.
  isFinger: boolean;
  // Puts several fingers down at once, or moves or lifts them. Only for a hand that touches.
  touches: (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) => Promise<void>;
  down: (at: Point) => Promise<void>;
  move: (to: Point) => Promise<void>;
  up: () => Promise<void>;
}

async function finger(page: Page): Promise<Hand> {
  const devtools = await page.context().newCDPSession(page);
  const touches: Hand['touches'] = async (type, points) => {
    const touchPoints = points.map(([x, y], id) => ({ x, y, id }));
    await devtools.send('Input.dispatchTouchEvent', { type, touchPoints });
  };
  return {
    isFinger: true,
    touches,
    down: (at) => touches('touchStart', [at]),
    move: (to) => touches('touchMove', [to]),
    up: () => touches('touchEnd', []),
  };
}

function mouse(page: Page): Hand {
  return {
    isFinger: false,
    touches: () => Promise.reject(new Error('a mouse is not a finger')),
    async down([x, y]) {
      await page.mouse.move(x, y);
      await page.mouse.down();
    },
    move: ([x, y]) => page.mouse.move(x, y),
    up: () => page.mouse.up(),
  };
}

// What somebody plays with.
export type HandKind = 'mouse' | 'finger';
// A mouse, or a real finger.
export const handOf = (page: Page, kind: HandKind) =>
  kind === 'finger' ? finger(page) : Promise.resolve(mouse(page));

export async function tap(hand: Hand, at: Point) {
  await hand.down(at);
  await hand.up();
}

// Moves a hand that is down in so many equal steps.
export async function slide(hand: Hand, from: Point, to: Point, steps: number) {
  for (let i = 1; i <= steps; i++) {
    const share = i / steps;
    await hand.move([from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share]);
  }
}

// ---- the tray ----------------------------------------------------------------

// A piece floats above the finger that drags it, so that it can be seen.
export const pieceAbove = (hand: Hand) => (hand.isFinger ? 56 : 0);

export async function middleOf(page: Page, selector: string): Promise<Point> {
  const box = (await page.locator(selector).boundingBox())!;
  return [box.x + box.width / 2, box.y + box.height / 2];
}

export const trayButton = (page: Page, piece: Piece) => middleOf(page, `#t-${piece}`);

// Drags a piece out of the tray to a place on the screen, and lets go of it after `pause` ms there.
export async function dragFromTray(page: Page, hand: Hand, piece: Piece, to: Point, pause: number) {
  const button = await trayButton(page, piece);
  await hand.down(button);
  await hand.move([button[0], button[1] - 40]);
  await hand.move([to[0], to[1] + pieceAbove(hand)]);
  await page.waitForTimeout(pause);
  await hand.up();
}

// ---- the map -----------------------------------------------------------------

// Where on the screen a place on the map is.
export const onScreen = (page: Page, place: Point) =>
  page.evaluate(([x, y]) => self.tools.toScreen(x, y), place);

// Until the look at the whole map is over, the camera moves by itself.
export const lookedOver = (page: Page) => page.waitForFunction(() => !__game.opening);

export const warTime = (page: Page) => page.evaluate(() => __game.s.t);

// Checks that whoever is told to touch the map there can do so.
export async function expectNotCovered(page: Page, what: string, place: Point) {
  const isMap = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'map', place);
  expect.soft(isMap, `${what} is not hidden behind a control`).toBeTruthy();
}

// ---- the menus ---------------------------------------------------------------

export async function startSingleWar(page: Page) {
  await page.click('#soloBtn');
  await page.click('#play');
}

export async function leaveForMenu(page: Page) {
  await page.click('#moreBtn');
  await page.click('#menuBtn');
}

// Is every button of the first screen in sight?
export const inSight = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('#home button:not([hidden])')].every(
      (button) => button.getBoundingClientRect().bottom <= innerHeight,
    ),
  );

// ---- the first war and the practice map ----------------------------------------

// Which step or prompt the card is about.
export const stepOf = (page: Page) =>
  page.evaluate(() => document.querySelector<HTMLElement>('#route')!.dataset.step);

// Where on the screen the card points.
export async function pointedAt(page: Page) {
  const place = await page.evaluate(() => __game.view.marks?.[0]?.at);
  if (!place) throw new Error('the card points at no place');
  return onScreen(page, place);
}

// Does the card keep to three lines?
export const threeLines = (page: Page) =>
  page.evaluate(() => {
    const text = document.querySelector('#lessonText')!;
    return text.getBoundingClientRect().height < 3.2 * parseFloat(getComputedStyle(text).lineHeight);
  });

// Checks what holds for every card, and takes a screenshot of it: `name`, if not the id of its step.
export async function expectShortCard(page: Page, picture: Picture, id: string, name = id) {
  await picture(page, name);
  expect.soft(await threeLines(page), `${id} says it in three lines`).toBeTruthy();
}

// ---- waiting -----------------------------------------------------------------

interface Patience {
  // In ms of real time.
  timeout?: number;
  // How often to look, in ms. Without it, at every frame.
  polling?: number;
}

// Waits for something in the page. False when it does not happen in time, for a soft check.
export const comesTrue = <Arg = void>(
  page: Page,
  condition: (arg: Arg) => unknown,
  arg?: Arg,
  patience?: Patience,
) =>
  // As a function of nothing: what Playwright makes of the type of `arg` is only known where the condition is written.
  page.waitForFunction(condition as () => unknown, arg, patience).then(
    () => true,
    () => false,
  );

// Waits for something without which the rest of the test makes no sense, and ends it there if it does not happen.
export async function expectSoon<Arg = void>(
  page: Page,
  message: string,
  condition: (arg: Arg) => unknown,
  arg?: Arg,
  patience?: Patience,
) {
  expect(await comesTrue(page, condition, arg, patience), message).toBeTruthy();
}

export const endScreen = (page: Page, timeout?: number) =>
  page.waitForSelector('#end:not([hidden])', { timeout });
