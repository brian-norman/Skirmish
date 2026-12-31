// The pages that pictures are drawn in: one with the game as it was, and one with the game as it is.
import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import path from 'node:path';
import type { Browser, Page } from '@playwright/test';
import { serve } from '../../../test/support/serve.ts';
import { holdStill } from './in-page/hold-still.ts';
import type * as RedPenModule from './in-page/red-pen.ts';
import type * as StudioModule from './in-page/studio.ts';

declare global {
  interface Window {
    studio: typeof StudioModule;
    redPen: typeof RedPenModule;
  }
}

/** Where the page finds the modules of this folder. */
const ADDRESS = 'lab-pictures/';

export interface OpenGame {
  page: Page;
  stop: () => Promise<void>;
}

/** Fetches the studio, in the page. It is a module, so that it can be in several files. */
async function moveIn(address: string) {
  self.studio = await import(`${address}in-page/studio.ts`);
  self.redPen = await import(`${address}in-page/red-pen.ts`);
}

/** Opens the game that is built in a folder, held still, with a studio in it. */
export async function openGame(browser: Browser, folder: string): Promise<OpenGame> {
  const game = await serve(folder);
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route(
    (url) => !url.href.startsWith(game.url),
    (route) => route.abort(),
  );
  const modules = `${game.url}${ADDRESS}`;
  await page.route(`${modules}**`, (route) => {
    const file = path.join(import.meta.dirname, route.request().url().slice(modules.length));
    const body = stripTypeScriptTypes(fs.readFileSync(file, 'utf8'));
    return route.fulfill({ body, contentType: 'text/javascript' });
  });
  await page.addInitScript(holdStill);
  await page.goto(game.url);
  if (errors.length) throw new Error(`The game does not start: ${errors.join(', ')}`);
  await page.evaluate(moveIn, modules);
  return { page, stop: game.stop };
}
