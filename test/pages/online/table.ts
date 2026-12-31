// What the online cases have in common: people who open the game, sit down in a room, and play. `tableAt` seats them at a server.
import type { Browser, BrowserContext, Page, ViewportSize } from '@playwright/test';
import { test as base, expect, type Picture } from '../../support/game-page.ts';
import { installPageTools } from '../../support/page-tools.ts';
import { startWorker } from '../../support/worker.ts';
import { everywhere, expectEverywhere } from './everywhere.ts';
import type { PhoneNetwork, Rooms } from './room.ts';

const FRAMES_PER_SECOND = 15;
export const PHONE_SIZE: ViewportSize = { width: 390, height: 664 };
const USUAL_SIZE: ViewportSize = { width: 760, height: 640 };

// In the page. Draws only so many frames a second, since drawing is most of the work here and nobody is watching. The war itself keeps
// time by the clock, so it goes at its usual pace.
function drawSlowly(framesPerSecond: number) {
  const nextFrame = requestAnimationFrame.bind(self);
  let last = 0;
  self.requestAnimationFrame = (callback) => {
    const wait = (time: number) => {
      if (time !== last && time - last < 1000 / framesPerSecond - 4) {
        nextFrame(wait);
        return;
      }
      last = time;
      callback(time);
    };
    return nextFrame(wait);
  };
}

// In the page, before the game reads its settings.
function turnOffSound() {
  if (location.protocol === 'about:' || localStorage.getItem('skirmish.prefs')) return;
  localStorage.setItem('skirmish.prefs', '{"sound":false}');
}

interface Setting {
  browser: Browser;
  // The address of the game.
  home: string;
  // What room.ts made of the server, or null for a real one, whose network cannot be made to fail.
  rooms: Rooms | null;
  picture: Picture;
}

// Several people at one server, each with a browser of their own.
export class Table {
  readonly rooms: Rooms | null;
  readonly picture: Picture;
  readonly contexts: BrowserContext[] = [];
  // The errors of all pages.
  readonly errors: string[] = [];
  // The copies of the war are made to differ, so it is no error that they do.
  mayDrift = false;
  private readonly browser: Browser;
  private readonly home: string;
  private readonly networks = new Map<Page, PhoneNetwork>();

  constructor({ browser, home, rooms, picture }: Setting) {
    this.browser = browser;
    this.home = home;
    this.rooms = rooms;
    this.picture = picture;
  }

  // Somebody opens the game and says what they are called.
  async person(name: string, size?: ViewportSize): Promise<Page> {
    const context = await this.browser.newContext({ viewport: USUAL_SIZE });
    this.contexts.push(context);
    await context.addInitScript(installPageTools);
    const page = await context.newPage();
    await page.addInitScript(drawSlowly, FRAMES_PER_SECOND);
    // One page with music is enough to hear whether it goes wrong.
    if (this.contexts.length > 1) await page.addInitScript(turnOffSound);
    if (this.rooms) this.networks.set(page, await this.rooms.link(page));
    if (size) await page.setViewportSize(size);
    this.listenForErrors(page, name);
    await page.goto(this.home);
    await page.click('#friendsBtn');
    await page.fill('#frName', name);
    await page.click('#frBack');
    return page;
  }

  people(...names: string[]) {
    return Promise.all(names.map((name) => this.person(name)));
  }

  private listenForErrors(page: Page, name: string) {
    page.on('pageerror', (error) => this.errors.push(`${name} ${error.stack?.slice(0, 300)}`));
    page.on('console', (message) => {
      if (/drifted/.test(message.text()) && !this.mayDrift) this.errors.push(message.text());
    });
  }

  // Another page in the browser of somebody who has one open. It is behind a network of its own.
  async secondPage(page: Page) {
    const second = await page.context().newPage();
    if (this.rooms) this.networks.set(second, await this.rooms.link(second));
    await second.goto(page.url());
    return second;
  }

  networkOf(page: Page): PhoneNetwork {
    const network = this.networks.get(page);
    if (!network) throw new Error('the network of a real server cannot be made to fail');
    return network;
  }

  // Closes the page and opens the game again. Their seat is still theirs.
  async leave(page: Page) {
    await page.goto('about:blank');
    await page.goto(this.home);
  }

  // Leaves by closing the page, and goes back to where they were.
  async leaveAndComeBack(page: Page) {
    await this.leave(page);
    await comeBack(page);
  }

  // The first of them opens a room with so many computers, the others come in, and the war begins.
  async beginWar(pages: Page[], computers: number) {
    const [host, ...guests] = pages;
    const code = await openRoom(host);
    for (const guest of guests) await enterRoom(guest, code);
    await untilSeated(host, pages.length);
    await host.check(`#frBot-${computers}`);
    await host.waitForTimeout(150);
    await host.click('#frStart');
    await expectStarted(pages);
  }
}

// ---- rooms ---------------------------------------------------------------------

export async function openRoom(host: Page) {
  await host.click('#friendsBtn');
  await host.click('#frHost:not([disabled])');
  await untilInRoom(host);
  return (await host.textContent('#frShown'))!;
}

export const untilInRoom = (page: Page, timeout?: number) =>
  page.waitForSelector('#frRoom:not([hidden])', { timeout });

export const untilServerAnswers = (page: Page, timeout?: number) =>
  page.waitForFunction(() => Net.status === 'ready', null, { timeout });

// Fills in a code and asks to come in.
export async function knock(page: Page, code: string) {
  await untilServerAnswers(page);
  await page.fill('#frCode', code);
  await page.click('#frGo');
}

export async function enterRoom(page: Page, code: string) {
  if (await page.isVisible('#friendsBtn')) await page.click('#friendsBtn');
  await knock(page, code);
  await untilInRoom(page, 9000);
}

// Back to the room or the war they were in.
export const comeBack = (page: Page) => page.click('#rejoin');

export const untilSeated = (page: Page, people: number, timeout?: number) =>
  page.waitForFunction((n) => Net.view?.seats.length === n, people, { timeout });

export const expectStarted = (pages: Page[]) =>
  expectEverywhere(
    pages,
    'the war begins for everyone',
    () => Net.phase === 'play' && __game.s.t > 1,
    undefined,
    12000,
  );

// Pulls the plug of a page, or puts it back. Works with a real server too.
export const cutOff = (page: Page) => page.evaluate(() => Relay.cut(true));
export const reconnect = (page: Page) => page.evaluate(() => Relay.cut(false));

export const latestTurn = async (pages: Page[]) =>
  Math.max(...(await everywhere(pages, () => Net.debug!.recv)));

// ---- the test --------------------------------------------------------------------

// How each page stood when a case broke off.
async function whereTheyWere(contexts: BrowserContext[]) {
  const lines: string[] = [];
  for (const page of contexts.flatMap((context) => context.pages())) {
    const line = page.evaluate(() => {
      const war = Net.debug;
      if (!war) return JSON.stringify([Net.phase]);
      const { seat, live, recv, at, gone, back, eras, q } = war;
      const state = { seat, live, recv, at, gone: [...gone], back, eras, q: q.length, away: Net.away };
      return JSON.stringify([Net.phase, state]);
    });
    lines.push(await line.catch(String));
  }
  return lines.join('\n');
}

interface OnlineFixtures {
  // Seats people at a server, given its address and what room.ts made of it, or null for a real one.
  tableAt: (home: string, rooms: Rooms | null) => Table;
}

interface OnlineWorkerFixtures {
  // The address of the real Worker, without a slash at the end. Shared across a worker's tests to avoid restarting Wrangler every time.
  relay: string;
}

export const test = base.extend<OnlineFixtures, OnlineWorkerFixtures>({
  relay: [
    // oxlint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const worker = await startWorker();
      await use(worker.site);
      await worker.stop();
    },
    { scope: 'worker' },
  ],
  tableAt: async ({ browser, picture }, use, testInfo) => {
    const tables: Table[] = [];
    await use((home, rooms) => {
      const table = new Table({ browser, home, rooms, picture });
      tables.push(table);
      return table;
    });
    for (const { contexts, errors } of tables) {
      if (testInfo.errors.length) await testInfo.attach('pages', { body: await whereTheyWere(contexts) });
      expect.soft(errors, 'no script errors').toEqual([]);
      for (const context of contexts) await context.close();
    }
  },
});
