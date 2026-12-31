// One war from the first screen to the last, with real input: the rules, the menu, troops, building, pausing, a morning, saving and
// winning. With a mouse, on a phone, and in a small window in the dark. Its stages are in play/, in the order of this file.
import type { BrowserContextOptions, Page } from '@playwright/test';
import { DESK, NIGHT, PHONE, expect, test, type TestFixtures } from '../support/game-page.ts';
import { handOf, type HandKind } from '../support/page-play.ts';
import { drawWalls, placeBarracks } from './play/building.ts';
import { beginTheWar, chooseInTheMenu, readTheRules, readTheRulesDuringTheWar } from './play/opening.ts';
import { changeTheSpeed, leaveAndComeBack } from './play/pausing.ts';
import type { Player } from './play/player.ts';
import { holdToGather, moveTheMapWithEveryone, playWithKeys, tapToSend } from './play/troops.ts';
import { fightOn, reloadAndResume, takeACard, win } from './play/winning.ts';

const { step } = test;

// What the page complains about in the console counts as an error too, unless it is about the network.
function listenToTheConsole(page: Page, errors: string[]) {
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error' && !/Failed to load|ERR_/.test(text)) errors.push(text);
  });
}

async function playThrough({ open, picture }: TestFixtures, device: BrowserContextOptions, kind: HandKind) {
  const { page, errors } = await open(device);
  listenToTheConsole(page, errors);
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' } }),
  );
  await page.goto('/');
  await page.waitForTimeout(700);
  await picture(page, '1menu');
  await step('reading the rules', () => readTheRules(page, picture));
  await step('choosing in the menu', () => chooseInTheMenu(page, picture));
  await step('the opening view', () => beginTheWar(page, picture));

  const hand = await handOf(page, kind);
  const base = await page.evaluate(() => {
    const { x, y } = __game.s.structs[0];
    return self.tools.toScreen(x, y);
  });
  const player: Player = { page, hand, picture, base, errors };
  await step('reading the rules during the war', () => readTheRulesDuringTheWar(page));
  await step('holding to gather troops', () => holdToGather(player));
  await step('tapping to send them', () => tapToSend(player));
  if (kind === 'mouse') await step('playing with the keys', () => playWithKeys(player));
  await step('moving the map with everyone selected', () => moveTheMapWithEveryone(player));
  await step('dragging a barracks out of the tray', () => placeBarracks(player));
  await step('leaving the page, and coming back', () => leaveAndComeBack(player));
  await step('changing the speed', () => changeTheSpeed(player));
  await step('drawing walls', () => drawWalls(player));
  await step('taking a card in the morning', () => takeACard(player));
  await step('a war well under way', () => fightOn(player));
  await step('reloading the page, and going on', () => reloadAndResume(player));
  await step('winning', () => win(player));

  const audio = await page.evaluate(() => (navigator as { audioSession?: { type: string } }).audioSession);
  expect.soft(audio?.type, 'sound is set to play on a silenced iPhone').toBe('playback');
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  expect.soft(fits, 'no sideways scroll').toBeTruthy();
  expect.soft(errors, 'no script errors').toEqual([]);
}

test('a war with a mouse', ({ open, picture }) => playThrough({ open, picture }, DESK, 'mouse'));
test('a war on a phone', ({ open, picture }) => playThrough({ open, picture }, PHONE, 'finger'));
test('a war in the dark, in a small window', ({ open, picture }) =>
  playThrough({ open, picture }, NIGHT, 'mouse'));
