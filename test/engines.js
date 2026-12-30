// Does the game that ships play the same wars as its sources do, in every kind of browser? Players online each run their own copy, and
// have to agree to the last bit, so neither the build nor the browser may change how a number comes out.
//   node test/engines.js [chromium] [firefox] [webkit]    left out: Chromium, and the others if they are installed
// (npx playwright install firefox webkit). It plays some of the wars of golden.json in the built page, against the hashes that Node recorded.
import fs from 'node:fs';
import path from 'node:path';
import * as playwright from 'playwright';
import { GOLDEN_FILE, allWars } from './golden.js';
import serve from './serve.js';

// Some of everything: few and many players, each level, teams, and missions with rules of their own.
const WARS = [
  '2 players, hard, seed 902',
  '4 players, normal, seed 904',
  '8 players, hard, seed 908',
  'teams 001122, easy, seed 40',
  'mission siege, form 0',
  'mission hammer, form 1.5',
];
const REPLAY = path.join(import.meta.dirname, 'replay.js');
const WAR_LIMIT = 120000;

const golden = JSON.parse(fs.readFileSync(GOLDEN_FILE, 'utf8'));

function report(good, text) {
  console.log(good ? 'ok  ' : 'FAIL', `engines: ${text}`);
  if (!good) process.exitCode = 1;
}

function chosenBrowsers() {
  const asked = process.argv.slice(2);
  if (asked.length) return asked;
  const others = ['firefox', 'webkit'].filter((name) => fs.existsSync(playwright[name].executablePath()));
  return ['chromium', ...others];
}

// In the page. It has no hash to add to bit by bit, as replay.js wants, so this one keeps the text and hashes it at the end.
async function playInPage(war) {
  const { replay } = await import('/replay.js');
  const written = [];
  const notes = {
    update: (text) => written.push(text),
    copy: () => ({ digest: () => '' }),
    digest: () => written.join(''),
  };
  const { steps, events, hash: text } = replay({ Sim, AI, Campaign }, war, notes);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return { steps, events, hash };
}

async function check(name, address, wars) {
  const browser = await playwright[name].launch();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(WAR_LIMIT);
    await page.route('**/replay.js', (route) =>
      route.fulfill({ path: REPLAY, contentType: 'text/javascript' }),
    );
    await page.goto(address);
    await page.waitForFunction(() => globalThis.__game);
    for (const war of wars) {
      const played = await page.evaluate(playInPage, war);
      const recorded = golden[war.name];
      const same = ['steps', 'events', 'hash'].every((key) => played[key] === recorded[key]);
      const sizes = ({ steps, events }) => `${steps} steps and ${events} events`;
      const outcome = same ? 'exactly as recorded' : `recorded ${sizes(recorded)}`;
      report(same, `${name} ${browser.version()}: ${war.name}: ${sizes(played)}, ${outcome}`);
    }
  } finally {
    await browser.close();
  }
}

const wars = allWars().filter((war) => WARS.includes(war.name));
if (wars.length !== WARS.length) report(false, 'a war in the list is not in golden.json');
const server = await serve();
const address = `http://localhost:${server.address().port}/`;
const checks = chosenBrowsers().map((name) =>
  check(name, address, wars).catch((error) => report(false, `${name}: ${error.message}`)),
);
await Promise.all(checks);
server.close();
