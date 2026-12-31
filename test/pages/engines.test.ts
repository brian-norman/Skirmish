// Does the game that ships play the same wars as its sources do, in every kind of browser? Players online each run their own copy, and
// have to agree to the last bit, so neither the build nor the browser may change how a number comes out. It plays some of the wars of
// golden.json in the built page, against the hashes that Node recorded. Every browser is a project of its own (playwright.config.ts).
import fs from 'node:fs';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { expect, test } from '../support/game-page.ts';
import { allWars, type GoldenWar, type Recording } from '../../tools/lab/golden.ts';
import type { Replay, RunningHash } from '../../tools/lab/replay.ts';
import recorded from '../wars/golden.json' with { type: 'json' };

// Some of everything: few and many players, each level, teams, and missions with rules of their own.
const WARS = [
  '2 players, hard, seed 902',
  '4 players, normal, seed 904',
  '8 players, hard, seed 908',
  'teams 001122, easy, seed 40',
  'mission siege, form 0',
  'mission hammer, form 1.5',
];
const REPLAY = path.join(import.meta.dirname, '../../tools/lab/replay.ts');
const golden: Record<string, Recording> = recorded;

test.skip(
  ({ playwright, browserName }) => !fs.existsSync(playwright[browserName].executablePath()),
  'this browser is not installed: npx playwright install chromium firefox webkit',
);

// In the page. It has no hash to add to bit by bit, as replay.ts wants, so this one keeps the text and hashes it at the end.
async function playInPage(war: GoldenWar) {
  const address = '/replay.js';
  const { replay } = await import(address);
  const written: string[] = [];
  const notes: RunningHash = {
    update: (text) => written.push(text),
    copy: () => ({ digest: () => '' }),
    digest: () => written.join(''),
  };
  const { steps, events, hash: text }: Replay = replay({ Sim, AI, Campaign }, war, notes);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return { steps, events, hash };
}

test('plays the recorded wars to the last bit', async ({ browser, page, site }) => {
  const wars = allWars().filter(({ name }) => WARS.includes(name));
  expect(wars.map(({ name }) => name).toSorted(), 'the wars in the list').toEqual(WARS.toSorted());

  const body = stripTypeScriptTypes(fs.readFileSync(REPLAY, 'utf8'));
  await page.route('**/replay.js', (route) => route.fulfill({ body, contentType: 'text/javascript' }));
  await page.goto(site);
  await page.waitForFunction(() => Boolean(__game));
  for (const war of wars) {
    const { steps, events, hash } = golden[war.name];
    const name = `${browser.browserType().name()} ${browser.version()}: ${war.name}`;
    expect.soft(await page.evaluate(playInPage, war), name).toEqual({ steps, events, hash });
  }
});
