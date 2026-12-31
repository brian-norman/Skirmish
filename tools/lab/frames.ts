// How long does a frame take in a crowded war? node tools/lab/frames.ts [commit to compare with, e.g. origin/main]
// The real page and its own loop, in two late wars of eight, with the camera still, moving and zooming, by day and at night. Each frame counts until its last pixel
// is drawn. There is no graphics card here, so filling the screen looks dearer than it is on a phone; the worst frame is what people feel as a stutter. Prints, never fails.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';
import { builtGame, serve } from '../../test/support/serve.ts';
import * as Sim from '../../src/sim.ts';
import type { ShapeName } from '../../src/sim/types.ts';
import { measureFrames, type Motion } from './frames/in-page.ts';
import { playWhile } from './playing.ts';
import { builtAt } from './versions.ts';

const FRAMES = 60;
/** The day by which wars are crowded. */
const LATE_DAY = 7;
const VIEWS = {
  phone: { width: 390, height: 844 },
  desktop: { width: 1440, height: 900 },
};
const WARS: { seed: number; shape: ShapeName }[] = [
  { seed: 500, shape: 'island' },
  { seed: 531, shape: 'plains' },
];
/** What the camera does, and at which hour of the war. */
const SCENES: [motion: Motion, hour: number][] = [
  ['still', 8],
  ['still', 20],
  ['pan', 8],
  ['zoom', 8],
  ['pan', 20],
  ['zoom', 20],
];

/** Milliseconds a frame: the usual one, and the worst. */
type Times = [middle: number, worst: number];

/** Late wars, each with how many troops it has. */
function lateWars() {
  return WARS.map((country) => {
    const s = Sim.create({ players: 8, ...country, human: false });
    playWhile(s, () => s.day < LATE_DAY);
    return { json: JSON.stringify(s), troops: s.troops.length };
  });
}

/** Opens the game, and nothing from anywhere else. */
async function openGame(browser: Browser, url: string, viewport: { width: number; height: number }) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
  page.on('pageerror', (error) => console.log('page error:', error.message));
  await page.route(
    (address) => !address.href.startsWith(url),
    (route) => route.abort(),
  );
  await page.goto(url);
  await page.waitForFunction(() => '__game' in self);
  return page;
}

/** How long frames take in one scene: the average of the usual ones in each war, and the worst of all. */
async function timeScene(page: Page, wars: string[], motion: Motion, hour: number): Promise<Times> {
  const times: number[][] = [];
  for (const war of wars) {
    times.push(await page.evaluate(measureFrames, { war, motion, hour, frames: FRAMES }));
  }
  const middles = times.map((sorted) => sorted[FRAMES >> 1]);
  return [
    middles.reduce((sum, time) => sum + time, 0) / middles.length,
    Math.max(...times.map((sorted) => sorted[FRAMES - 1])),
  ];
}

/** The times of every scene in the game that is built in a folder. */
async function timeGame(folder: string, wars: string[]) {
  const game = await serve(folder);
  const browser = await chromium.launch();
  const times = new Map<string, Times>();
  for (const [view, size] of Object.entries(VIEWS)) {
    const page = await openGame(browser, game.url, size);
    for (const [motion, hour] of SCENES) {
      const name = `${view}, ${motion}${hour > 12 ? ', night' : ''}`;
      times.set(name, await timeScene(page, wars, motion, hour));
    }
    await page.close();
  }
  await browser.close();
  await game.stop();
  return times;
}

/** Times as they stand in the table. */
const inColumns = (times: Times) => times.map((time) => time.toFixed(1).padStart(7)).join('');

/** Times every scene, and prints the table. */
async function main(ref: string | undefined) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'frames-'));
  const wars = lateWars();
  const states = wars.map(({ json }) => json);
  const now = await timeGame(await builtGame(), states);
  const before = ref ? await timeGame(await builtAt(ref, temporary), states) : null;

  const troops = wars.map((war) => war.troops).join(' and ');
  console.log(
    `milliseconds a frame, in the middle and at worst, with ${troops} troops${ref ? `, and before (${ref})` : ''}`,
  );
  for (const [name, times] of now) {
    const comparison = before ? `   before ${inColumns(before.get(name)!)}` : ''; // both have every scene
    console.log(`  ${name.padEnd(22)}${inColumns(times)}${comparison}`);
  }
  fs.rmSync(temporary, { recursive: true });
}

await main(process.argv[2]);
