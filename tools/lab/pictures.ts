// Does the game still draw exactly the same pictures? node tools/lab/pictures.ts <commit or folder> [part of a scene's name]
// For work on the drawing that must not change it: src/render.ts and what is behind it. Both versions are built and opened in Chromium, given the
// same wars and the same views, and asked for the same frames one after the other. Every pixel must be the same. It ends with an error when one is not, and
// leaves both pictures and one of where they differ in a temporary folder.
//
// What it covers: every shape and climate of country, wars of two, four and eight and in teams, from the first morning to the endgame, day and night,
// light and dark, reduced motion, computer and phone, missions, the practice map with its duel, and everything a player can have in hand. Each scene is several
// frames, because effects build up and tiles of the ground are kept from one to the next. Also what `icon` and `contents` make for the menus.
//
// How it is kept still: the clocks and Math.random of the page are replaced before the game loads, the page never gets a frame or a timer of its own, and every
// frame is asked for here. `performance.now` stands still, or in the scenes marked `slow` goes on a little each time it is asked, so that the ground gets only some of
// its tiles in a frame. A change to how often it is asked will therefore show there, though nothing is wrong.
//
// What it cannot see: anything outside the canvas (src/main/ and style.css), how long a frame takes (frames.ts), other browsers and graphics cards. The words are in the
// computer's own font, as nothing is fetched. The wars are played by each version's own simulation, so when that has changed too, it says so and proves nothing.
//
// Where things are, in pictures/:
//   scenes.ts, wars.ts    what is compared, with the types in kinds.ts
//   pages.ts              opening the two games
//   checking.ts           drawing the same in both
//   difference.ts         comparing pixels
//   in-page/              what runs in the pages: hold-still.ts before the game, studio.ts to draw, and the cameras and extras of the scenes
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { builtGame } from '../../test/support/serve.ts';
import { checkScene, checkSmallPictures, type Pages } from './pictures/checking.ts';
import { openGame } from './pictures/pages.ts';
import { allScenes } from './pictures/scenes.ts';
import { builtAt } from './versions.ts';

/** Prints how something came out. Returns whether anything is wrong with it. */
function tell(name: string, fault: string) {
  console.log(fault ? `DIFFERENT  ${name}: ${fault}` : `identical  ${name}`);
  return Boolean(fault);
}

/** Compares the game at a commit with that of now, in the scenes whose names have `part` in them. */
async function main(ref: string, part = '') {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pictures-'));
  const [before, after] = [await builtAt(ref, folder), await builtGame()];
  const scenes = allScenes().filter(({ name }) => name.includes(part));
  // Without a graphics card, whose drivers need not be exact
  const args = ['--disable-gpu', '--disable-accelerated-2d-canvas'];
  const browser = await chromium.launch({ args });
  const [then, now] = await Promise.all([openGame(browser, before), openGame(browser, after)]);
  const pages: Pages = [then.page, now.page];

  let wrong = Number(tell('small pictures', await checkSmallPictures(pages)));
  for (const scene of scenes) {
    wrong += Number(tell(scene.name, await checkScene(scene, pages, folder)));
  }
  await browser.close();
  await Promise.all([then.stop(), now.stop()]);

  const pictures = scenes.reduce((sum, { frames }) => sum + frames, 0);
  console.log(
    `\n${wrong || 'None'} of ${scenes.length + 1} scenes differ from ${ref}, in ${pictures} frames`,
  );
  for (const name of ['then', 'then.tar', 'dist']) {
    fs.rmSync(path.join(folder, name), { recursive: true, force: true });
  }
  if (!wrong) fs.rmSync(folder, { recursive: true });
  process.exitCode = wrong ? 1 : 0;
}

const [ref, part] = process.argv.slice(2);
if (ref) {
  await main(ref, part);
} else {
  console.log('Compare with what? node tools/lab/pictures.ts <commit or folder> [part of a scene’s name]');
  process.exitCode = 2;
}
