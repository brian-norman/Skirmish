// While an update spreads, a browser can be given a page without the files that belong to it, and must sort itself out. And the build
// in tools/build.js must be safe to run at any time, as several copies of wrangler do. node test/mixed.js
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { build } from '../tools/build.js';
import serve from './serve.js';

const ROOT = path.join(import.meta.dirname, '..');
const SOURCES = ['index.html', 'src', 'public'];
// As in index.html: how often the page tries, and a little longer than it waits before each time.
const MOST_TRIES = 6;
const LONGER_THAN_ITS_WAIT = 3000;

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'skirmish-build-'));
const inFolder = (...names) => path.join(folder, ...names);

function ok(text, good) {
  console.log(good ? 'ok  ' : 'FAIL', 'mixed:', text);
  if (!good) process.exitCode = 1;
}

// ---- the build ---------------------------------------------------------------

const filesIn = (dir) =>
  fs
    .readdirSync(dir, { recursive: true })
    .filter((name) => fs.statSync(path.join(dir, name)).isFile())
    .sort();

const contents = (dir) =>
  Object.fromEntries(filesIn(dir).map((name) => [name, fs.readFileSync(path.join(dir, name), 'base64')]));

const sameFiles = (one, two) => JSON.stringify(contents(one)) === JSON.stringify(contents(two));

const pageOf = (dir) => fs.readFileSync(path.join(dir, 'index.html'), 'utf8');

// The script and the stylesheet that a page names.
const namedBy = (page) => ({
  script: page.match(/assets\/[^"]+\.js/)?.[0],
  styles: page.match(/assets\/[^"]+\.css/)?.[0],
});

function copySources(to) {
  for (const name of SOURCES) fs.cpSync(path.join(ROOT, name), path.join(to, name), { recursive: true });
}

// Whether a file was written again shows in these, even if it says the same.
const stamps = (dir) =>
  JSON.stringify(
    filesIn(dir).map((name) => {
      const { ino, mtimeMs } = fs.statSync(path.join(dir, name));
      return [name, ino, mtimeMs];
    }),
  );

// Is there a moment at which the served page names a file that is not there?
function everLacksAFile(dir) {
  const page = pageOf(dir);
  const { script, styles } = namedBy(page);
  const whole = [script, styles].every((name) => fs.existsSync(path.join(dir, name)));
  return !whole && pageOf(dir) === page; // unless the page was changed while we looked
}

async function checkBuild(first, second) {
  await build({ to: first });
  const { script, styles } = namedBy(pageOf(first));
  const pictures = filesIn(path.join(ROOT, 'public'));
  ok(
    'the page names one script and one stylesheet, and both are there',
    [script, styles].every((name) => name && fs.statSync(path.join(first, name)).size > 1000),
  );
  ok(
    'and nothing is lost or added',
    filesIn(first).length === pictures.length + 3 &&
      pictures.every((name) =>
        fs.readFileSync(path.join(first, name)).equals(fs.readFileSync(path.join(ROOT, 'public', name))),
      ),
  );

  const sources = inFolder('sources');
  copySources(sources);
  await build({ root: sources, to: second });
  ok('the same sources give the same files, wherever they are', sameFiles(first, second));

  const before = stamps(second);
  await build({ root: sources, to: second });
  ok('and building them again touches nothing', stamps(second) === before);

  fs.appendFileSync(path.join(sources, 'src', 'main.ts'), '\nglobalThis.changed = 1;\n');
  fs.rmSync(path.join(sources, 'public', 'icon.svg'));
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
  ok('several builds at once never leave a page without its files', !lacking && !everLacksAFile(second));
  ok('a changed script gets a new name', changed.script !== script && changed.styles === styles);
  ok(
    'and what is gone from the game goes from the copy',
    !fs.existsSync(path.join(second, 'icon.svg')) && !fs.existsSync(path.join(second, script)),
  );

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
  ok('a page that could not check its files is never put there', refused && stamps(second) === good);
  ok('no build leaves anything behind', !fs.readdirSync(folder).some((name) => name.endsWith('.tmp')));
}

// ---- the page ----------------------------------------------------------------

const GONE = { status: 404 };
const A_PAGE_INSTEAD = { contentType: 'text/html', body: '<!doctype html><title>Not found</title>' };
const FILES = { script: '**/assets/*.js', styles: '**/assets/*.css' };

async function open(browser) {
  const page = await browser.newPage();
  const seen = { loads: 0 };
  page.on('load', () => seen.loads++);
  return { page, seen };
}

const isStale = (page) => page.evaluate(() => document.documentElement.classList.contains('stale'));

async function waitForLoads(page, seen, loads) {
  for (let i = 0; i < 80 && seen.loads < loads; i++) await page.waitForTimeout(250);
  await page.waitForTimeout(LONGER_THAN_ITS_WAIT); // and not one more
}

// The first two answers for some address are spoilt, as if the update had not reached there yet.
async function settles(browser, address, name, pattern, spoilt) {
  const { page, seen } = await open(browser);
  let asked = 0;
  await page.route(pattern, (route) => (asked++ < 2 ? route.fulfill(spoilt) : route.continue()));
  await page.goto(address);
  ok(`${name} is noticed`, await isStale(page));
  ok(
    `${name}: the player is told, and sees nothing broken`,
    !(await page.isVisible('#menu')) &&
      (await page.evaluate(() => /latest version/.test(getComputedStyle(document.body, '::after').content))),
  );
  await waitForLoads(page, seen, 3);
  ok(
    `${name}: it settles once the files are there`,
    seen.loads === 3 && !(await isStale(page)) && (await page.isVisible('#soloBtn')),
  );
  await page.close();
}

async function loadsOnce(browser, address) {
  const { page, seen } = await open(browser);
  await page.goto(address);
  await page.waitForTimeout(LONGER_THAN_ITS_WAIT);
  ok('a page with its files loads once', seen.loads === 1 && (await page.isVisible('#soloBtn')));
  await page.close();
}

// To save time, this page has already used up all but two of its tries.
async function givesUp(browser, address) {
  const { page, seen } = await open(browser);
  await page.route(FILES.script, (route) => route.fulfill(GONE));
  await page.addInitScript((tries) => {
    if (!sessionStorage.getItem('stale')) sessionStorage.setItem('stale', tries);
  }, MOST_TRIES - 2);
  await page.goto(address);
  await waitForLoads(page, seen, 3);
  ok('a file that never comes does not have the page load for ever', seen.loads === 3);
  await page.close();
}

async function checkPage(older, newer) {
  const server = await serve(newer);
  const address = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const olderPage = { contentType: 'text/html', body: pageOf(older) };
  const cases = [
    settles(browser, address, 'an old page, whose script has gone', address, olderPage),
    settles(browser, address, 'a missing script', FILES.script, GONE),
    settles(browser, address, 'a page in place of the script', FILES.script, A_PAGE_INSTEAD),
    settles(browser, address, 'a missing stylesheet', FILES.styles, GONE),
    settles(browser, address, 'a page in place of the stylesheet', FILES.styles, A_PAGE_INSTEAD),
    loadsOnce(browser, address),
    givesUp(browser, address),
  ];
  for (const result of await Promise.allSettled(cases)) {
    if (result.status === 'rejected') ok(result.reason.message.slice(0, 400), false);
  }
  await browser.close();
  server.close();
}

const first = inFolder('first');
const second = inFolder('second');
await checkBuild(first, second);
await checkPage(first, second);
fs.rmSync(folder, { recursive: true });
