// Somebody who plays in a browser of their own, and the rows that the Worker stored about them.
import type { Browser, BrowserContextOptions, Page, Request } from '@playwright/test';
import type { PlayerId } from '../../../../src/sim/types.ts';
import { endScreen } from '../../../support/page-play.ts';
import { installPageTools } from '../../../support/page-tools.ts';
import { pause, type Servers } from './servers.ts';

const DESKTOP: BrowserContextOptions = { viewport: { width: 760, height: 640 } };

export class Visitor {
  readonly page: Page;
  private readonly servers: Servers;
  private readonly underway = new Set<Request>();
  // A report has set out since the last look.
  private hasReported = false;

  constructor(page: Page, servers: Servers) {
    this.page = page;
    this.servers = servers;
    page.on('request', (request) => {
      if (!request.url().endsWith('/stat')) return;
      this.underway.add(request);
      this.hasReported = true;
    });
    page.on('requestfinished', (request) => this.underway.delete(request));
    page.on('requestfailed', (request) => this.underway.delete(request));
  }

  // Waits until a report has set out since the last look, and all of them have arrived.
  async untilReported() {
    for (let i = 0; (!this.hasReported || this.underway.size) && i < 200; i++) await pause(50);
    this.hasReported = false;
  }

  // Under which number their browser reports. Null while it has not reported anything.
  number() {
    return this.page.evaluate(() => localStorage.getItem('skirmish.player'));
  }

  // The rows about them, once the latest report is there. `and`: more conditions, in SQL.
  async rows(and = '') {
    await this.untilReported();
    return this.servers.ask(
      `SELECT * FROM wars WHERE player = '${await this.number()}' ${and} ORDER BY started`,
    );
  }

  // Ends the war on the screen.
  async endWar(winner: PlayerId | 'me') {
    await this.page.evaluate((who) => {
      __game.s.over = who === 'me' ? __game.me : who;
    }, winner);
  }

  async untilTheEnd() {
    await endScreen(this.page);
    await pause(500);
  }
}

interface Visit {
  browser: Browser;
  servers: Servers;
  site: string;
  // Where the errors of the page go.
  errors: string[];
}

// Opens the game. A `robot` is a browser that admits to being driven by a script.
export async function visit(
  { browser, servers, site, errors }: Visit,
  { robot = false, device = DESKTOP }: { robot?: boolean; device?: BrowserContextOptions } = {},
) {
  const context = await browser.newContext(device);
  await context.addInitScript(installPageTools);
  if (!robot) {
    await context.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
    });
  }
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  const visitor = new Visitor(page, servers);
  await page.goto(site);
  return visitor;
}
export type OpenGame = (options?: Parameters<typeof visit>[1]) => Promise<Visitor>;
