// The campaign in a real browser: the story from the first mission to the last, saving, winning, losing. Each mission is brought to
// within moments of its end by hand. Its stages are in campaign/.
// Whether the missions can be won by playing is test/wars/missions.test.ts.
import type { BrowserContextOptions, Page } from '@playwright/test';
import type { State } from '../../src/sim/types.ts';
import { DESK, PHONE, expect, test, type TestFixtures } from '../support/game-page.ts';
import { playMission } from './campaign/mission.ts';
import { expectCostumes, expectStoryFits } from './campaign/story.ts';
import { isWithinReach, untilTheEnd, type Visit } from './campaign/visit.ts';

const { step } = test;

// Missions as a page of long ago may have left them: with something in them that is no more.
interface Leftover {
  what: string;
  part: 'mission' | 'mind' | 'building';
}
const LEFTOVERS: Leftover[] = [
  { what: "s.mission.id = 'hoard'", part: 'mission' },
  { what: "s.players[1].mind = 'nobody'", part: 'mind' },
  { what: "s.structs[0].k = 'nothing'", part: 'building' },
];

// In the page. Saves a mission of which one part has a name that nobody knows any more.
function leaveBehind(part: Leftover['part']) {
  // As it may stand in a save: names are only text there.
  type Saved = Omit<State, 'mission' | 'structs'> & { mission: { id: string }; structs: { k: string }[] };
  const s: Saved = Campaign.build('crates');
  if (part === 'mission') s.mission.id = 'hoard';
  if (part === 'mind') s.players[1].mind = 'nobody';
  if (part === 'building') s.structs[0].k = 'nothing';
  localStorage.setItem('skirmish.mission', JSON.stringify({ s, level: 'easy' }));
}

// A war under way, and a campaign war left behind by an older version.
async function comeBackAfterLong(page: Page) {
  await page.goto('/');
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    localStorage.setItem('skirmish.v1', JSON.stringify({ keep: 1, s: { day: 6 } }));
    localStorage.setItem('skirmish.campaign', JSON.stringify({ hoard: { level: 'easy', day: 3 } }));
  });
  for (const { what, part } of LEFTOVERS) {
    await page.evaluate(leaveBehind, part);
    await page.reload();
    await page.waitForTimeout(300);
    expect
      .soft(await page.textContent('#campaignBtn'), `a mission left with ${what} is passed over`)
      .not.toMatch(/Continue/);
  }
}

async function openTheCampaign({ page, picture }: Visit) {
  await page.click('#campaignBtn');
  await page.waitForTimeout(200);
  await picture(page, '1list');
  const button = (await page.textContent('#cpGo')) ?? '';
  expect.soft((await isWithinReach(page, '#cpGo')) && button === 'Start', 'Start is in sight').toBeTruthy();
  const areClosed = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLButtonElement>('#cpList button')].map((stop) => stop.disabled),
  );
  expect
    .soft(areClosed, 'twenty missions, only the first open')
    .toEqual([false, ...Array.from({ length: 19 }, () => true)]);
  expect
    .soft(await page.textContent('#cpNo'), 'it says which chapter this is')
    .toBe('Small favours, 1 of 20');
  const text = (await page.textContent('#campaign')) ?? '';
  expect.soft(text, 'no difficulty to choose').not.toMatch(/Difficulty/);
  const faces = await page.locator('#cpList svg').count();
  const people = await page.locator('#cpCast button').count();
  expect
    .soft(faces === 1 && people === 2 && !/Major|Mason/.test(text), 'nobody ahead is given away')
    .toBeTruthy();
  await page.click('#cpCast button >> nth=0');
  const lore = (await page.textContent('#cpLore')) ?? '';
  expect
    .soft((await page.isVisible('#cpLore')) && /house/.test(lore), 'a face has a word about them')
    .toBeTruthy();
}

async function lookBack({ page, picture }: Visit) {
  const done = await page.locator('#cpList .done').count();
  const people = await page.locator('#cpCast button').count();
  expect.soft(done === 20 && people === 6, 'all of them are done, and all six are met').toBeTruthy();
  await picture(page, 'done');
}

async function playTheFirstAgain(page: Page) {
  await page.click('#cpList button >> nth=0');
  await page.click('#cpGo');
  await page.waitForTimeout(300);
  const isQuick = await page.evaluate(() => __game.s.players[0].quick);
  expect.soft(isQuick, 'gifts do not go back in time').toBeFalsy();
  const form = () => page.evaluate(() => JSON.parse(localStorage.getItem('skirmish.prefs')!).form);
  const before = await form();
  await page.evaluate(() => {
    __game.s.players[1].opened = 7;
  });
  await untilTheEnd(page);
  expect
    .soft(
      before > 0 && (await form()) === before,
      'winning makes the story harder, and an old mission does not count',
    )
    .toBeTruthy();
}

async function playTheStory({ open, picture }: TestFixtures, device: BrowserContextOptions) {
  const { page, errors } = await open(device);
  const visit: Visit = { page, picture };
  await step('coming back after long', () => comeBackAfterLong(page));
  await step('opening the campaign', () => openTheCampaign(visit));
  await step('the look of every place', () => expectCostumes(page));
  const missions = await page.evaluate(() => Campaign.MISSIONS.map(({ id }) => id));
  for (const [i, id] of missions.entries()) {
    await step(`mission ${i + 1}, ${id}`, () => playMission(visit, id, i + 1, missions[i + 1]));
  }
  await step('looking back on it all', () => lookBack(visit));
  await step('how the story fits together', () => expectStoryFits(page));
  await step('playing the first mission again', () => playTheFirstAgain(page));
  expect.soft(errors, 'no script errors').toEqual([]);
}

test('the whole story, on a desk', ({ open, picture }) => playTheStory({ open, picture }, DESK));
test('the whole story, on a phone', ({ open, picture }) => playTheStory({ open, picture }, PHONE));
