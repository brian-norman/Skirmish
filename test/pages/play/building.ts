// A barracks out of the tray, and walls: drawn, put away again, and mixed with sending troops.
import type { Page } from '@playwright/test';
import type { Point } from '../../../src/sim/types.ts';
import { expect } from '../../support/game-page.ts';
import { pieceAbove, slide, tap, trayButton } from '../../support/page-play.ts';
import { cameraPlace, howManySelected, lookAtBase, type Player } from './player.ts';

// ---- a barracks --------------------------------------------------------------

// The first place round the base where a barracks can go, on the screen. Null when there is none in sight.
const roomForBarracks = (page: Page) =>
  page.evaluate((): Point | null => {
    const { s } = __game;
    const [base] = s.structs;
    for (let distance = 60; distance < 330; distance += 12) {
      for (let angle = 0; angle < 6.28; angle += 0.2) {
        const x = base.x + Math.cos(angle) * distance;
        const y = base.y + Math.sin(angle) * distance;
        const [left, top] = self.tools.toScreen(x, y);
        const inSight = left > 40 && left < innerWidth - 40 && top > 150 && top < innerHeight - 220;
        if (inSight && !Sim.blockedAt(s, 0, 'barracks', x, y)) return [left, top];
      }
    }
    return null;
  });

export async function placeBarracks({ page, hand, picture, base }: Player) {
  await lookAtBase(page);
  const spot = await roomForBarracks(page);
  if (!spot) throw new Error('there is no room for a barracks in sight');
  const above = pieceAbove(hand);
  const button = await trayButton(page, 'barracks');
  await hand.down(button);
  await hand.move([button[0], button[1] - 30]);
  await hand.move([base[0], base[1] + above]);
  await page.waitForTimeout(80);
  const refusal = await page.evaluate(() => __game.view.ghost?.why);
  expect.soft(refusal, 'building on the base is refused').toBeTruthy();
  await picture(page, '3blocked');
  await hand.move([spot[0], spot[1] + above]);
  await page.waitForTimeout(60);
  await hand.up();
  const isThere = await page.evaluate(() => __game.s.structs.some(({ k, o }) => k === 'barracks' && o === 0));
  expect.soft(isThere, 'barracks placed by dragging').toBeTruthy();
}

// ---- walls -------------------------------------------------------------------

// The length of the lines that are drawn here: three pieces of 40, and a little more.
const THREE_PIECES = 126;

// Where a line of three pieces to the right can begin, on the screen. Null when there is no room in sight.
const roomForWalls = (page: Page) =>
  page.evaluate((length): Point | null => {
    const { s, cam } = __game;
    const [base] = s.structs;
    // Nearer the edge the map scrolls along.
    const inSight = ([left, top]: Point) =>
      left > 50 && left + 135 * cam.z < innerWidth - 50 && top > 150 && top < innerHeight - 220;
    const isFree = (x: number, y: number) =>
      [0, 40, 80].every((along) => {
        const piece = { x1: x + along, y1: y, x2: x + along + 40, y2: y };
        return !Sim.wallBlockedAt(s, 0, piece);
      });
    // Nearer a wall the line joins it.
    const isApart = (x: number, y: number) =>
      s.walls.every(({ x1, y1, x2, y2 }) =>
        [0, length].every((along) => Sim.segDist(x + along, y, x1, y1, x2, y2) > 50),
      );
    for (let distance = 180; distance < 330; distance += 15) {
      for (let angle = 0; angle < 6.28; angle += 0.15) {
        const x = base.x + Math.cos(angle) * distance;
        const y = base.y + Math.sin(angle) * distance;
        const place = self.tools.toScreen(x, y);
        if (inSight(place) && isFree(x, y) && isApart(x, y)) return place;
      }
    }
    return null;
  }, THREE_PIECES);

// One of our troops in sight, on the screen.
const troopInSight = (page: Page) =>
  page.evaluate(() =>
    __game.s.troops
      .filter(({ o }) => o === 0)
      .map(({ x, y }) => self.tools.toScreen(x, y))
      .find(([x, y]) => x > 50 && x < innerWidth - 50 && y > 150 && y < innerHeight - 220),
  );

// A place on the screen with no troops anywhere near it.
const emptyGround = (page: Page) =>
  page.evaluate((): Point | null => {
    for (let top = 160; top < innerHeight - 230; top += 20) {
      for (let left = 60; left < innerWidth - 60; left += 20) {
        const [x, y] = self.tools.toMap(left, top);
        const isEmpty = __game.s.troops.every((troop) => Math.hypot(troop.x - x, troop.y - y) > 90);
        if (isEmpty) return [left, top];
      }
    }
    return null;
  });

const ourWalls = (page: Page) => page.evaluate(() => __game.s.walls.filter(({ o }) => o === 0).length);
// Are walls in hand?
const inHand = async (page: Page) => (await page.getAttribute('#t-wall', 'aria-pressed')) === 'true';
const letGo = (page: Page) =>
  page.evaluate(() => {
    __game.view.sel = new Set();
  });

async function tapWallsInTray({ page, hand }: Player, button: Point) {
  if (hand.isFinger) await page.touchscreen.tap(...button);
  else await page.mouse.click(...button);
}

// Takes walls in hand, or puts them away.
async function toggleWalls(player: Player, button: Point) {
  await tapWallsInTray(player, button);
  await player.page.waitForTimeout(60);
}

async function drag({ page, hand }: Player, from: Point, to: Point) {
  await hand.down(from);
  await slide(hand, from, to, 8);
  await hand.up();
  await page.waitForTimeout(60);
}

async function tapAndWait({ page, hand }: Player, at: Point) {
  await tap(hand, at);
  await page.waitForTimeout(60);
}

// One line, and the tray lets go, so the next press is for troops again. Returns how many walls we have after that line.
async function drawOneLine(player: Player, button: Point, start: Point) {
  const { page, hand, picture } = player;
  const before = await ourWalls(page);
  const zoom = await page.evaluate(() => __game.cam.z);
  await hand.down(start);
  await slide(hand, start, [start[0] + THREE_PIECES * zoom, start[1]], 10);
  await page.waitForTimeout(60);
  await picture(page, '4walls');
  await hand.up();
  expect.soft(await ourWalls(page), 'walls drawn').toBe(before + 3);
  await page.waitForTimeout(60);
  expect.soft(await inHand(page), 'walls are put away after one line').toBeFalsy();

  const walls = await ourWalls(page);
  const [x, y] = await cameraPlace(page);
  await drag(player, start, [start[0] + 60, start[1] + 60]);
  expect
    .soft(
      (await ourWalls(page)) === walls && (await cameraPlace(page))[0] !== x,
      'so the next drag moves the map',
    )
    .toBeTruthy();
  await page.waitForTimeout(1300);
  await page.evaluate(
    (place) => {
      [__game.cam.x, __game.cam.y] = place;
    },
    [x, y] as const,
  );
  await letGo(page);
  await toggleWalls(player, button);
  expect.soft(await inHand(page), 'they can be taken up again').toBeTruthy();
  if (hand.isFinger) return walls;
  await hand.move(start);
  await page.waitForTimeout(60);
  const shown = await page.evaluate(() => {
    const { ghost } = __game.view;
    return ghost?.k === 'wall' ? ghost.plan.length : 0;
  });
  expect.soft(shown, 'and show under the mouse').toBe(1);
  return walls;
}

// With walls in hand, whatever is about troops puts them away and builds nothing: there are still only so many `walls`.
async function turnToTroops(player: Player, button: Point, start: Point, walls: number) {
  const { page } = player;
  await page.click('#allBtn');
  await page.waitForTimeout(60);
  expect
    .soft(!(await inHand(page)) && (await howManySelected(page)) > 0, 'Select all puts them away')
    .toBeTruthy();

  await toggleWalls(player, button);
  await tapAndWait(player, start);
  const isSent = await page.evaluate(() => !__game.view.sel.size && !!__game.view.goal);
  expect
    .soft(
      !(await inHand(page)) && isSent && (await ourWalls(page)) === walls,
      'with troops selected, a tap sends them',
    )
    .toBeTruthy();

  await lookAtBase(page);
  await toggleWalls(player, button);
  const troop = await troopInSight(page);
  if (!troop) throw new Error('none of our troops are in sight');
  await tapAndWait(player, troop);
  expect
    .soft(
      !(await inHand(page)) && (await howManySelected(page)) > 0 && (await ourWalls(page)) === walls,
      'a tap on troops picks them up',
    )
    .toBeTruthy();
  await letGo(page);
}

async function drawNothing(player: Player, button: Point) {
  const { page, picture } = player;
  const ground = await emptyGround(page);
  if (!ground) throw new Error('there is no empty ground in sight');
  await toggleWalls(player, button);
  await tapAndWait(player, ground);
  const news = (await page.textContent('#news')) ?? '';
  expect
    .soft((await inHand(page)) && /Drag to draw/.test(news), 'a tap on nothing says how walls are drawn')
    .toBeTruthy();
  await picture(page, '4tap');
  await toggleWalls(player, button);
  expect.soft(await inHand(page), 'and the button puts them away').toBeFalsy();
  await drag(player, button, ground);
  expect.soft(await inHand(page), 'dragged out of the tray, they are put away too').toBeFalsy();
}

export async function drawWalls(player: Player) {
  const { page } = player;
  const button = await trayButton(page, 'wall');
  await tapWallsInTray(player, button);
  const start = await roomForWalls(page);
  expect.soft(start, 'found room for walls').toBeTruthy();
  if (start) {
    const walls = await drawOneLine(player, button, start);
    await turnToTroops(player, button, start, walls);
    await drawNothing(player, button);
  }
  await page.keyboard.press('Escape');
}
