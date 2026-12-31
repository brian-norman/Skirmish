// What the page tests share: the built game on an address of its own, and a browser with the game in it. The hand that plays is in page-play.ts.
import {
  test as base,
  devices,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from '@playwright/test';
import { installPageTools } from './page-tools.ts';
import { serve } from './serve.ts';
import { warp } from './warp.ts';

export { expect } from '@playwright/test';

export const DESK: BrowserContextOptions = { viewport: { width: 1280, height: 800 } };
// Without its name for a browser, which only a fixture may choose.
const { defaultBrowserType: _, ...iPhone } = devices['iPhone 13'];
export const PHONE: BrowserContextOptions = { ...iPhone, colorScheme: 'light' };
export const NIGHT: BrowserContextOptions = { viewport: { width: 740, height: 700 }, colorScheme: 'dark' };

export interface OpenedPage {
  page: Page;
  // The errors of its scripts so far.
  errors: string[];
}

interface OpenOptions {
  // Its time runs faster (warp.ts), unless told not to.
  fast?: boolean;
}

// Takes a screenshot. picture(page, 'menu') is menu.png in the folder of the test, in test-results/.
export type Picture = (page: Page, name: string) => Promise<void>;

export interface TestFixtures {
  // A page with nothing in it yet, and saves of its own: page.goto('/') opens the game.
  open: (options: BrowserContextOptions, more?: OpenOptions) => Promise<OpenedPage>;
  picture: Picture;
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
    const contexts: BrowserContext[] = [];
    const opened: OpenedPage[] = [];
    await use(async (options, { fast = true } = {}) => {
      const context = await browser.newContext({ baseURL: site, ...options });
      contexts.push(context);
      if (fast) await warp(context);
      await context.addInitScript(installPageTools);
      const page = await context.newPage();
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      opened.push({ page, errors });
      return { page, errors };
    });
    // A test that breaks off never comes to the check that its page had no errors, which are often the reason.
    const errorsOfAll = opened.flatMap(({ errors }) => errors);
    if (errorsOfAll.length && testInfo.status !== testInfo.expectedStatus) {
      await testInfo.attach('errors on the page', { body: errorsOfAll.join('\n') });
    }
    for (const context of contexts) await context.close();
  },

  // oxlint-disable-next-line no-empty-pattern
  picture: async ({}, use, testInfo) => {
    await use(async (page, name) => {
      await page.screenshot({ path: testInfo.outputPath(`${name}.png`) });
    });
  },
});
