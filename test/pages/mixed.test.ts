// While an update spreads, a browser can be given a page without the files that belong to it, and must sort itself out. And the build
// in tools/build.js must be safe to run at any time, as several copies of wrangler do.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Browser, Page, Route } from '@playwright/test';
import { build } from '../../tools/build.ts';
import { expect, test as base } from '../support/game-page.ts';
import { serve } from '../support/serve.ts';

const ROOT = path.join(import.meta.dirname, '../..');
const SOURCES = ['index.html', 'src', 'public'];
// As in index.html: how often the page tries, and a little longer than it waits before each time.
const MOST_TRIES = 6;
const LONGER_THAN_ITS_WAIT = 3000;

// ---- the build ---------------------------------------------------------------

const filesIn = (dir: string) =>
  fs
    .readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((name) => fs.statSync(path.join(dir, name)).isFile())
    .sort();

const contents = (dir: string) =>
  Object.fromEntries(filesIn(dir).map((name) => [name, fs.readFileSync(path.join(dir, name), 'base64')]));

const sameFiles = (one: string, two: string) =>
  JSON.stringify(contents(one)) === JSON.stringify(contents(two));

const pageOf = (dir: string) => fs.readFileSync(path.join(dir, 'index.html'), 'utf8');

// The script and the stylesheet that a page names.
const namedBy = (page: string) => ({
  script: page.match(/assets\/[^"]+\.js/)?.[0] ?? 'no script',
  styles: page.match(/assets\/[^"]+\.css/)?.[0] ?? 'no stylesheet',
});

function copySources(to: string) {
  for (const name of SOURCES) fs.cpSync(path.join(ROOT, name), path.join(to, name), { recursive: true });
}

// Whether a file was written again shows in these, even if it says the same.
const stamps = (dir: string) =>
  JSON.stringify(
    filesIn(dir).map((name) => {
      const { ino, mtimeMs } = fs.statSync(path.join(dir, name));
      return [name, ino, mtimeMs];
    }),
  );

// Is there a moment at which the served page names a file that is not there?
function everLacksAFile(dir: string) {
  const page = pageOf(dir);
  const { script, styles } = namedBy(page);
  const whole = [script, styles].every((name) => fs.existsSync(path.join(dir, name)));
  return !whole && pageOf(dir) === page; // unless the page was changed while we looked
}

// A change to the game: another script, and one picture less.
function changeSources(sources: string) {
  fs.appendFileSync(path.join(sources, 'src', 'main.ts'), '\nglobalThis.changed = 1;\n');
  fs.rmSync(path.join(sources, 'public', 'icon.svg'));
}

interface Versions {
  // Two builds of the game, one after the other, as when an update goes live.
  older: string;
  newer: string;
}

const temporaryFolder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'skirmish-build-'));

const test = base.extend<object, { versions: Versions }>({
  versions: [
    // oxlint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const folder = temporaryFolder();
      const [older, newer, sources] = ['older', 'newer', 'sources'].map((name) => path.join(folder, name));
      copySources(sources);
      await build({ root: sources, to: older });
      changeSources(sources);
      await build({ root: sources, to: newer });
      await use({ older, newer });
      fs.rmSync(folder, { recursive: true });
    },
    { scope: 'worker' },
  ],
});

// oxlint-disable-next-line no-empty-pattern
test('the build', async ({}, testInfo) => {
  const folder = testInfo.outputPath('build');
  const [first, second, sources] = ['first', 'second', 'sources'].map((name) => path.join(folder, name));
  fs.mkdirSync(folder);
  await build({ to: first });
  const { script, styles } = namedBy(pageOf(first));
  const pictures = filesIn(path.join(ROOT, 'public'));
  expect
    .soft(
      [script, styles].every((name) => name && fs.statSync(path.join(first, name)).size > 1000),
      'the page names one script and one stylesheet, and both are there',
    )
    .toBeTruthy();
  expect
    .soft(
      filesIn(first).length === pictures.length + 3 &&
        pictures.every((name) =>
          fs.readFileSync(path.join(first, name)).equals(fs.readFileSync(path.join(ROOT, 'public', name))),
        ),
      'and nothing is lost or added',
    )
    .toBeTruthy();

  copySources(sources);
  await build({ root: sources, to: second });
  expect
    .soft(sameFiles(first, second), 'the same sources give the same files, wherever they are')
    .toBeTruthy();

  const before = stamps(second);
  await build({ root: sources, to: second });
  expect.soft(stamps(second), 'and building them again touches nothing').toBe(before);

  changeSources(sources);
  const builds = Array.from({ length: 4 }, () => build({ root: sources, to: second }));
  let building = true;
  let lacking = false;
  const watching = (async () => {
    while (building) {
      lacking ||= everLacksAFile(second);
      await new Promise((resolve) => setImmediate(resolve));
    }
  })();
  await Promise.all(builds);
  building = false;
  await watching;
  const changed = namedBy(pageOf(second));
  expect
    .soft(!lacking && !everLacksAFile(second), 'several builds at once never leave a page without its files')
    .toBeTruthy();
  expect
    .soft(changed.script !== script && changed.styles === styles, 'a changed script gets a new name')
    .toBeTruthy();
  expect
    .soft(
      !fs.existsSync(path.join(second, 'icon.svg')) && !fs.existsSync(path.join(second, script)),
      'and what is gone from the game goes from the copy',
    )
    .toBeTruthy();

  const good = stamps(second);
  const page = path.join(sources, 'index.html');
  fs.writeFileSync(
    page,
    fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace('id="freshness"', ''),
  );
  const refused = await build({ root: sources, to: second }).then(
    () => false,
    () => true,
  );
  expect
    .soft(refused && stamps(second) === good, 'a page that could not check its files is never put there')
    .toBeTruthy();
  expect
    .soft(
      fs.readdirSync(folder).some((name) => name.endsWith('.tmp')),
      'no build leaves anything behind',
    )
    .toBeFalsy();
  fs.rmSync(folder, { recursive: true });
});

// ---- the page ----------------------------------------------------------------

const GONE = { status: 404 };
const A_PAGE_INSTEAD = { contentType: 'text/html', body: '<!doctype html><title>Not found</title>' };
const FILES = { script: '**/assets/*.js', styles: '**/assets/*.css' };

type Answer = Parameters<Route['fulfill']>[0];

async function open(browser: Browser) {
  const page = await browser.newPage();
  const seen = { loads: 0 };
  page.on('load', () => (seen.loads += 1));
  return { page, seen };
}

const isStale = (page: Page) => page.evaluate(() => document.documentElement.classList.contains('stale'));

async function waitForLoads(page: Page, seen: { loads: number }, loads: number) {
  for (let i = 0; i < 80 && seen.loads < loads; i++) await page.waitForTimeout(250);
  await page.waitForTimeout(LONGER_THAN_ITS_WAIT); // and not one more
}

// The first two answers for some address are spoilt, as if the update had not reached there yet.
interface Spoilt {
  name: string;
  // Left out, it is the page itself.
  files?: string;
  answer: (versions: Versions) => Answer;
}
const spoilt: Spoilt[] = [
  {
    name: 'an old page, whose script has gone',
    answer: ({ older }) => ({ contentType: 'text/html', body: pageOf(older) }),
  },
  { name: 'a missing script', files: FILES.script, answer: () => GONE },
  { name: 'a page in place of the script', files: FILES.script, answer: () => A_PAGE_INSTEAD },
  { name: 'a missing stylesheet', files: FILES.styles, answer: () => GONE },
  { name: 'a page in place of the stylesheet', files: FILES.styles, answer: () => A_PAGE_INSTEAD },
];

const testNewer = test.extend<{ address: string }>({
  address: async ({ versions }, use) => {
    const served = await serve(versions.newer);
    await use(served.url);
    await served.stop();
  },
});

for (const { name, files, answer } of spoilt) {
  testNewer(name, async ({ browser, versions, address }) => {
    const { page, seen } = await open(browser);
    let asked = 0;
    await page.route(files ?? address, (route) => {
      asked += 1;
      return asked <= 2 ? route.fulfill(answer(versions)) : route.continue();
    });
    await page.goto(address);
    expect.soft(await isStale(page), 'it is noticed').toBe(true);
    const told = await page.evaluate(() => getComputedStyle(document.body, '::after').content);
    expect.soft(told, 'the player is told').toMatch(/latest version/);
    expect.soft(await page.isVisible('#menu'), 'and sees nothing broken').toBe(false);
    await waitForLoads(page, seen, 3);
    expect.soft(seen.loads, 'it settles once the files are there').toBe(3);
    expect.soft(await isStale(page), 'and is up to date').toBe(false);
    expect.soft(await page.isVisible('#soloBtn'), 'and shows the menu').toBe(true);
    await page.close();
  });
}

testNewer('a page with its files loads once', async ({ browser, address }) => {
  const { page, seen } = await open(browser);
  await page.goto(address);
  await page.waitForTimeout(LONGER_THAN_ITS_WAIT);
  expect.soft(seen.loads, 'it loads once').toBe(1);
  expect.soft(await page.isVisible('#soloBtn'), 'and shows the menu').toBe(true);
  await page.close();
});

// To save time, this page has already used up all but two of its tries.
testNewer('a file that never comes does not have the page load for ever', async ({ browser, address }) => {
  const { page, seen } = await open(browser);
  await page.route(FILES.script, (route) => route.fulfill(GONE));
  await page.addInitScript((tries) => {
    if (!sessionStorage.getItem('stale')) sessionStorage.setItem('stale', String(tries));
  }, MOST_TRIES - 2);
  await page.goto(address);
  await waitForLoads(page, seen, 3);
  expect(seen.loads).toBe(3);
  await page.close();
});
