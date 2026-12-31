// What does not depend on playing: that the pieces of the story fit together, whichever mission or colour it is.
import type { Page } from '@playwright/test';
import type { MissionId } from '../../../src/campaign/state.ts';
import { expect } from '../../support/game-page.ts';

// A costume, and how many wear it, in the missions whose places have a name of their own.
const COSTUMES: Partial<Record<MissionId, string>> = {
  posts: 'post3',
  tea: 'trolley1',
  stones: 'quarry3',
  honey: 'hive5',
  pantry: 'jar6',
  orchard: 'tent3',
  crowning: 'manor9',
  hammer: 'gate3',
  masterpiece: 'palace1',
};

export async function expectCostumes(page: Page) {
  // By mission, each costume that is worn there and how often.
  const worn = await page.evaluate(() =>
    Object.fromEntries(
      Campaign.MISSIONS.map(({ id }) => {
        const war = Campaign.build(id);
        const counts: Record<string, number> = {};
        for (const wearer of [...war.structs, ...war.drops]) {
          const costume = Campaign.look(war, wearer);
          if (costume) counts[costume] = (counts[costume] ?? 0) + 1;
        }
        return [id, counts];
      }),
    ),
  );
  const areAllWorn = Object.entries(COSTUMES).every(([id, costume]) =>
    Object.entries(worn[id]).some((entry) => entry.join('') === costume),
  );
  expect
    .soft(areAllWorn, `whatever has a name of its own has a look of its own ${JSON.stringify(worn)}`)
    .toBeTruthy();
}

async function expectBanter(page: Page) {
  const unspoken = await page.evaluate(() => {
    const people = Object.keys(Campaign.CAST).sort();
    const pairs = people.flatMap((a, i) => people.slice(i + 1).map((b) => `${a}+${b}`));
    const banter: Partial<Record<string, unknown[]>> = Campaign.BANTER;
    return pairs.filter((pair) => (banter[pair]?.length ?? 0) <= 1);
  });
  expect.soft(unspoken, 'every pair has something to say').toEqual([]);
  const long = await page.evaluate(() =>
    Object.values(Campaign.BANTER)
      .flat(2)
      .map(([, line]) => line)
      .filter((line) => line.split(' ').length > 9),
  );
  expect.soft(long, 'nobody goes on for long').toEqual([]);
}

async function expectOneNewFaceAtATime(page: Page) {
  // How many people one knows before each mission.
  const known = await page.evaluate(() =>
    Campaign.MISSIONS.map((_, before) => {
      const won = Campaign.MISSIONS.slice(0, before).map(({ id }) => [id, 1]);
      return Campaign.people(Object.fromEntries(won)).length;
    }),
  );
  const areOneByOne = known.every((n, i) => i === 0 || n - known[i - 1] <= 1);
  expect.soft(areOneByOne && known[8] === 6 && known[7] === 5, 'they are met one at a time').toBeTruthy();
}

async function expectColoursOfTheirOwn(page: Page) {
  const clashes = await page.evaluate(() =>
    [0, 1, 2, 3, 4, 5, 6, 7].flatMap((color) =>
      Campaign.MISSIONS.filter(({ id }) => {
        const worn = Campaign.build(id, { color }).players.map((player) => player.color);
        return new Set(worn).size !== worn.length;
      }).map(({ id }) => `${id} in colour ${color}`),
    ),
  );
  expect.soft(clashes, 'everyone has their own colour, whichever you take').toEqual([]);
}

export async function expectStoryFits(page: Page) {
  await expectBanter(page);
  await expectOneNewFaceAtATime(page);
  await expectColoursOfTheirOwn(page);
}
