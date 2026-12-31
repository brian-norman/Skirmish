// Asking several pages the same thing at once.
import type { Page } from '@playwright/test';
import { expect } from '../../support/game-page.ts';
import { comesTrue } from '../../support/page-play.ts';

// The answer of each page, in their order.
export const everywhere = <Answer, Arg = void>(
  pages: Page[],
  ask: (arg: Arg) => Answer | Promise<Answer>,
  arg?: Arg,
) =>
  // As a function of nothing: what Playwright makes of the type of `arg` is only known where the question is written.
  Promise.all(pages.map((page) => page.evaluate<Answer>(ask as () => Answer | Promise<Answer>, arg)));

// Waits until something is true on every page, and ends the test if it does not come true in time.
export async function expectEverywhere<Arg = void>(
  pages: Page[],
  message: string,
  condition: (arg: Arg) => unknown,
  arg?: Arg,
  timeout?: number,
) {
  const came = await Promise.all(pages.map((page) => comesTrue(page, condition, arg, { timeout })));
  expect(came, message).toEqual(pages.map(() => true));
}

export const isSameForAll = (answers: unknown[]) => answers.every((answer) => answer === answers[0]);
