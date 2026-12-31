// Drawing walls by hand: do lines join up, and is what you see what you get? With a mouse and with a finger, and time at its real pace,
// as this is about how a hand moves. The field to draw on is in walls/.
import type { BrowserContextOptions, Page } from '@playwright/test';
import type { Point } from '../../src/sim/types.ts';
import { DESK, PHONE, expect, test, type Picture, type TestFixtures } from '../support/game-page.ts';
import { handOf, slide, type Hand, type HandKind } from '../support/page-play.ts';
import { openField, prepare, type Built, type Standing } from './walls/field.ts';

// All places are from the middle of the field.
interface Line {
  // The name of its screenshot.
  picture: string;
  // The walls that stand there already.
  walls?: Standing[];
  // The way of the hand.
  path: Point[];
  // Where nobody may get through afterwards.
  closed?: Point[];
  // How many pieces are in the tray.
  inTray?: number;
}

interface Drawing {
  page: Page;
  hand: Hand;
  picture: Picture;
  zoom: number;
  // As far off a wall as a finger would be.
  nearby: number;
}

// Each turn of the way in so many small moves.
const MOVES = 12;
const TO_THE_LEFT: Standing = [-100, 0, -60, 0];
const BELOW: Standing = [-20, 60, 20, 60];

// Draws a line and says what came of it.
async function draw({ page, hand, picture, zoom }: Drawing, line: Line): Promise<Built> {
  const { width, height } = page.viewportSize()!;
  const onScreen = ([x, y]: Point): Point => [x * zoom + width / 2, y * zoom + height / 2];
  const path = line.path.map(onScreen);
  await prepare(page, line.walls ?? [], line.inTray ?? 30);
  await page.keyboard.press('Escape');
  await page.click('#t-wall');
  await hand.down(path[0]);
  for (const [i, corner] of path.entries()) if (i > 0) await slide(hand, path[i - 1], corner, MOVES);
  await page.waitForTimeout(80);
  await picture(page, line.picture);
  const joins = await page.evaluate(() => self.field.joins());
  const shown = await page.evaluate(() => self.field.shown());
  await hand.up();
  await page.waitForTimeout(40);
  return page.evaluate(([seen, joined, closed]) => self.field.result(seen, joined, closed), [
    shown,
    joins,
    line.closed ?? [],
  ] as const);
}

// Checks that a line closes what it should, and is what was shown.
async function expectJoined(drawing: Drawing, message: string, line: Line, pieces?: number) {
  const built = await draw(drawing, line);
  const enough = pieces === undefined ? built.pieces > 0 : built.pieces === pieces;
  expect.soft(built.closed && built.asShown && enough, `${message}: ${JSON.stringify(built)}`).toBeTruthy();
}

async function joinAtTheEnds(drawing: Drawing) {
  const { nearby } = drawing;
  await expectJoined(drawing, 'a line carries on from a wall', {
    picture: 'on',
    walls: [TO_THE_LEFT],
    path: [
      [-60 + nearby * 0.7, nearby * 0.7],
      [60, 0],
    ],
    closed: [[-60, 0]],
  });
  await expectJoined(drawing, 'and ends at one, however long the way', {
    picture: 'end',
    walls: [[62, 0, 102, 0]],
    path: [
      [-70, 0],
      [62 - nearby * 0.7, nearby * 0.7],
    ],
    closed: [[62, 0]],
  });
  const brokenPiece: Line = {
    picture: 'gap',
    walls: [TO_THE_LEFT, [-20, 0, 20, 0]],
    path: [
      [-60, nearby * 0.6],
      [-20, nearby * 0.6],
    ],
    closed: [
      [-60, 0],
      [-20, 0],
    ],
    inTray: 1,
  };
  await expectJoined(drawing, 'one broken piece is filled with one', brokenPiece, 1);
}

async function joinElsewhere(drawing: Drawing) {
  await expectJoined(drawing, 'it joins halfway along', {
    picture: 'tee',
    walls: [BELOW],
    path: [
      [0, -60],
      [0, 52],
    ],
    closed: [[0, 60]],
  });
  await expectJoined(drawing, 'it starts halfway along', {
    picture: 'start',
    walls: [BELOW],
    path: [
      [4, 56],
      [4, -40],
    ],
    closed: [[4, 60]],
  });
  await expectJoined(drawing, 'and at a sharp angle', {
    picture: 'sharp',
    walls: [[-40, 0, 0, 0]],
    path: [
      [0, 0],
      [-66, 66],
    ],
    closed: [[0, 0]],
  });
  await expectJoined(drawing, 'a ring closes on itself', {
    picture: 'ring',
    path: [
      [-60, -60],
      [60, -60],
      [60, 60],
      [-60, 60],
      [-60, -60 + drawing.nearby * 0.8],
    ],
    closed: [[-60, -60]],
  });
}

// A row of pieces from one place to another, all at the height of the middle.
const row = (from: number, to: number): Standing[] =>
  Array.from({ length: (to - from) / 40 }, (_, i) => [from + i * 40, 0, from + (i + 1) * 40, 0]);

async function stayApart(drawing: Drawing) {
  const second = await draw(drawing, {
    picture: 'row',
    walls: row(-120, 120),
    path: [
      [-60, 30],
      [50, 30],
    ],
  });
  expect
    .soft(
      second.asShown && second.pieces === 3 && second.joins === 0,
      `a second row beside a wall stays apart ${JSON.stringify(second)}`,
    )
    .toBeTruthy();

  const along = await draw(drawing, {
    picture: 'along',
    walls: row(-80, 80),
    path: [
      [-60, 13],
      [55, 13],
    ],
  });
  expect
    .soft(
      along.asShown && along.pieces >= 3,
      `a line close along a wall is not refused ${JSON.stringify(along)}`,
    )
    .toBeTruthy();

  const rival = await draw(drawing, {
    picture: 'rival',
    walls: [[60, 0, 100, 0, 1]],
    path: [
      [-60, 0],
      [48, drawing.nearby * 0.6],
    ],
  });
  expect
    .soft(
      rival.asShown && rival.pieces > 0 && rival.joins === 0,
      `a rival's walls are not joined ${JSON.stringify(rival)}`,
    )
    .toBeTruthy();
}

async function buildLessOrNothing(drawing: Drawing) {
  const { nearby, zoom } = drawing;
  const back = await draw(drawing, {
    picture: 'back',
    path: [
      [-80, 0],
      [60, 0],
      [-80, 0],
    ],
  });
  expect
    .soft(
      back.pieces === 0 && back.left === 30,
      `pulled all the way back, nothing is built ${JSON.stringify(back)}`,
    )
    .toBeTruthy();

  const few = await draw(drawing, {
    picture: 'few',
    path: [
      [-100, 0],
      [100, 0],
    ],
    inTray: 2,
  });
  expect
    .soft(
      few.pieces === 2 && few.asShown && few.left === 0,
      `it stops when they run out ${JSON.stringify(few)}`,
    )
    .toBeTruthy();

  const shaky = await draw(drawing, {
    picture: 'tap',
    walls: [TO_THE_LEFT],
    path: [
      [-60 + nearby * 0.7, nearby * 0.7],
      [-60 + nearby * 0.7 + 4 / zoom, nearby * 0.7],
    ],
  });
  expect.soft(shaky.pieces, 'a shaky tap beside a wall builds nothing').toBe(0);
}

async function drawWalls(
  { open, picture }: TestFixtures,
  device: BrowserContextOptions,
  kind: HandKind,
  zoom: number,
) {
  const { page, errors } = await open(device, { fast: false });
  await page.goto('/');
  await page.waitForFunction(() => '__game' in self, null, { timeout: 8000 });
  const hand = await handOf(page, kind);
  await openField(page, zoom);
  const drawing: Drawing = { page, hand, picture, zoom, nearby: Math.min(26, 16 / zoom) };
  await test.step('joining a wall at its ends', () => joinAtTheEnds(drawing));
  await test.step('joining a wall elsewhere, and closing a ring', () => joinElsewhere(drawing));
  await test.step('staying apart from walls nearby', () => stayApart(drawing));
  await test.step('building less than was drawn, or nothing', () => buildLessOrNothing(drawing));
  expect.soft(errors, 'no script errors').toEqual([]);
}

test('with a mouse', ({ open, picture }) => drawWalls({ open, picture }, DESK, 'mouse', 1));
test('with a finger', ({ open, picture }) => drawWalls({ open, picture }, PHONE, 'finger', 0.75));
test('from far away', ({ open, picture }) => drawWalls({ open, picture }, DESK, 'mouse', 0.6));
