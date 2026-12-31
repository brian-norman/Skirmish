// What some layers ask of the canvas, and what they leave out (src/render/layers/).
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import type { State, Troop } from '../../../src/sim/types.ts';
import { effects } from '../../../src/render/effect-list.ts';
import { drawNames, nameBearerOf, nameBearers } from '../../../src/render/layers/names.ts';
import { drawTroops } from '../../../src/render/layers/troops.ts';
import { drawMateWalls, drawWalls } from '../../../src/render/layers/walls.ts';
import { ageOf, lunges, motion } from '../../../src/render/motion.ts';
import { LINES } from '../../../src/render/palette.ts';
import type { Frame, ShownTroop } from '../../../src/render/types.ts';
import { emptyWar, teamWar } from '../sim/small-war.ts';
import { pretendStage } from './pretend-canvas.ts';

// These need the paths of the pieces, which only a page can make.
let drawEffects: typeof import('../../../src/render/layers/effects.ts').drawEffects;
let drawFallingCrates: typeof import('../../../src/render/layers/supplies.ts').drawFallingCrates;
beforeAll(async () => {
  vi.stubGlobal('Path2D', class {});
  ({ drawEffects } = await import('../../../src/render/layers/effects.ts'));
  ({ drawFallingCrates } = await import('../../../src/render/layers/supplies.ts'));
  return () => vi.unstubAllGlobals();
});

beforeEach(() => {
  effects.length = 0;
  motion.shake = 0;
  motion.firstSeen = new WeakMap();
  motion.hopAt = new WeakMap();
  lunges.clear();
  nameBearers.clear();
});

const troop = (id: number, owner: number, x: number, y: number): Troop => ({
  id,
  o: owner,
  x,
  y,
  px: x,
  py: y,
  tx: x,
  ty: y,
  a: 0,
  moving: false,
  run: 0,
  wp: null,
  wall: 0,
  wait: 0,
  best: 0,
  stuck: 0,
});
const wall = (id: number, owner: number, x: number) => ({
  id,
  o: owner,
  x1: x,
  y1: 400,
  x2: x + 40,
  y2: 400,
  hp: 5,
});
const shown = (id: number, x: number, y: number): ShownTroop => ({
  troop: troop(id, 1, x, y),
  x,
  y,
  growth: 1,
});

describe('troops', () => {
  const warWith = (...troops: Troop[]): State => ({ ...emptyWar(), troops });

  test('one on the screen is a disc in its colour, and one out of sight is not drawn', () => {
    const war = warWith(troop(1, 0, 500, 400), troop(2, 1, 2000, 400));
    const { stage, called } = pretendStage(war, { calm: true });

    const sides = drawTroops(stage);

    expect(sides.map((side) => side.map((seen) => seen.troop.id))).toEqual([[1], []]);
    const discs = called('arc').filter((call) => call.args[2] === 6.4);
    expect(discs.map((call) => [call.fillStyle, ...call.args.slice(0, 2)])).toEqual([[LINES[0].c, 500, 400]]);
  });

  test('one out of sight has an age all the same, so it does not pop up as if new', () => {
    const war = warWith(troop(2, 1, 2000, 400));

    drawTroops(pretendStage(war).stage);

    expect(ageOf(war.troops[0], 101)).toBe(1);
  });

  test('is drawn between its last two steps', () => {
    const war = warWith({ ...troop(1, 0, 520, 400), px: 500 });

    const [[seen]] = drawTroops(pretendStage(war, { lerp: 0.25 }).stage);

    expect(seen).toMatchObject({ x: 505, y: 400 });
  });

  test('a new one grows, one that hops swells, and with reduced motion neither does', () => {
    const war = warWith(troop(1, 0, 500, 400), troop(2, 0, 500, 450));
    const [arriving, hopping] = war.troops;
    motion.firstSeen.set(arriving, 99.95).set(hopping, 0);
    motion.hopAt.set(hopping, 99.88);
    const growth = (view: Partial<Frame>) =>
      drawTroops(pretendStage(war, view).stage)[0].map((seen) => seen.growth);

    const [grown, swollen] = growth({});
    expect(grown).toBeLessThan(1);
    expect(swollen).toBeCloseTo(1.38);
    expect(growth({ calm: true })).toEqual([1, 1]);
  });

  test("teammates' troops have an edge in your colour under them", () => {
    const war = { ...teamWar(0, 0, 1), troops: [troop(1, 1, 500, 400), troop(2, 2, 560, 400)] };
    const { stage, called } = pretendStage(war);

    drawTroops(stage);

    const edges = called('arc').filter((call) => call.fillStyle === LINES[0].c);
    expect(edges.map((call) => call.args[0])).toEqual([500]);
  });
});

describe('walls', () => {
  test("a teammate's gets its edge, and yours and rivals' do not", () => {
    const war = { ...teamWar(0, 0, 1), walls: [wall(1, 0, 400), wall(2, 1, 500), wall(3, 2, 600)] };
    const { stage, called } = pretendStage(war);

    drawMateWalls(stage);

    expect(called('moveTo').map((call) => call.args)).toEqual([[500, 400]]);
    expect(called('stroke').map((call) => call.strokeStyle)).toEqual([LINES[0].c]);
  });

  test('nobody has an edge in a war without teams', () => {
    const { stage, calls } = pretendStage({ ...emptyWar(), walls: [wall(1, 1, 500)] });

    drawMateWalls(stage);

    expect(calls).toEqual([]);
  });

  test('a wall out of sight is not drawn', () => {
    const { stage, called } = pretendStage({ ...emptyWar(), walls: [wall(1, 1, 2000)] });

    drawWalls(stage);

    expect(called('stroke')).toEqual([]);
  });

  // Known: it asks for the colour of `view.me` even when nobody plays
  test.fails('a war in teams can be watched by somebody who does not play', () => {
    expect(() => drawMateWalls(pretendStage(teamWar(0, 0, 1), { me: null }).stage)).not.toThrow();
  });
});

describe('names', () => {
  test('are only for people in the war, other than the player', () => {
    const war = emptyWar(4);
    war.players[3].alive = false;
    const { stage, called } = pretendStage(war, { names: ['Me', 'Ann', '', 'Gone'] });

    drawNames(stage, [
      [shown(1, 500, 400)],
      [shown(2, 510, 400)],
      [shown(3, 520, 400)],
      [shown(4, 530, 400)],
    ]);

    expect(called('fillText').map((call) => call.args[0])).toEqual(['Ann']);
  });

  test('go to a troop with many others round it, and stay there while it is in sight', () => {
    const alone = shown(1, 0, 0);
    const crowd = [shown(2, 500, 400), shown(3, 510, 400), shown(4, 520, 400)];

    expect(nameBearerOf(1, [alone, ...crowd])).toBe(crowd[0]);
    expect(nameBearerOf(1, [alone, shown(5, 1, 0), shown(6, 2, 0), shown(7, 3, 0), crowd[0]])).toBe(crowd[0]);
    expect(nameBearerOf(1, [alone])).toBe(alone);
  });

  test('are forgotten when none is in sight', () => {
    nameBearerOf(1, [shown(1, 0, 0)]);

    expect(nameBearerOf(1, [])).toBeNull();
    expect(nameBearers.has(1)).toBe(false);
  });
});

describe('effects', () => {
  const ring = (since: number) => effects.push({ k: 'build', x: 500, y: 400, o: 0, since, lasts: 0.5 });

  test('those that are over go off the list, and the others are drawn', () => {
    ring(99);
    ring(99.9);
    const { stage, called } = pretendStage(emptyWar());

    drawEffects(stage);

    expect(effects.map((effect) => effect.since)).toEqual([99.9]);
    expect(called('stroke')).toHaveLength(1);
    expect(stage.g.globalAlpha).toBe(1);
  });

  test('of dice there are 26 pairs at most, and none from far off', () => {
    for (let i = 0; i < 40; i++) {
      const place = { x: 200 + i * 10, y: 400 };
      const sides = { a: [0, 6, 0, 1], b: [1, 2, 0, 2], ux: 1, uy: 0, w: 0, trump: false } as const;
      effects.push({
        k: 'duel',
        ...place,
        ...sides,
        a: [...sides.a],
        b: [...sides.b],
        since: 99.9,
        lasts: 0.48,
      });
    }
    const near = pretendStage(emptyWar());
    const far = pretendStage(emptyWar(), { cam: { x: 500, y: 400, z: 0.5 } });

    drawEffects(near.stage);
    drawEffects(far.stage);

    expect(near.called('scale')).toHaveLength(26 * 2);
    expect(far.calls).toEqual([]);
  });

  // Known: rings and falling crates do not ask for `view.calm`
  test.fails('a ring does not grow with reduced motion', () => {
    ring(100);
    const radiusAt = (now: number) => {
      const { stage, called } = pretendStage(emptyWar(), { calm: true, now });
      drawEffects(stage);
      return called('arc')[0].args[2];
    };

    expect(radiusAt(100.3)).toBe(radiusAt(100.1));
  });

  test.fails('a crate does not glide down with reduced motion', () => {
    const heightAt = (landsIn: number) => {
      const drop = { id: 1, k: 'rush', x: 500, y: 400, at: landsIn, capBy: -1, cap: 0 } as const;
      const { stage, called } = pretendStage({ ...emptyWar(), t: 0, drops: [drop] }, { calm: true });
      drawFallingCrates(stage);
      return called('roundRect')[0].args[1];
    };

    expect(heightAt(1)).toBe(heightAt(2));
  });
});
