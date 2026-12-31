// The small functions of the simulation that everything else is built on, one at a time.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../src/sim.ts';
import type { State } from '../../src/sim.ts';

const CLOSE = 1e-7;
const aWar = (teams: number[] | null = null) => Sim.create({ players: 4, seed: 5, human: false, teams });

describe('angles', () => {
  const ANGLES = [0, 1e-9, 0.5, Math.PI / 4, Math.PI / 2, Math.PI, 5, 2 * Math.PI, 30];

  test.each(ANGLES.flatMap((angle) => [angle, -angle]))(
    'sin and cos of %d are close to the real ones',
    (angle) => {
      expect(Math.abs(Sim.sin(angle) - Math.sin(angle))).toBeLessThanOrEqual(CLOSE);
      expect(Math.abs(Sim.cos(angle) - Math.cos(angle))).toBeLessThanOrEqual(CLOSE);
    },
  );

  test.each([
    ['right', 0, 1],
    ['up', -1, 0],
    ['down', 1, 0],
    ['left', 0, -1],
    ['down to the right', 3, 4],
    ['up to the left', -3, -4],
    ['almost straight right', 1e-9, 1000],
  ])('atan2 is close to the real one: %s', (_, y, x) => {
    expect(Math.abs(Sim.atan2(y, x) - Math.atan2(y, x))).toBeLessThanOrEqual(CLOSE);
  });

  test('atan2 of no direction at all is 0', () => {
    expect(Sim.atan2(0, 0)).toBe(0);
  });
});

describe('chance', () => {
  const draw = (seed: number, count: number) => {
    const state = Sim.create({ players: 2, seed, human: false });
    return Array.from({ length: count }, () => Sim.rnd(state));
  };

  test('the same seed draws the same numbers', () => {
    expect(draw(7, 100)).toEqual(draw(7, 100));
  });

  test('another seed draws others', () => {
    expect(draw(7, 100)).not.toEqual(draw(8, 100));
  });

  test('numbers are from 0 up to 1, and about a half on average', () => {
    const numbers = draw(7, 10_000);

    const average = numbers.reduce((sum, number) => sum + number, 0) / numbers.length;

    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...numbers)).toBeLessThan(1);
    expect(average).toBeCloseTo(0.5, 1);
  });
});

describe('a list of troops as text', () => {
  test.each([
    ['nobody but 0', [0], [0]],
    ['one troop', [42], [42]],
    ['neighbours', [7, 8, 9], [7, 8, 9]],
    ['neighbours among others', [3, 900, 17, 18, 4021], [3, 17, 18, 900, 4021]],
    ['any order', [900, 3, 4021, 17], [3, 17, 900, 4021]],
    ['far apart', [1, 2 ** 31], [1, 2 ** 31]],
  ])('comes back sorted: %s', (_, ids, sorted) => {
    expect(Sim.unpack(Sim.pack(ids))).toEqual(sorted);
  });

  test.each([
    ['nothing', undefined],
    ['null', null],
    ['a number', 12],
    ['a list', ['a', 'b']],
    ['an object', { length: 3 }],
  ])('%s is no text, and stands for nobody', (_, junk) => {
    expect(Sim.unpack(junk)).toEqual([]);
  });

  test('text that is no list gives numbers all the same', () => {
    expect(Sim.unpack('!!.-.🙂. .z').every(Number.isFinite)).toBe(true);
  });

  test('endless text is cut off', () => {
    expect(Sim.unpack('1.'.repeat(1e5)).length).toBeLessThanOrEqual(2001);
  });
});

describe('how far a place is from a line', () => {
  test.each([
    ['beside the middle', [5, 3], [0, 0, 10, 0], 3],
    ['on it', [5, 0], [0, 0, 10, 0], 0],
    ['past the end', [13, 4], [0, 0, 10, 0], 5],
    ['before the start', [-3, -4], [0, 0, 10, 0], 5],
    ['beside a slanted one', [0, 10], [0, 0, 10, 10], Math.sqrt(50)],
    ['a line without length', [3, 4], [0, 0, 0, 0], 5],
  ] as const)('%s', (_, [x, y], [x1, y1, x2, y2], distance) => {
    expect(Sim.segDist(x, y, x1, y1, x2, y2)).toBeCloseTo(distance, 9);
  });
});

describe('who is on whose side', () => {
  const NOBODY = -1;
  test.each([
    ['everyone is their own ally', null, 0, 0, true],
    ['without teams the others are rivals', null, 0, 1, false],
    ['teammates are allies', [0, 1, 0, 1], 0, 2, true],
    ['the other team are rivals', [0, 1, 0, 1], 0, 1, false],
    ['nobody is no ally of a player', [0, 1, 0, 1], NOBODY, 0, false],
    ['nobody is on the side of nobody', null, NOBODY, NOBODY, true],
  ])('%s', (_, teams, one, other, allies) => {
    const state = aWar(teams);

    expect(Sim.ally(state, one, other)).toBe(allies);
    expect(Sim.ally(state, other, one)).toBe(allies);
  });
});

describe('a command that makes no sense', () => {
  const sent = (state: State, pid: number, command: unknown) => {
    const before = { mark: Sim.mark(state), all: JSON.stringify(state) };
    const answer = Sim.apply(state, pid, command);
    return { answer, before, after: { mark: Sim.mark(state), all: JSON.stringify(state) } };
  };

  test.each<[string, unknown]>([
    ['nothing', undefined],
    ['null', null],
    ['a number', 5],
    ['text', 'go'],
    ['an object', { 0: 'yield', length: 1 }],
    ['an empty list', []],
    ['an unknown order', ['zap', 1, 2]],
    ['a name every object has', ['constructor']],
    ['going nowhere', ['go']],
    ['going to no number', ['go', NaN, 100, '*']],
    ['going to infinity', ['go', Infinity, 100, '*']],
    ['going to text', ['go', '100', '100', '*']],
    ['going to a place that is text in one direction', ['go', '100', 100, '*']],
    ['going off the map to the left', ['go', -1, 300, '*']],
    ['going off the map at the top', ['go', 300, -1, '*']],
    ['going off the map to the right', ['go', aWar().w + 1, 300, '*']],
    ['going off the map at the bottom', ['go', 300, aWar().h + 1, '*']],
    ['putting up a base', ['put', 'base', 500, 500]],
    ['putting up a prototype', ['put', '__proto__', 500, 500]],
    ['a barracks nowhere', ['put', 'barracks']],
    ['a third card', ['pick', 2]],
    ['a card far beyond', ['pick', 7]],
    ['a card by text', ['pick', '0']],
    ['walls that are no list', ['wall', 'x']],
    ['giving up before the endgame', ['yield']],
  ])('is refused and changes nothing: %s', (_, command) => {
    const { answer, before, after } = sent(aWar(), 0, command);

    expect(answer).toBeNull();
    expect(after).toEqual(before);
  });

  test.each<[string, unknown[]]>([
    ['too long', [100, 100, 900, 900]],
    ['too short', [100, 100, 101, 100]],
    ['with an end missing', [100, 100, 120]],
    ['with text in it', [100, 100, '120', 100]],
    ['at no number', [NaN, 100, 120, 100]],
  ])('leaves out a piece of wall %s', (_, piece) => {
    const { before, after } = sent(aWar(), 0, ['wall', [piece]]);

    expect(after).toEqual(before);
  });

  test('sends nobody anywhere when the troops are no text', () => {
    const { answer, before, after } = sent(aWar(), 0, ['go', 100, 100, { a: 1 }]);

    expect(answer).toMatchObject({ n: 0 });
    expect(after).toEqual(before);
  });

  test.each([-1, 4, 99])('is refused from player %d, who is not in the war', (pid) => {
    const { answer, before, after } = sent(aWar(), pid, ['go', 100, 100, '*']);

    expect(answer).toBeNull();
    expect(after).toEqual(before);
  });
});
