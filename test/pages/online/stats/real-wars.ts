// Real wars in a browser, and what the Worker has stored about each: solo, in the campaign, on a phone and online.
import { devices, type Browser } from '@playwright/test';
import { expect, test } from '../../../support/game-page.ts';
import {
  expectSoon,
  leaveForMenu,
  lookedOver,
  onScreen,
  startSingleWar,
} from '../../../support/page-play.ts';
import { untilInRoom, untilServerAnswers } from '../table.ts';
import { pause, type Servers } from './servers.ts';
import { visit, type OpenGame, type Visitor } from './visitor.ts';

async function lookAround(openGame: OpenGame) {
  const robot = await openGame({ robot: true });
  await startSingleWar(robot.page);
  await pause(500);
  expect.soft(await robot.number(), 'a browser driven by a script is not counted').toBe(null);
  await robot.page.close();
}

async function startAndEnd(visitor: Visitor) {
  const { page } = visitor;
  await pause(300);
  expect.soft(await visitor.number(), 'the menu alone reports nothing').toBe(null);
  await startSingleWar(page);
  await pause(500);
  const started = await visitor.rows();
  const rivals = await page.evaluate(() => __game.s.players.length - 1);
  expect
    .soft(started, 'a solo war is counted when it starts')
    .toMatchObject([{ mode: 'solo', people: 1, rivals, level: expect.any(String), ended: null }]);
  expect.soft(started[0]?.device, 'played with a mouse, it says desktop').toBe('desktop');

  await page.reload();
  await page.click('#resume');
  await visitor.endWar('me');
  await visitor.untilTheEnd();
  expect
    .soft(await visitor.rows(), 'resumed after a reload and won, it is the same war')
    .toMatchObject([{ won: 1, days: 1 }]);

  await page.click('#again');
  await visitor.endWar(1);
  await visitor.untilTheEnd();
  expect
    .soft(await visitor.rows('AND won = 0'), 'playing again is another war, and a loss is a loss')
    .toHaveLength(1);
}

// The page is hidden for a moment, as when somebody looks at a message.
const lookAway = ({ page }: Visitor) =>
  page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    Reflect.deleteProperty(document, 'hidden');
  });

// A war with two dawns in it: what was picked, how everyone stood, and how far somebody got who looked away.
async function playTwoDawns(visitor: Visitor) {
  const { page } = visitor;
  await page.click('#again');
  for (const day of [1, 2]) {
    await page.evaluate((n) => {
      __game.s.t = n * 45 - 0.1;
    }, day);
    await page.click('#cards button');
  }
  await lookAway(visitor);
  await pause(500);
  const unfinished = await visitor.rows('AND ended IS NULL');
  const { map, tempers } = await page.evaluate(() => {
    const { s, me } = __game;
    const others = s.players.filter(({ id }) => id !== me);
    return { map: s.place!.join(), tempers: others.map(({ temper }) => temper).join() };
  });
  const [row] = unfinished;
  const dawns = String(row?.story).split(';');
  expect
    .soft(unfinished, 'looking away says how far they got')
    .toMatchObject([{ foes: row?.rivals, picks: expect.stringMatching(/^[bcws]{4}$/), map, tempers }]);
  expect
    .soft(dawns.map((dawn) => dawn.split(',').length)[1], 'and how everyone stood at the second dawn')
    .toBe(Number(row?.rivals) + 1);
  expect.soft(dawns, 'of two').toHaveLength(2);
  expect.soft(Number(row?.seconds), 'by the clock of the war').toBeGreaterThanOrEqual(90);
  expect.soft(Number(row?.played), 'and by their own').toBeLessThan(60);

  await page.click('#unpause');
  await visitor.endWar('me');
  await visitor.untilTheEnd();
  expect
    .soft(await visitor.rows('AND length(picks) > 0 AND ended IS NOT NULL'), 'and the end replaces it')
    .toMatchObject([{ won: 1, gave: 0, story: expect.stringMatching(/^[^;]+;[^;]+$/) }]);
}

// Every way of leaving a war unfinished, from the first day on.
async function leaveInEveryWay(visitor: Visitor) {
  const { page } = visitor;
  await page.click('#again');
  await lookedOver(page);
  await page.evaluate(() => {
    __game.s.t = 30;
  });
  await pause(300);
  await lookAway(visitor);
  await pause(500);
  const unfinished = await visitor.rows('AND ended IS NULL');
  expect
    .soft(unfinished, 'looking away on the first day is told too')
    .toMatchObject([{ quit: 'hidden', acts: 0, stand: expect.stringMatching(/^\d+\.\d+$/) }]);
  expect.soft(Number(unfinished[0]?.seconds), 'by the clock of the war').toBeGreaterThanOrEqual(30);
  const war = unfinished[0]?.war;

  await page.click('#unpause');
  await page.click('#allBtn');
  const home = await page.evaluate(() => {
    const { x, y } = __game.s.structs.find(({ k, o }) => k === 'base' && o === __game.me)!;
    return [x, y] as [number, number];
  });
  const [x, y] = await onScreen(page, home);
  await page.mouse.click(x + 40, y - 110);
  await pause(300);
  await leaveForMenu(page);
  await pause(500);
  expect
    .soft(await visitor.rows(`AND war = '${war}'`), 'going to the menu says so, with the orders given')
    .toMatchObject([{ quit: 'menu', acts: 1 }]);

  await startSingleWar(page);
  await pause(500);
  expect
    .soft(await visitor.rows('AND ended IS NULL'), 'a new war in its place says so, and is another war')
    .toMatchObject([{ war, quit: 'new' }, { quit: null }]);
  await visitor.endWar('me');
  await visitor.untilTheEnd();
}

// Two rivals fall, and the third takes the base.
async function loseToTheLastRival(visitor: Visitor) {
  const { page } = visitor;
  await page.click('#again');
  await pause(200);
  const last = await page.evaluate(() => {
    const { s, me } = __game;
    self.fall = (who, by) => {
      const base = s.structs.find(({ k, o }) => k === 'base' && o === who)!;
      s.players[who].alive = false;
      s.structs = s.structs.filter((struct) => struct !== base);
      s.troops = s.troops.filter(({ o }) => o !== who);
      s.ev.push({ k: 'out', who, by, x: base.x, y: base.y, gave: false });
    };
    const [rival, ...others] = s.players.filter(({ id }) => id !== me);
    for (const { id } of others) self.fall(id, rival.id);
    return { players: s.players.length, id: rival.id, temper: rival.temper };
  });
  await pause(400);
  await page.evaluate((winner) => {
    self.fall(__game.me, winner);
    __game.s.over = winner;
  }, last.id);
  await visitor.untilTheEnd();
  const rows = await visitor.rows('AND beat IS NOT NULL');
  const { beat, two } = rows[0] ?? {};
  const message = `it says who took the base, and how the last two stood (${beat}, ${two})`;
  expect.soft(rows, message).toMatchObject([{ won: 0, beat: last.temper }]);
  // A war of two never comes down to two.
  if (last.players > 2) expect.soft(two, message).toMatch(/^\d+\.\d+\.\d+$/);
}

async function playAMission(visitor: Visitor) {
  const { page } = visitor;
  await page.click('#toMenu');
  await page.click('#campaignBtn');
  await page.click('#cpGo');
  await pause(500);
  const rows = await visitor.rows("AND mode = 'campaign'");
  const mission = await page.evaluate(() => __game.s.mission!.id);
  expect.soft(rows, 'a mission is counted by name').toMatchObject([{ mission }]);
}

async function playOnOtherDevices(openGame: OpenGame) {
  const checks = [
    ['iPhone 13', 'phone'],
    ['iPhone 13 landscape', 'phone'],
    ['iPad Mini', 'tablet'],
  ] as const;
  await Promise.all(
    checks.map(async ([name, kind]) => {
      const { defaultBrowserType, ...device } = devices[name];
      const visitor = await openGame({ device });
      await startSingleWar(visitor.page);
      await pause(500);
      const [row] = await visitor.rows();
      expect.soft(row?.device, `${name} says ${kind} (${row?.device})`).toBe(kind);
      await visitor.page.close();
    }),
  );
}

// One opens a room, and the other follows the link to it.
async function meetInARoom(site: string, { page: host }: Visitor, { page: guest }: Visitor) {
  await host.click('#friendsBtn');
  await host.fill('#frName', 'Ana');
  await host.click('#frHost:not([disabled])');
  await untilInRoom(host);
  await guest.goto(`${site}/#${await host.textContent('#frShown')}`);
  await guest.reload();
  await untilServerAnswers(guest);
  await guest.fill('#frName', 'Ben');
  await guest.click('#frGo');
  await untilInRoom(guest);
  await host.waitForFunction(() => document.querySelector('#frSeats')!.textContent.includes('Ben'));
}

async function playOnline(site: string, servers: Servers, openGame: OpenGame) {
  const both = [await openGame(), await openGame()];
  const [host, guest] = both;
  await meetInARoom(site, host, guest);
  await host.page.click('#frStart');
  for (const { page } of both) {
    await expectSoon(
      page,
      'the war begins',
      () => Net.phase === 'play' && !document.querySelector<HTMLElement>('#hud')!.hidden,
    );
  }
  await pause(500);
  for (const visitor of both) await visitor.endWar(0);
  for (const visitor of both) await visitor.untilTheEnd();
  for (const visitor of both) await visitor.untilReported();
  const rows = await servers.ask("SELECT * FROM wars WHERE mode = 'online'");
  const wars = new Set(rows.map(({ war }) => war));
  const players = new Set(rows.map(({ player }) => player));
  expect
    .soft(
      { rows: rows.length, wars: wars.size, players: players.size, people: rows.map(({ people }) => people) },
      'two people in a room are two rows of one war',
    )
    .toEqual({ rows: 2, wars: 1, players: 2, people: [2, 2] });
  expect
    .soft(
      rows.filter(({ won }) => won === 1),
      'one of them won',
    )
    .toHaveLength(1);
}

export async function playRealWars(browser: Browser, servers: Servers, site: string) {
  const errors: string[] = [];
  const openGame: OpenGame = (options) => visit({ browser, servers, site, errors }, options);
  await test.step('a browser driven by a script', () => lookAround(openGame));
  const visitor = await openGame();
  await test.step('a war, from start to end', () => startAndEnd(visitor));
  await test.step('two dawns', () => playTwoDawns(visitor));
  await test.step('every way of leaving', () => leaveInEveryWay(visitor));
  await test.step('a war lost to the last rival', () => loseToTheLastRival(visitor));
  await test.step('a mission', () => playAMission(visitor));
  await visitor.page.close();
  await test.step('phones and tablets', () => playOnOtherDevices(openGame));
  await test.step('two people online', () => playOnline(site, servers, openGame));
  expect.soft(errors, 'no page errors').toEqual([]);
}
