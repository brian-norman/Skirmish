// Brings each mission to within moments of being won, so that the whole story can be played in a minute. All of this runs in the page.
import type { Page } from '@playwright/test';
import type { MissionId } from '../../../src/campaign/state.ts';
import type { Point } from '../../../src/sim/types.ts';

// Everybody of ours beside the base of the foe, which is about to fall.
function takeTheBase() {
  const { s } = __game;
  const base = self.tools.baseOf(1);
  s.troops = s.troops.filter(({ o }) => o === 0);
  self.tools.lineUp(s.troops, base.x + 40, base.y, 4, 9);
  base.capBy = 0;
  base.cap = 0.98;
}

// The buildings at these places are ours.
function ownBuildings(places: Point[]) {
  for (const [x, y] of places) __game.s.structs.find((struct) => struct.x === x && struct.y === y)!.o = 0;
}

function openTheLastCrate() {
  const { s } = __game;
  const [crate] = s.drops;
  s.players[0].opened = 6;
  crate.at = s.t;
  s.troops = s.troops.filter(({ o }) => o === 0);
  self.tools.lineUp(s.troops, crate.x, crate.y, 4, 11);
  crate.capBy = 0;
  crate.cap = 0.9;
}

// Just before the next morning, when so many have passed.
function waitForDawn(day: number) {
  __game.s.day = day;
  __game.s.t = (day + 1) * 45 - 0.4;
}

function bringTheMajorHome() {
  const { s } = __game;
  s.troops = s.troops.filter(({ o }) => o !== 1);
  self.tools.mission('medal').leg = 5;
  for (const troop of s.troops) if (troop.o === 3) self.tools.put(troop, 300, 850);
}

function holdTheHill() {
  const { s } = __game;
  const mission = self.tools.mission('hill');
  s.troops = s.troops.filter(({ o }) => o === 0);
  self.tools.lineUp(s.troops, mission.zone.x, mission.zone.y, 4, 13);
  mission.held = 3.97;
}

function takeFourHives() {
  const hives = __game.s.structs.filter(({ o, k }) => o === 1 && k === 'barracks');
  for (const hive of hives.slice(0, 4)) hive.o = 0;
}

// Only the foe is left of all the others, and has nothing but what is hers.
function beLeftWithTheFoe() {
  const { s } = __game;
  for (const player of s.players.slice(2)) player.alive = false;
  s.structs = s.structs.filter(({ o }) => o < 2);
  s.drops = [];
}

const own = (page: Page, ...places: Point[]) => page.evaluate(ownBuildings, places);
const setOpened = (page: Page, crates: number) =>
  page.evaluate((opened) => {
    __game.s.players[0].opened = opened;
  }, crates);

export const NEARLY_WON: Record<MissionId, (page: Page) => Promise<void>> = {
  crates: (page) => page.evaluate(openTheLastCrate),
  posts: (page) => page.evaluate(waitForDawn, 4),
  tea: (page) =>
    page.evaluate(() => {
      self.tools.mission('tea').leg = 4;
    }),
  stones: (page) =>
    page.evaluate(() => {
      self.tools.mission('stones').stone = 8;
    }),
  parcels: (page) => setOpened(page, 4),
  king: (page) =>
    page.evaluate(() => {
      self.tools.mission('king').worn[0] = 2;
    }),
  mail: (page) => setOpened(page, 5),
  crowning: (page) => own(page, [540, 830], [500, 560], [860, 900], [800, 590], [640, 250], [1210, 700]),
  hammer: (page) => own(page, [1180, 575], [1180, 245], [1180, 905]),
  tower: (page) =>
    page.evaluate(() => {
      self.tools.mission('tower').held = 3;
    }),
  medal: (page) => page.evaluate(bringTheMajorHome),
  hill: (page) => page.evaluate(holdTheHill),
  honey: (page) => page.evaluate(takeFourHives),
  bridge: (page) =>
    page.evaluate(() => {
      for (const struct of __game.s.structs) if (struct.x === 700 || struct.x === 1015) struct.o = 0;
    }),
  siege: (page) => page.evaluate(waitForDawn, 3),
  pantry: (page) =>
    page.evaluate(() => {
      __game.s.drops = [];
    }),
  orchard: (page) =>
    page.evaluate(() => {
      for (const struct of __game.s.structs) if (struct.o === 1) struct.o = 0;
    }),
  parade: (page) =>
    page.evaluate(() => {
      const mission = self.tools.mission('parade');
      mission.sent = 6;
      mission.march = [];
    }),
  masterpiece: (page) => page.evaluate(takeTheBase),
  async friday(page) {
    await page.evaluate(beLeftWithTheFoe);
    await page.evaluate(takeTheBase);
  },
};
