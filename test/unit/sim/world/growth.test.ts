// Finding room for hills, forests and lakes.
import { describe, expect, test } from 'vitest';
import { RULES } from '../../../../src/sim/rules.ts';
import { addStruct } from '../../../../src/sim/things.ts';
import type { Circle, Outline, State } from '../../../../src/sim/types.ts';
import { blank } from '../../../../src/sim/world/blank.ts';
import { hillGrowth, lakeGrowth, pondGrowth, woodGrowth } from '../../../../src/sim/world/forms.ts';
import { growForEveryone, growInRegion, hasRoom } from '../../../../src/sim/world/growth.ts';

const SIZE = 2000;
const MIDDLE = SIZE / 2;
const RING_TURN = 0.3;
const RADIUS = 60;
const GATE = RULES.gate.radius;

const emptyMap = (seed = 1) => blank({ players: 4, w: SIZE, h: SIZE, seed });
const square = (left: number, top: number, side: number): Outline => [
  [left, top],
  [left + side, top],
  [left + side, top + side],
  [left, top + side],
];
/** Is there room for a circle of `RADIUS` in the middle of a map that has been prepared like this? */
const roomInMiddle = (kind: 'wood' | 'hill' | 'lake', prepare: (s: State) => void) => {
  const s = emptyMap();
  prepare(s);
  return hasRoom(s, [MIDDLE, MIDDLE, RADIUS], kind);
};

describe('hasRoom', () => {
  test.each(['wood', 'hill', 'lake'] as const)('there is room for a %s on an empty map', (kind) => {
    expect(roomInMiddle(kind, () => {})).toBe(true);
  });

  test.each([
    { side: 'left', at: (gap: number): Circle => [gap, MIDDLE, RADIUS] },
    { side: 'right', at: (gap: number): Circle => [SIZE - gap, MIDDLE, RADIUS] },
    { side: 'top', at: (gap: number): Circle => [MIDDLE, gap, RADIUS] },
    { side: 'bottom', at: (gap: number): Circle => [MIDDLE, SIZE - gap, RADIUS] },
  ])('everything keeps away from the $side edge, and a lake further', ({ at }) => {
    const s = emptyMap();

    expect(hasRoom(s, at(RADIUS + 18), 'wood')).toBe(false);
    expect(hasRoom(s, at(RADIUS + 19), 'wood')).toBe(true);
    expect(hasRoom(s, at(RADIUS + 74), 'lake')).toBe(false);
    expect(hasRoom(s, at(RADIUS + 75), 'lake')).toBe(true);
  });

  // How far the middle of a circle has to be from the middle of something, at least
  test.each([
    { kind: 'wood', building: 'base', least: GATE + 34 + RADIUS },
    { kind: 'lake', building: 'base', least: GATE + 74 + RADIUS },
    { kind: 'wood', building: 'castle', least: RULES.castle.r + 18 + RADIUS },
    { kind: 'lake', building: 'castle', least: 80 + RADIUS },
    { kind: 'hill', building: 'castle', least: RADIUS },
  ] as const)('a $kind stays $least away from a $building', ({ kind, building, least }) => {
    const withBuilding = (distance: number) =>
      roomInMiddle(kind, (s) => addStruct(s, building, 0, MIDDLE + distance, MIDDLE));

    expect(withBuilding(least)).toBe(false);
    expect(withBuilding(least + 1)).toBe(true);
  });

  test.each(['woods', 'hills'] as const)('nothing grows into the %s that are there', (list) => {
    const withCircle = (distance: number) =>
      roomInMiddle('hill', (s) => s[list].push([MIDDLE + distance, MIDDLE, 40]));

    expect(withCircle(RADIUS + 40 + 21)).toBe(false);
    expect(withCircle(RADIUS + 40 + 22)).toBe(true);
  });

  test('nothing grows in the river, at a bridge, or in a lake', () => {
    const grows = (prepare: (s: State) => void) => roomInMiddle('wood', prepare);

    expect(
      grows((s) => {
        s.river = [
          [MIDDLE + 90, 0],
          [MIDDLE + 90, SIZE],
        ];
      }),
    ).toBe(false);
    expect(grows((s) => s.bridges.push([MIDDLE + 130, MIDDLE, 1, 0]))).toBe(false);
    expect(grows((s) => s.lakes.push(square(MIDDLE - 300, MIDDLE - 300, 600)))).toBe(false);
    expect(grows((s) => s.lakes.push(square(MIDDLE + 65, MIDDLE - 100, 200)))).toBe(false);
  });
});

describe('growForEveryone', () => {
  /** The place of a seat on a round ring. */
  const seatAt = (seat: number) => {
    const angle = RING_TURN + (seat * Math.PI) / 2;
    return [MIDDLE + Math.cos(angle) * 795, MIDDLE + Math.sin(angle) * 795];
  };
  const mapWithBases = (seed: number) => {
    const s = emptyMap(seed);
    for (let seat = 0; seat < 4; seat++) {
      const [x, y] = seatAt(seat);
      addStruct(s, 'base', seat, x, y);
    }
    return s;
  };

  test.each([
    { kind: 'hill', growth: () => hillGrowth(74) },
    { kind: 'wood', growth: () => woodGrowth() },
    { kind: 'lake', growth: () => pondGrowth },
  ] as const)('every seat sees the same $kind at the same distance', ({ kind, growth }) => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = mapWithBases(seed);

      const circles = growForEveryone(s, RING_TURN, kind, growth());

      const perSeat = circles.length / 4;
      expect(Number.isInteger(perSeat)).toBe(true);
      const distances = [0, 1, 2, 3].map((seat) => {
        const [baseX, baseY] = seatAt(seat);
        const own = circles.slice(seat * perSeat, (seat + 1) * perSeat);
        return own.map(([x, y]) => Math.hypot(x - baseX, y - baseY));
      });
      for (const others of distances) {
        others.forEach((distance, i) => {
          expect(Math.abs(distance - distances[0][i])).toBeLessThan(1.5); // for rounding
        });
      }
    }
  });

  test('leaves the map as it is, and returns circles that have room', () => {
    const s = mapWithBases(1);

    const circles = growForEveryone(s, RING_TURN, 'wood', woodGrowth());

    expect(s.woods).toEqual([]);
    expect(circles.length).toBeGreaterThan(0);
    expect(circles.every((circle) => hasRoom(s, circle, 'wood'))).toBe(true);
  });

  test('gives nothing where there is no room for anyone', () => {
    const s = emptyMap();
    s.woods.push([MIDDLE, MIDDLE, SIZE]);

    expect(growForEveryone(s, RING_TURN, 'lake', lakeGrowth(s, 150))).toEqual([]);
  });
});

describe('growInRegion', () => {
  test.each([
    { name: 'between two seats, within a quarter of a seat of the middle', region: 1.5, reach: 0.25 },
    { name: 'on a continent, within half a seat of it', region: 2, reach: 0.475 },
  ])('$name', ({ region, reach }) => {
    for (let seed = 1; seed <= 40; seed++) {
      const [[x, y]] = growInRegion(emptyMap(seed), RING_TURN, region, 'lake', pondGrowth);

      const angle = Math.atan2(y - MIDDLE, x - MIDDLE);
      const seats = (angle - RING_TURN) / (Math.PI / 2) - region;
      const off = Math.abs(seats - 4 * Math.round(seats / 4));
      expect(off).toBeLessThanOrEqual(reach + 0.01); // for rounding
    }
  });

  test('gives nothing where there is no room', () => {
    const s = emptyMap();
    s.hills.push([MIDDLE, MIDDLE, SIZE]);

    expect(growInRegion(s, RING_TURN, 0.5, 'hill', hillGrowth(74))).toEqual([]);
  });
});
