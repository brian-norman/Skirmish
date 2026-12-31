// Draws the same in both pages, and says what is wrong with it.
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import type { Scene, Screen, ScreenName } from './kinds.ts';

const SCREENS: Record<ScreenName, Screen> = {
  computer: { width: 1280, height: 800, dpr: 1 },
  sharp: { width: 1000, height: 700, dpr: 2 },
  phone: { width: 390, height: 844, dpr: 2 },
  oldPhone: { width: 360, height: 640, dpr: 1 },
};

/** The game as it was, and as it is. */
export type Pages = [before: Page, after: Page];

/** Asks both pages the same. */
const inBoth = <Answer>(pages: Pages, ask: (page: Page) => Promise<Answer>): Promise<[Answer, Answer]> =>
  Promise.all([ask(pages[0]), ask(pages[1])]);

/** Writes a picture that an address holds to a file. */
const save = (file: string, address: string) =>
  fs.writeFileSync(file, Buffer.from(address.split(',')[1], 'base64'));

/** Leaves the last picture of both pages in the folder, and one of where they differ. Returns how they do, in words. */
async function keepPictures(pages: Pages, file: string) {
  const [before, after] = await inBoth(pages, (page) => page.evaluate(() => self.studio.picture()));
  const { count, box, picture } = await pages[0].evaluate(
    ([was, now]) => self.redPen.markDifference(was, now),
    [before, after],
  );
  save(`${file}-before.png`, before);
  save(`${file}-after.png`, after);
  save(`${file}-difference.png`, picture);
  const [left, top, right, bottom] = box;
  return `${count} pixels between (${left}, ${top}) and (${right}, ${bottom}), ${file}-*.png`;
}

/** Draws one scene. Returns what is wrong with it, or ''. */
export async function checkScene({ war, screen, ...scene }: Scene, pages: Pages, folder: string) {
  const inPage = { ...scene, ...SCREENS[screen] };
  await inBoth(pages, (page) =>
    page.evaluate(([next, state]) => self.studio.begin(next, state), [inPage, war] as const),
  );
  let first = '';
  let differing = 0;
  for (let i = 0; i < scene.frames; i++) {
    const [was, now] = await inBoth(pages, (page) => page.evaluate(() => self.studio.frame()));
    if (was.war !== now.war) {
      return `the war itself goes differently from frame ${i + 1} on, so nothing is proved`;
    }
    if (was.picture === now.picture) continue;
    differing++;
    if (first) continue;
    const file = path.join(folder, scene.name.replaceAll(/[^a-z0-9.]+/gi, '-'));
    first = `frame ${i + 1}: ${await keepPictures(pages, file)}`;
  }
  return first && `${differing} of ${scene.frames} frames differ, first ${first}`;
}

/** Makes the small pictures of the menus. Returns the names of those that differ, or ''. */
export async function checkSmallPictures(pages: Pages) {
  const [was, now] = await inBoth(pages, (page) => page.evaluate(() => self.studio.smallPictures()));
  return was
    .filter(([, picture], i) => picture !== now[i][1])
    .map(([name]) => name)
    .join(', ');
}
