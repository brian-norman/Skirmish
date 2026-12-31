// The prompts of the first war once the basics are done, each when there is a reason for it. The test gives the reason, and keeps all
// others quiet.
import { expect } from '../../support/game-page.ts';
import { expectNotCovered, expectShortCard, pointedAt } from '../../support/page-play.ts';
import { allow, cardBegins, cardUp, expectCard, letItShow, quiet, type Learner } from './learner.ts';

export async function waveOneAway(learner: Learner) {
  const { page } = learner;
  await quiet(page, 'castle');
  await expectCard(learner, 'castle');
  expect.soft(await page.isHidden('#hint'), 'no other tip talks over the coach').toBeTruthy();
  await letItShow(page);
  await page.click('#lessonSkip');
  await page.waitForTimeout(200);
  expect.soft(await cardUp(page), 'a prompt can be waved away').not.toBe('castle');
}

export async function beRaided(learner: Learner) {
  const { page } = learner;
  await quiet(page, 'raid');
  await page.evaluate(() => {
    const { s } = __game;
    const { x, y } = self.tools.baseOf(0);
    const raiders = s.troops.filter(({ o }) => o === 1).slice(0, 6);
    Sim.order(
      s,
      1,
      raiders.map(({ id }) => id),
      x,
      y,
    );
  });
  await expectCard(learner, 'raid');
  const isInView = await page.evaluate(() => {
    const line = __game.view.marks?.[0]?.line;
    if (!line) return false;
    const foot = document.querySelector('#lesson')!.getBoundingClientRect().top;
    return line.every((end) => {
      const [x, y] = self.tools.toScreen(end[0], end[1]);
      return x > 0 && x < innerWidth && y > 0 && y < foot;
    });
  });
  expect.soft(isInView, 'with the line in view').toBeTruthy();
}

export async function meetACrate(learner: Learner) {
  const { page } = learner;
  await quiet(page, 'crate');
  await page.evaluate(() => {
    __game.s.nextDrop = __game.s.t;
    __game.s.coach!.now = null;
  });
  await expectCard(learner, 'crate');
  if (!(await letItShow(page))) return;
  const [x, y] = await pointedAt(page);
  const { width, height } = page.viewportSize()!;
  expect.soft(x > 0 && x < width && y > 0 && y < height, 'Show me brings it into view').toBeTruthy();
  await expectNotCovered(page, 'the crate', [x, y]);
}

export async function meetASiegeCrate(learner: Learner) {
  const { page, picture } = learner;
  await quiet(page, 'siege');
  await page.evaluate(() => {
    const { s } = __game;
    s.drops = [];
    s.final = s.t;
    s.siegeAt = s.t + 22;
  });
  await expectCard(learner, 'siege');
  expect
    .soft(await page.textContent('#lessonText'), 'and what a siege crate is for')
    .toMatch(/troops, and the power to break walls/);
  await letItShow(page);
  await page.evaluate(() => {
    const crate = __game.s.drops.find(({ k }) => k === 'siege')!;
    Sim.apply(__game.s, 0, ['go', crate.x, crate.y, '*']);
  });
  expect.soft(await cardBegins(page, 'Hold the ring'), 'then to hold its ring').toBeTruthy();
  await expectShortCard(page, picture, 'siege', 'siege2');
}

export async function useSiegePower(learner: Learner) {
  const { page } = learner;
  await allow(page, 'attack');
  await page.evaluate(() => {
    const { s } = __game;
    const base = self.tools.baseOf(0);
    s.troops = s.troops.filter(({ o }, i) => o === 0 || i % 4 === 0);
    s.players[0].siege = s.t + 45;
    s.drops = [];
    Sim.apply(s, 0, ['go', base.x, base.y, '*']);
    for (let i = 0; i < 25; i++) Sim.addTroop(s, 0, base.x + 50, base.y);
    s.coach!.rest = 0;
  });
  await expectCard(learner, 'attack', 12000);
  expect.soft(await page.textContent('#lessonText'), 'and to use its power').toMatch(/^Siege power!/);
  await quiet(page);
  await page.evaluate(() => {
    __game.s.players[0].siege = 0;
  });
}
