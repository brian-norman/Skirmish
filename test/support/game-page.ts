// What the page tests share: the built game on an address of its own, a browser with the game in it, and a hand to play with.
import {
  test as base,
  devices,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from '@playwright/test';
import { serve } from './serve.ts';
import { warp } from './warp.ts';

export { expect } from '@playwright/test';

export const DESK: BrowserContextOptions = { viewport: { width: 1280, height: 800 } };
// Without its name for a browser, which only a fixture may choose.
const { defaultBrowserType: _, ...iPhone } = devices['iPhone 13'];
export const PHONE: BrowserContextOptions = { ...iPhone, colorScheme: 'light' };
export const NIGHT: BrowserContextOptions = { viewport: { width: 740, height: 700 }, colorScheme: 'dark' };

export interface OpenedPage {
  p: Page;
  ctx: BrowserContext;
  // The errors of its scripts so far.
  errs: string[];
  // Asks the page.
  get: Page['evaluate'];
}

interface OpenOptions {
  // Its time runs faster (warp.ts), unless told not to.
  fast?: boolean;
}

interface TestFixtures {
  // A page with nothing in it yet, and saves of its own: p.goto('/') opens the game.
  open: (options: BrowserContextOptions, more?: OpenOptions) => Promise<OpenedPage>;
  // Takes a screenshot. picture(p, 'menu') is menu.png in the folder of the test, in test-results/.
  picture: (page: Page, name: string) => Promise<void>;
}

interface WorkerFixtures {
  // The address of the built game, with a slash at the end.
  site: string;
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  site: [
    // Playwright reads from the first argument what a fixture needs, so it has to be there even when that is nothing.
    // oxlint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const game = await serve();
      await use(game.url);
      await game.stop();
    },
    { scope: 'worker' },
  ],

  open: async ({ browser, site }, use, testInfo) => {
    const opened: OpenedPage[] = [];
    await use(async (options, { fast = true } = {}) => {
      const ctx = await browser.newContext({ baseURL: site, ...options });
      if (fast) await warp(ctx);
      const page = await ctx.newPage();
      const errs: string[] = [];
      page.on('pageerror', (error) => errs.push(error.message));
      const one: OpenedPage = { ctx, p: page, errs, get: page.evaluate.bind(page) as Page['evaluate'] };
      opened.push(one);
      return one;
    });
    // A test that breaks off never comes to the check that its page had no errors, which are often the reason.
    const errors = opened.flatMap(({ errs }) => errs);
    if (errors.length && testInfo.status !== testInfo.expectedStatus) {
      await testInfo.attach('errors on the page', { body: errors.join('\n') });
    }
    for (const { ctx } of opened) await ctx.close();
  },

  // oxlint-disable-next-line no-empty-pattern
  picture: async ({}, use, testInfo) => {
    await use(async (page, name) => {
      await page.screenshot({ path: testInfo.outputPath(`${name}.png`) });
    });
  },
});

export type Point = [x: number, y: number];

export interface Hand {
  // Puts several fingers down at once, or moves or lifts them. Only for a hand that touches.
  touches: (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) => Promise<void>;
  down: (x: number, y: number) => Promise<void>;
  move: (x: number, y: number) => Promise<void>;
  up: () => Promise<void>;
}

async function finger(page: Page): Promise<Hand> {
  const devtools = await page.context().newCDPSession(page);
  const touches: Hand['touches'] = async (type, points) => {
    const touchPoints = points.map(([x, y], id) => ({ x, y, id }));
    await devtools.send('Input.dispatchTouchEvent', { type, touchPoints });
  };
  return {
    touches,
    down: (x, y) => touches('touchStart', [[x, y]]),
    move: (x, y) => touches('touchMove', [[x, y]]),
    up: () => touches('touchEnd', []),
  };
}

function mouse(page: Page): Hand {
  return {
    touches: () => Promise.reject(new Error('a mouse is not a finger')),
    async down(x, y) {
      await page.mouse.move(x, y);
      await page.mouse.down();
    },
    move: (x, y) => page.mouse.move(x, y),
    up: () => page.mouse.up(),
  };
}

// A mouse, or a real finger.
export const hand = (page: Page, touch = false) => (touch ? finger(page) : Promise.resolve(mouse(page)));

// Where on the screen a place on the map is.
export const onScreen = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([mapX, mapY]): Point => {
      const { cam } = __game;
      return [(mapX - cam.x) * cam.z + innerWidth / 2, (mapY - cam.y) * cam.z + innerHeight / 2];
    },
    [x, y] as const,
  );

// Does the card of the first war or the practice map keep to three lines?
export const threeLines = (page: Page) =>
  page.evaluate(() => {
    const text = document.querySelector('#lessonText')!;
    return text.getBoundingClientRect().height < 3.2 * parseFloat(getComputedStyle(text).lineHeight);
  });

// Is every button of the first screen in sight?
export const inSight = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('#home button:not([hidden])')].every(
      (button) => button.getBoundingClientRect().bottom <= innerHeight,
    ),
  );
