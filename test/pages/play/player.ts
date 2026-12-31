// Whoever plays the war of play.test.ts, and what more than one of its stages does.
import type { Page } from '@playwright/test';
import type { Point } from '../../../src/sim/types.ts';
import type { Picture } from '../../support/game-page.ts';
import type { Hand } from '../../support/page-play.ts';

export interface Player {
  page: Page;
  hand: Hand;
  picture: Picture;
  // Where on the screen their base was when the opening view had ended.
  base: Point;
  // The errors of the page so far.
  errors: string[];
}

export const howManySelected = (page: Page) => page.evaluate(() => __game.view.sel.size);

export const cameraPlace = (page: Page) =>
  page.evaluate((): Point => {
    const { x, y } = __game.cam;
    return [x, y];
  });

export const lookAtBase = (page: Page) =>
  page.evaluate(() => {
    const [base] = __game.s.structs;
    __game.cam.x = base.x;
    __game.cam.y = base.y;
  });

// Which speed is set: the `data-v` of its button.
export const chosenSpeed = (page: Page) =>
  page.evaluate(() => document.querySelector<HTMLElement>('#speed [aria-pressed=true]')!.dataset.v);
