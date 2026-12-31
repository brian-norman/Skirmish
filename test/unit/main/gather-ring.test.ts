// The ring round a finger, and the bunch that a tap picks up.
import { describe, expect, test } from 'vitest';
import { SMALLEST_RING, bunchAround, grownRing, troopsNear } from '../../../src/main/gather-ring.ts';
import * as Sim from '../../../src/sim.ts';
import { emptyWar } from '../sim/small-war.ts';

const PHONE = { width: 390, height: 844 };

/** The radius after so many seconds, in frames of this length. */
function ringAfter(seconds: number, frame = 1 / 60) {
  let radius = SMALLEST_RING;
  for (let i = 0; i < Math.round(seconds / frame); i++) radius = grownRing(radius, frame, PHONE);
  return radius;
}

/** Troops of ours at these places, all on one line. */
function troopsAt(...places: number[]) {
  const war = emptyWar();
  return places.map((x) => Sim.addTroop(war, 0, x, 400));
}

describe('the ring', () => {
  test('grows faster and faster', () => {
    const [first, second] = [ringAfter(0.5) - ringAfter(0), ringAfter(1) - ringAfter(0.5)];
    expect(first).toBeGreaterThan(45);
    expect(second).toBeGreaterThan(first);
  });

  test('is about as large however many frames there are', () => {
    expect(ringAfter(1, 1 / 30) / ringAfter(1, 1 / 120)).toBeCloseTo(1, 1);
  });

  test('stops at 0.7 of the longer side of the screen', () => {
    expect(ringAfter(20)).toBeCloseTo(844 * 0.7);
  });
});

test('troops are near when they are within reach, not at its edge', () => {
  const troops = troopsAt(300, 310, 320);
  expect(troopsNear(troops, 300, 400, 20)).toEqual(troops.slice(0, 2));
});

describe('the bunch', () => {
  test('goes from one troop to the next, up to the first gap', () => {
    const troops = troopsAt(300, 333, 366, 400, 420);
    expect(bunchAround([troops[0]], troops)).toEqual(troops.slice(0, 3));
  });

  test('has everybody once, those under the finger first', () => {
    const troops = troopsAt(300, 320, 340);
    expect(bunchAround([troops[2], troops[1]], troops)).toEqual([troops[2], troops[1], troops[0]]);
  });

  test('is empty round nobody', () => {
    expect(bunchAround([], troopsAt(300))).toEqual([]);
  });
});
