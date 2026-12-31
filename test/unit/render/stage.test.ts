// What all layers of a frame share (src/render/stage.ts).
import { beforeEach, describe, expect, test } from 'vitest';
import { motion } from '../../../src/render/motion.ts';
import { emptyWar, teamWar } from '../sim/small-war.ts';
import { pretendStage } from './pretend-canvas.ts';

beforeEach(() => {
  motion.shake = 0;
});

const cam = (zoom: number) => ({ cam: { x: 500, y: 400, z: zoom } });

describe('isOnScreen', () => {
  test.each([
    { what: 'just inside the right edge', x: 899.9, y: 400, reach: 0, zoom: 1, shake: 0, isIn: true },
    { what: 'on the right edge', x: 900, y: 400, reach: 0, zoom: 1, shake: 0, isIn: false },
    { what: 'on it, but reaching in', x: 900, y: 400, reach: 1, zoom: 1, shake: 0, isIn: true },
    { what: 'on it while the ground shakes', x: 900, y: 400, reach: 0, zoom: 1, shake: 5, isIn: true },
    { what: 'just above the top edge', x: 500, y: 99, reach: 0, zoom: 1, shake: 0, isIn: false },
    { what: 'there from twice as far', x: 500, y: 99, reach: 0, zoom: 0.5, shake: 0, isIn: true },
    { what: 'near the edge from close by', x: 899, y: 400, reach: 0, zoom: 2, shake: 0, isIn: false },
  ])('$what: $isIn', ({ x, y, reach, zoom, shake, isIn }) => {
    motion.shake = shake;

    expect(pretendStage(emptyWar(), cam(zoom)).stage.isOnScreen(x, y, reach)).toBe(isIn);
  });
});

test('places of the map are where the camera has them', () => {
  const { stage } = pretendStage(emptyWar(), cam(0.5));

  expect([stage.screenX(500), stage.screenY(400)]).toEqual([400, 300]);
  expect([stage.screenX(700), stage.screenY(200)]).toEqual([500, 200]);
});

test.each([
  { zoom: 1, palace: 1 },
  { zoom: 0.42, palace: 1 },
  { zoom: 0.3, palace: 1.4 },
  { zoom: 0.1, palace: 1.8 },
])("at zoom $zoom the campaign's own pieces are $palace times as big, and others are not", (row) => {
  const { stage } = pretendStage(emptyWar(), cam(row.zoom));

  expect(stage.pieceScale('palace')).toBeCloseTo(row.palace);
  expect(stage.pieceScale('castle')).toBe(1);
});

describe('isMate', () => {
  test('is true for others on the same side, and not for oneself, rivals or nobody', () => {
    const { stage } = pretendStage(teamWar(0, 0, 1));

    expect([0, 1, 2, -1].map(stage.isMate)).toEqual([false, true, false, false]);
  });

  test('is never true for somebody who only watches', () => {
    const { stage } = pretendStage(teamWar(0, 0, 1), { me: null });

    expect([0, 1, 2, -1].map(stage.isMate)).toEqual([false, false, false, false]);
  });
});
