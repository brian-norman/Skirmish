// Can the campaign's missions be won, and lost, and do they get harder? Bots of different skill play each one. For one mission by
// itself, or to try other values of `push`:  node tools/lab/missions.ts
import { beforeAll, expect, test } from 'vitest';
import * as Campaign from '../../src/campaign.ts';
import { playMissions, verdicts } from '../../tools/lab/missions.ts';

let judged: ReturnType<typeof verdicts>;

beforeAll(async () => {
  judged = verdicts(await playMissions());
});

/** Checks all that must hold of a mission, or of the story when it is null. */
function checkVerdicts(mission: string | null) {
  const mine = judged.filter(({ id }) => id === mission);
  expect(mine).not.toEqual([]);
  for (const { good, text } of mine) expect.soft(good, text).toBe(true);
}

const missions = Campaign.MISSIONS.map(({ id }) => id);

test.each(missions)('%s can be won, and not by doing nothing', (id) => checkVerdicts(id));

test('the story gets harder as it goes', () => checkVerdicts(null));
