// The endgame as people see it: the warning, the announcement, the siege crate, siege power and giving up. Between the last two
// players, and with everyone still standing on the last day.
import type { BrowserContextOptions, Page } from '@playwright/test';
import { DESK, NIGHT, PHONE, expect, test, type Picture, type TestFixtures } from '../support/game-page.ts';
import { comesTrue, endScreen, lookedOver, type HandKind } from '../support/page-play.ts';

interface Player {
  page: Page;
  picture: Picture;
  press: (selector: string) => Promise<void>;
}

// Opens the game and a single war in it, and waits for the look at the whole map to be over.
async function beginWar({ page, press }: Player) {
  await page.goto('/');
  await page.waitForTimeout(400);
  await press('#soloBtn');
  await press('#play');
  await page.waitForTimeout(400);
  await lookedOver(page);
}

// Does the news say so, now or soon?
const newsSays = (page: Page, words: string) =>
  comesTrue(page, (text) => self.tools.textOf('#news').includes(text), words, { timeout: 8000 });

const takeFirstCard = ({ press }: Player) => press('#cards button >> nth=0');

// ---- between two -------------------------------------------------------------

// Two players left, late in the war, with nobody else about to spoil the picture.
const leaveTwo = (page: Page) =>
  page.evaluate(() => {
    const { s } = __game;
    for (const player of s.players) {
      player.ai = false;
      player.offer = null;
      if (player.id > 1) player.alive = false;
    }
    s.structs = s.structs.filter(({ o }) => o <= 1);
    s.troops = s.troops.filter(({ o }) => o <= 1);
    s.walls = s.walls.filter(({ o }) => o <= 1);
    s.day = Sim.RULES.final.from;
    s.t = s.day * 45 + 1;
    s.nextDrop = 1e9;
  });

async function announceTheCrate({ page, picture }: Player) {
  expect.soft(await newsSays(page, 'The endgame'), 'the endgame is announced').toBeTruthy();
  await picture(page, '1begins');
  expect.soft(await newsSays(page, 'Siege crate coming'), 'and then the crate').toBeTruthy();
  await page.evaluate(() => {
    const [crate] = __game.s.drops;
    __game.cam.x = crate.x;
    __game.cam.y = crate.y;
  });
  await page.waitForTimeout(900);
  await picture(page, '2marker');
  const isFalling = await page.evaluate(() => {
    const { drops, t } = __game.s;
    return drops[0].k === 'siege' && t < drops[0].at;
  });
  expect.soft(isFalling, 'the marker is on the map').toBeTruthy();
}

async function openTheCrate({ page, picture }: Player) {
  await page.evaluate(() => {
    const { s } = __game;
    const [crate] = s.drops;
    const ours = s.troops.filter(({ o }) => o === 0);
    self.tools.lineUp(ours, crate.x - 28, crate.y + 40, 5, 14);
    s.t = crate.at - 3;
  });
  await page.waitForTimeout(1300);
  await picture(page, '3falling');
  await page.evaluate(() => {
    const [crate] = __game.s.drops;
    __game.s.t = crate.at;
    crate.capBy = 0;
    crate.cap = 0.5;
  });
  await page.waitForTimeout(700);
  await picture(page, '4holding');
  await page.evaluate(() => {
    __game.s.drops[0].cap = 0.99;
  });
  expect.soft(await newsSays(page, 'Siege power'), 'siege power is announced').toBeTruthy();
  await page.waitForTimeout(500);
  await picture(page, '5power');
  const { isMarked, label } = await page.evaluate(() => {
    const me = document.querySelector('#powers .me')!;
    return { isMarked: me.classList.contains('siege'), label: me.getAttribute('aria-label') };
  });
  expect.soft(isMarked && /siege power/.test(label ?? ''), 'and shown beside the player').toBeTruthy();
}

async function seeTheNextMorning(player: Player) {
  const { page, picture } = player;
  await page.evaluate(() => {
    const { s } = __game;
    s.t = (s.day + 1) * 45 - 0.1;
  });
  await page.waitForSelector('#dawn:not([hidden])');
  expect.soft(await page.textContent('#gift'), 'no walls are promised at dawn').toMatch(/no free walls/);
  await picture(page, '6dawn');
  await takeFirstCard(player);
}

async function concede({ page, picture, press }: Player) {
  await press('#moreBtn');
  expect.soft(await page.isVisible('#concede'), 'conceding is offered').toBeTruthy();
  const fits = await page.evaluate(() => {
    const button = document.querySelector('#concede')!.getBoundingClientRect();
    const { left, right, bottom, height } = button;
    return left >= 0 && right <= innerWidth && bottom <= innerHeight && height >= 44;
  });
  expect.soft(fits, 'it fits on the screen').toBeTruthy();

  await press('#concede');
  await page.waitForTimeout(150);
  const isStillOn = await page.evaluate(() => __game.s.over === null);
  const question = (await page.textContent('#concede')) ?? '';
  expect.soft(isStillOn && /again/.test(question), 'one tap only asks').toBeTruthy();
  await picture(page, '7sure');
  await press('#moreBtn');
  await press('#moreBtn');
  expect.soft(await page.textContent('#concede'), 'and closing the menu forgets it').toBe('Concede');

  await press('#concede');
  await press('#concede');
  await endScreen(page);
  await page.waitForTimeout(300);
  const title = await page.textContent('#endTitle');
  const winner = await page.evaluate(() => __game.s.over);
  expect
    .soft(title === 'You conceded' && winner === 1, `two taps end it: ${await page.textContent('#endText')}`)
    .toBeTruthy();
  await picture(page, '8end');
}

async function endgameBetweenTwo(
  { open, picture }: TestFixtures,
  device: BrowserContextOptions,
  kind: HandKind,
) {
  const { page, errors } = await open(device);
  const press = (selector: string) => (kind === 'finger' ? page.tap(selector) : page.click(selector));
  const player: Player = { page, picture, press };
  await beginWar(player);
  await press('#moreBtn');
  expect.soft(await page.isHidden('#concede'), 'nobody can concede at the start').toBeTruthy();
  await press('#moreBtn');
  await leaveTwo(page);
  await test.step('the endgame and its crate are announced', () => announceTheCrate(player));
  await test.step('opening the siege crate', () => openTheCrate(player));
  await test.step('the morning after', () => seeTheNextMorning(player));
  await test.step('conceding', () => concede(player));
  expect.soft(errors, 'no script errors').toEqual([]);
}

// ---- everyone still standing ---------------------------------------------------

// Goes to the morning that is so many days before the latest day the endgame can begin, and says what is promised there.
async function morningBefore(page: Page, days: number) {
  await page.evaluate((left) => {
    const { s } = __game;
    for (const player of s.players) {
      player.ai = false;
      player.offer = null;
    }
    s.nextDrop = 1e9;
    s.day = Sim.RULES.final.late - left;
    s.t = (s.day + 1) * 45 - 1 / 60;
    // The morning and the start of the endgame in one step, as in a real war.
    s.n = Math.ceil(s.n / 30) * 30 + 29;
  }, days);
  await page.waitForSelector('#dawn:not([hidden])');
  return page.textContent('#gift');
}

async function warnBeforehand(player: Player) {
  const { page, picture } = player;
  expect.soft(await morningBefore(page, 3), 'no word of it two days before').not.toMatch(/endgame/);
  await takeFirstCard(player);
  expect
    .soft(await morningBefore(page, 2), 'a warning the morning before')
    .toMatch(/endgame begins tomorrow/);
  await picture(page, '1warned');
  const fits = await page.evaluate(() => {
    const cards = document.querySelector('#cards')!.getBoundingClientRect();
    const gift = document.querySelector('#gift')!.getBoundingClientRect();
    return gift.top >= 0 && cards.bottom <= innerHeight && gift.right <= innerWidth;
  });
  expect.soft(fits, 'it fits on the screen').toBeTruthy();
  await takeFirstCard(player);
  expect.soft(await morningBefore(page, 1), 'and on the day').toMatch(/receive 4 walls.*begins today/);
  await takeFirstCard(player);
}

async function beginWithEveryone({ page, picture }: Player) {
  const begins = await comesTrue(
    page,
    () =>
      self.tools.textOf('#news').includes('The endgame') &&
      __game.s.final !== null &&
      __game.s.players.every(({ alive }) => alive),
    undefined,
    { timeout: 8000 },
  );
  expect.soft(begins, 'it begins with everyone still there').toBeTruthy();
  await picture(page, '2begins');
}

async function concedeAmongMany({ page, picture, press }: Player) {
  await press('#moreBtn');
  await press('#concede');
  await press('#concede');
  await endScreen(page);
  const title = await page.textContent('#endTitle');
  const text = (await page.textContent('#endText')) ?? '';
  const isStillOn = await page.evaluate(() => __game.s.over === null);
  expect
    .soft(
      title === 'You conceded' && /others fight on/.test(text) && isStillOn,
      'giving up leaves the others at war',
    )
    .toBeTruthy();
  await page.waitForTimeout(400);
  await picture(page, '3end');
}

test('with everyone still standing on the last day', async ({ open, picture }) => {
  const { page, errors } = await open(PHONE);
  const player: Player = { page, picture, press: (selector) => page.tap(selector) };
  await beginWar(player);
  await test.step('it is announced the morning before', () => warnBeforehand(player));
  await test.step('it begins', () => beginWithEveryone(player));
  await test.step('conceding', () => concedeAmongMany(player));
  expect.soft(errors, 'no script errors').toEqual([]);
});

test('between two, with a mouse', ({ open, picture }) => endgameBetweenTwo({ open, picture }, DESK, 'mouse'));
test('between two, on a phone', ({ open, picture }) => endgameBetweenTwo({ open, picture }, PHONE, 'finger'));
test('between two, in the dark and with reduced motion', ({ open, picture }) =>
  endgameBetweenTwo({ open, picture }, { ...NIGHT, reducedMotion: 'reduce' }, 'mouse'));
