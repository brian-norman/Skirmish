// Watching an online war on several screens at once: does it ever stand still, does everybody see the same one, and who plays.
import type { Page } from '@playwright/test';
import type { PlayerId } from '../../../src/sim/types.ts';
import { expect } from '../../support/game-page.ts';
import { comesTrue, expectSoon } from '../../support/page-play.ts';
import { everywhere, isSameForAll } from './everywhere.ts';

// ---- standing still ----------------------------------------------------------

export interface Stillness {
  // The longest time for which the war stood still, in ms, not counting mornings.
  longest: number;
  timer: number;
}

// In the page. Looks every 40 ms how long the war has stood still, and notes the lines that are shown.
function watchTheWar() {
  clearInterval(self.stillness?.timer);
  self.linesSeen ??= [];
  const lines = self.linesSeen;
  let time = -1;
  let movedAt = performance.now();
  let lookedAt = movedAt;
  const look = () => {
    const now = performance.now();
    const { s } = __game;
    for (const line of document.querySelectorAll('#news p, #netNote:not([hidden])')) {
      if (!lines.includes(line.textContent)) lines.push(line.textContent);
    }
    // The page itself was not running, so that time does not count.
    if (now - lookedAt > 400) movedAt += now - lookedAt;
    lookedAt = now;
    const isMorning = s.players.some(({ ai, alive, offer }) => !ai && alive && offer);
    if (s.t !== time || isMorning) {
      time = s.t;
      movedAt = now;
    } else stillness.longest = Math.max(stillness.longest, now - movedAt);
  };
  const stillness: Stillness = { longest: 0, timer: window.setInterval(look, 40) };
  self.stillness = stillness;
}

// Starts counting afresh.
export const watch = (pages: Page[]) => everywhere(pages, watchTheWar);

export const longestStops = (pages: Page[]) => everywhere(pages, () => self.stillness!.longest);

// Checks that the war has gone on without a stop since the last look, and starts counting afresh.
export async function expectNoStops(pages: Page[], what: string) {
  const stops = (await longestStops(pages)).map(Math.round);
  expect
    .soft(
      stops.every((stop) => stop < 1000),
      `${what} (longest stop ${stops.join(', ')} ms)`,
    )
    .toBeTruthy();
  await watch(pages);
}

// ---- the same war for all ------------------------------------------------------

// Compares the fingerprints of the war that the pages take while so many seconds pass, turn by turn.
export async function expectSameWar(pages: Page[], seconds: number) {
  await everywhere(pages, () => {
    self.fingerprints = {};
    const { mark } = Net.parts.Sim;
    const markAndNote: typeof mark = (s) => {
      const fingerprint = mark(s);
      self.fingerprints[Net.debug!.at] = fingerprint;
      return fingerprint;
    };
    Net.parts.Sim = { ...Net.parts.Sim, mark: markAndNote };
  });
  await pages[0].waitForTimeout(seconds * 1000);
  const fingerprints = await everywhere(pages, () => self.fingerprints);
  const turns = Object.keys(fingerprints[0])
    .map(Number)
    .filter((turn) => fingerprints.every((taken) => taken[turn] !== undefined));
  const at = await everywhere(pages, () => Net.debug!.at);
  expect
    .soft(
      turns.length > 0 && turns.every((turn) => isSameForAll(fingerprints.map((taken) => taken[turn]))),
      `identical on every screen for ${turns.length} checks (turns ${at.join('/')})`,
    )
    .toBeTruthy();
}

// ---- who plays -----------------------------------------------------------------

// In the page. Keeps ordering, building and choosing for the colour of whoever plays there.
function playByChance(every: number) {
  clearInterval(self.standIn);
  const act = () => {
    const { s, me } = __game;
    const player = s.players[me];
    if (Net.phase !== 'play' || player.ai) return;
    if (player.offer) {
      document.querySelector<HTMLElement>('#cards button:last-child')?.click();
      return;
    }
    const home = s.structs.find(({ o }) => o === me);
    if (!home) return;
    const goal = s.structs[Math.floor(Math.random() * s.structs.length)];
    const some = s.troops.filter(({ o }) => o === me && Math.random() < 0.6);
    const who = Math.random() < 0.3 ? '*' : Sim.pack(some.map(({ id }) => id));
    Net.send(['go', goal.x, goal.y, who]);
    const angle = Math.random() * 6.3;
    const distance = 180 + Math.random() * 90;
    const x = home.x + Math.cos(angle) * distance;
    const y = home.y + Math.sin(angle) * distance;
    if (player.inv.barracks) Net.send(['put', 'barracks', x, y]);
    if (player.inv.wall) Net.send(['wall', [[x, y, x + 40, y]]]);
  };
  self.standIn = window.setInterval(act, every);
}

// Has every page play by itself from now on, with an order each `every` ms.
export const letThemPlay = (pages: Page[], every = 600) => everywhere(pages, playByChance, every);

export const stopPlaying = (pages: Page[]) => everywhere(pages, () => clearInterval(self.standIn));

// Waits until the computer plays for somebody, as this page sees it, and ends the test if it never does.
export const expectComputerPlays = (page: Page, seat: PlayerId, timeout: number) =>
  expectSoon(page, `the computer plays for seat ${seat}`, (away) => __game.s.players[away].ai, seat, {
    timeout,
  });

// Checks that whoever sits there is back in the war and in command, on every screen, and has them play on.
export async function expectBack(pages: Page[], seat: PlayerId) {
  const began = Date.now();
  const isBack = (back: PlayerId) => {
    const isShown = (id: string) => !document.getElementById(id)!.hidden;
    const war = Net.debug;
    if (Net.phase !== 'play' || !war || war.back || war.gone.has(back)) return false;
    return !__game.s.players[back].ai && !isShown('away') && !isShown('friends');
  };
  const areBack = await Promise.all(pages.map((page) => comesTrue(page, isBack, seat, { timeout: 30000 })));
  const took = ((Date.now() - began) / 1000).toFixed(1);
  expect(areBack.every(Boolean), `seat ${seat} is theirs again after ${took} s`).toBeTruthy();
  await letThemPlay([pages[seat]]);
}
