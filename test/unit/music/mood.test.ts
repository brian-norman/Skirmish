// What the music makes of a war (src/music/mood.ts), and how a noise from the map reaches the ear (src/music/hearing.ts).
import { describe, expect, test } from 'vitest';
import * as Campaign from '../../../src/campaign.ts';
import { arrivalFrom, mayRepeat } from '../../../src/music/hearing.ts';
import type { Ears } from '../../../src/music/hearing.ts';
import { loudnessOfMany, ownDuels, weightOfDuels } from '../../../src/music/melee.ts';
import { darknessAt, lookAround, nextHeat, nextPulse, setFor, sizeOf } from '../../../src/music/mood.ts';
import * as Sim from '../../../src/sim.ts';
import { emptyWar, withLake } from '../sim/small-war.ts';
import { duel } from './made-up-events.ts';

const ME = 0;
/** Above the middle of the small map. */
const EARS: Ears = { camera: { x: 500, y: 400, z: 1 }, width: 800, height: 600 };

describe('how loud a noise is', () => {
  test('all of it in the middle of the screen', () => {
    expect(arrivalFrom(EARS, 500, 400)).toEqual({ pan: 0, v: 1, far: 0 });
  });

  test('as loud anywhere on the screen, but from its side', () => {
    const left = arrivalFrom(EARS, 110, 400);
    const right = arrivalFrom(EARS, 890, 400);

    expect([left.v, right.v]).toEqual([1, 1]);
    expect(left.pan).toBeLessThan(-0.5);
    expect(right.pan).toBeCloseTo(-left.pan);
  });

  test('softer with every step off the screen, until it is not heard', () => {
    const volumes = [900, 1300, 2000, 3500].map((x) => arrivalFrom(EARS, x, 400).v);

    expect(volumes).toEqual(volumes.toSorted((a, b) => b - a));
    expect(volumes[0]).toBe(1);
    expect(volumes.at(-1)).toBeLessThan(0.14);
  });

  test('softer from high up, and never above 1 from near', () => {
    const from = (zoom: number) => arrivalFrom({ ...EARS, camera: { x: 500, y: 400, z: zoom } }, 500, 400).v;

    expect(from(0.3)).toBeLessThan(from(0.8));
    expect(from(3)).toBe(1);
  });

  test('the same everywhere without a camera', () => {
    expect(arrivalFrom({ ...EARS, camera: null }, 1e6, 1e6)).toEqual({ pan: 0, v: 1, far: 0 });
  });
});

describe('how soon a noise may be heard again', () => {
  test('at once if it was never heard, and later only after a while', () => {
    expect(mayRepeat('alarm', 0, undefined)).toBe(true);
    expect(mayRepeat('alarm', 14, 10)).toBe(false);
    expect(mayRepeat('alarm', 15, 10)).toBe(true);
  });

  test('at once if it is a rare one', () => {
    expect(mayRepeat('chute', 10, 10)).toBe(true);
  });
});

describe('a melee', () => {
  test('is louder the more there are, up to a limit', () => {
    expect(loudnessOfMany(1)).toBeLessThan(loudnessOfMany(10));
    expect(loudnessOfMany(1000)).toBe(1.5);
  });

  test('counts more when it is yours, and all the same for somebody who only watches', () => {
    const duels = [duel(ME, 1), duel(1, 2), duel(2, ME)];

    expect(ownDuels(duels, ME)).toBe(2);
    expect(weightOfDuels(duels, ME)).toBe(2.25);
    expect(weightOfDuels(duels, null)).toBe(3);
  });
});

describe('the heat of the music', () => {
  test('rises fast with the fighting and dies down slowly', () => {
    const up = nextHeat(0, 1, false, 0.1);
    const down = 1 - nextHeat(1, 0, false, 0.1);

    expect(up).toBeGreaterThan(down);
    expect(down).toBeGreaterThan(0);
  });

  test('does not go out while somebody is at one of your buildings', () => {
    let heat = 0;
    for (let i = 0; i < 1000; i++) heat = nextHeat(heat, 0, true, 0.1);

    expect(heat).toBeCloseTo(0.45);
  });

  test('follows a pulse that never goes above 1, and dies away', () => {
    expect(nextPulse(0.9, 50, 0.1)).toBe(1);
    expect(nextPulse(1, 0, 10)).toBeLessThan(0.02);
  });
});

describe('the pieces that suit a war', () => {
  test.each([2, 3, 6])('with %i players, all alive, are the usual ones', (players) => {
    expect(setFor(emptyWar(players), ME)).toBe('war');
  });

  test('are the last ones once two of many are left, for those two', () => {
    const war = emptyWar(3);
    war.players[2].alive = false;

    expect(setFor(war, ME)).toBe('last');
    expect(setFor(war, 2)).toBe('war');
    expect(setFor(war, null)).toBe('war');
  });

  test('are those of a last stand for whoever makes it', () => {
    const war = emptyWar(2);
    war.players[ME].stand = true;

    expect(setFor(war, ME)).toBe('stand');
    expect(setFor(war, 1)).toBe('war');
  });

  test.each(Campaign.MISSIONS)('are those that mission $id asks for', ({ id }) => {
    const war = Campaign.build(id, { seed: 1 });

    expect(setFor(war, ME)).toBe(Campaign.tune(war));
  });
});

describe('the night', () => {
  test.each([
    { hour: 0, darkness: 1 },
    { hour: 0.75, darkness: 0.5 },
    { hour: 9, darkness: 0 },
    { hour: Sim.RULES.evening, darkness: 0 },
    { hour: Sim.RULES.evening + 0.75, darkness: 0.5 },
    { hour: 23.99, darkness: 1 },
  ])('at $hour is $darkness of the way there', ({ hour, darkness }) => {
    expect(darknessAt(hour)).toBeCloseTo(darkness, 5);
  });
});

describe('what is round the camera', () => {
  test('is nothing on empty ground', () => {
    expect(lookAround(emptyWar(), ME, EARS)).toMatchObject({ march: 0, water: 0, wood: 0, air: 1 });
  });

  test('is water, all of it from the middle of a lake and less from its shore', () => {
    const war = withLake(emptyWar());
    const waterFrom = (x: number, zoom = 1) =>
      lookAround(war, ME, { ...EARS, camera: { x, y: 400, z: zoom } }).water!;

    expect(waterFrom(500)).toBe(1);
    expect(waterFrom(700)).toBeGreaterThan(waterFrom(800));
    expect(waterFrom(3000)).toBe(0);
    expect(waterFrom(500, 0.5)).toBe(0.5);
  });

  test('is a forest, and never more than all of it', () => {
    const war = emptyWar();
    war.woods = [[500, 400, 200]];

    expect(lookAround(war, ME, EARS).wood).toBe(1);
    expect(lookAround(war, ME, { ...EARS, camera: { x: 5000, y: 400, z: 1 } }).wood).toBe(0);
  });

  test('is boots, of those only who march on the screen', () => {
    const war = emptyWar();
    for (let i = 0; i < 90; i++) {
      const troop = Sim.addTroop(war, ME, 500, 400);
      troop.moving = i % 2 === 0;
    }

    expect(lookAround(war, ME, EARS).march).toBe(1);
    expect(lookAround(war, ME, { ...EARS, camera: { x: 5000, y: 400, z: 1 } }).march).toBe(0);
  });

  test('is only half the wind for somebody who only watches', () => {
    const war = withLake(emptyWar());

    expect(lookAround(war, null, EARS)).toMatchObject({ air: 0.5, water: 0, wood: 0, march: 0 });
  });
});

test('a war is as big as it gets with 260 troops', () => {
  expect([0, 130, 260, 1000].map(sizeOf)).toEqual([0, 0.5, 1, 1]);
});
