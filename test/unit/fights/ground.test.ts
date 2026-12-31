// What a river, a hill, a forest and a bridge do to those who come to them.
import './other-rules.ts';
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import type { Bridge, Circle, Point } from '../../../src/sim.ts';
import {
  addCopies,
  addQuietBuilding,
  inRows,
  levelWar,
  ofKind,
  run,
  savedAndLoaded,
  SECOND,
  send,
  STEP,
  troopsOf,
} from '../../support/staged-war.ts';

const WE = 0;
const THEY = 1;

/** Level ground without anything on it, and a troop to make others like. */
function bareGround(seed = 7) {
  const s = levelWar({ players: 2, seed });
  const [model] = s.troops;
  Object.assign(s, { walls: [], structs: [], troops: [] });
  return { s, model };
}

describe('a river is a line worth holding', () => {
  interface Crossing {
    /** Where our six set out, or stand. */
    from: Point;
    goal?: Point;
    /** A barracks of theirs. */
    barracks?: Point;
    seed?: number;
  }

  /** Twelve of theirs stand idle on the right bank for half a minute, and six of ours do something about it. */
  function crossing({ from, goal, barracks, seed }: Crossing) {
    const { s, model } = bareGround(seed);
    s.river = [
      [560, -100],
      [560, 500],
      [560, 1400],
    ];
    if (barracks) addQuietBuilding(s, 'barracks', THEY, barracks);
    addCopies(s, model, THEY, inRows(12, [625, 510], 2));
    const ours = addCopies(s, model, WE, inRows(6, from, 2));
    if (goal) send(s, WE, ours, goal);

    const seen = { stepsWading: 0, mostOfThemInWater: 0, mostExtraDiceInWater: 0 };
    const isWet = ({ x, y }: { x: number; y: number }) => Sim.inWater(s, x, y);
    run(s, 30, () => {
      if (troopsOf(s, WE).some((troop) => troop.moving && isWet(troop))) seen.stepsWading++;
      seen.mostOfThemInWater = Math.max(seen.mostOfThemInWater, troopsOf(s, THEY).filter(isWet).length);
      for (const { a, b } of ofKind(s.ev, 'duel')) {
        for (const [, , extraDice, id] of [a, b]) {
          const fighter = s.troops.find((troop) => troop.id === id);
          if (fighter && isWet(fighter)) {
            seen.mostExtraDiceInWater = Math.max(seen.mostExtraDiceInWater, extraDice);
          }
        }
      }
    });
    return { s, ...seen };
  }

  test('idle troops wait on the bank for rivals who wade across', () => {
    const { stepsWading, mostOfThemInWater } = crossing({ from: [400, 520], goal: [660, 540] });

    expect(stepsWading).toBeGreaterThan(30);
    expect(mostOfThemInWater).toBe(0);
  });

  test('nobody in the water rolls an extra die', () => {
    expect(crossing({ from: [400, 520], goal: [660, 540] }).mostExtraDiceInWater).toBe(0);
  });

  test('idle troops leave those on the other bank alone', () => {
    const { s, mostOfThemInWater } = crossing({ from: [505, 510] });

    expect(mostOfThemInWater).toBe(0);
    expect(Sim.troopCount(s, WE)).toBe(6);
  });

  test('idle troops go in to save a building from rivals who stand in the river', () => {
    let saved = 0;
    for (let round = 0; round < 40; round++) {
      const { s } = crossing({ from: [565, 510], barracks: [630, 480], seed: round * 7 + 1 });
      if (s.structs[0].o === THEY && Sim.troopCount(s, WE) === 0) saved++;
    }

    expect(saved).toBeGreaterThan(28);
  });
});

// Only up and down the slope, not along it.
describe('on a hill', () => {
  const RADIUS = 95;
  const [HILL_X, HILL_Y]: Point = [700, 550];
  const HILL: Circle[] = [[HILL_X, HILL_Y, RADIUS]];
  const FLAT: Circle[] = [];
  /** Where it is steep, on the left. */
  const FOOT = HILL_X - RADIUS;
  const EDGE_OF_TOP = HILL_X - RADIUS * 0.4;

  /** How many seconds a troop takes from one place to another, both at the height of the middle. */
  function secondsFrom(from: number, to: number, hills: Circle[]) {
    const { s, model } = bareGround();
    s.hills = hills;
    const [troop] = addCopies(s, model, WE, [[from, HILL_Y]], { run: 0 });
    send(s, WE, [troop], [to, HILL_Y]);
    let steps = 0;
    run(s, 30, () => {
      steps++;
      return !troop.moving;
    });
    return steps / SECOND;
  }
  const expectSameTime = (seconds: number, expected: number) =>
    expect(Math.abs(seconds - expected)).toBeLessThan(0.1);

  test('climbing is slow', () => {
    const flat = secondsFrom(FOOT, EDGE_OF_TOP, FLAT);

    expectSameTime(secondsFrom(FOOT, EDGE_OF_TOP, HILL), flat / Sim.RULES.hill.up);
  });

  test('coming down is fast', () => {
    const flat = secondsFrom(FOOT, EDGE_OF_TOP, FLAT);

    expectSameTime(secondsFrom(EDGE_OF_TOP, FOOT, HILL), flat / Sim.RULES.hill.down);
  });

  test('the top is level', () => {
    expectSameTime(secondsFrom(HILL_X - 20, HILL_X + 20, HILL), secondsFrom(HILL_X - 20, HILL_X + 20, FLAT));
  });

  // `quickest` does not know of hills, so there must be no need to go round one.
  test('going over the top takes hardly longer than the same way on the flat', () => {
    const over = secondsFrom(FOOT, HILL_X + RADIUS, HILL);

    expect(over / secondsFrom(FOOT, HILL_X + RADIUS, FLAT)).toBeLessThan(1.15);
  });
});

describe('a forest', () => {
  const FOREST: Circle = [600, 500, 60];

  /** One of ours in the middle of it, and one of theirs above it. */
  function hiding() {
    const { s, model } = bareGround();
    s.woods = [FOREST];
    const [ours] = addCopies(s, model, WE, [[600, 500]], { moving: false });
    const [theirs] = addCopies(s, model, THEY, [[600, 400]], { moving: false });
    run(s, STEP);
    return { s, ours, theirs };
  }

  test('hides whoever is inside, from rivals only', () => {
    const { s, ours, theirs } = hiding();

    expect(Sim.hidden(s, ours, THEY)).toBe(true);
    expect(Sim.hidden(s, ours, WE)).toBe(false);
    expect(Sim.hidden(s, theirs, WE)).toBe(false);
  });

  test('hides nobody from a rival who is close', () => {
    const { s, ours, theirs } = hiding();

    theirs.y = 460;

    expect(Sim.hidden(s, ours, THEY)).toBe(false);
  });

  test('has no room for a building among its trees', () => {
    const { s } = hiding();
    s.players[WE].inv.barracks = 1;
    s.troops = [];

    expect(Sim.blockedAt(s, WE, 'barracks', 600, 500)).not.toBe('');
    expect(Sim.blockedAt(s, WE, 'barracks', 600, 400)).toBe('');
  });
});

describe('thirty who are sent across a river', () => {
  /** How long it takes until all are across, and for how long each of them is in the water, in seconds. */
  function cross(...bridges: Bridge[]) {
    const { s, model } = bareGround();
    s.river = [
      [700, -100],
      [700, 500],
      [700, 1400],
    ];
    s.bridges = bridges;
    addCopies(s, model, WE, inRows(30, [450, 500], 6));
    Sim.apply(s, WE, ['go', 950, 530, '*']);
    let steps = 0;
    let stepsInWater = 0;
    run(s, 60, () => {
      steps++;
      stepsInWater += s.troops.filter((troop) => Sim.inWater(s, troop.x, troop.y)).length;
      return s.troops.every((troop) => troop.x >= 760);
    });
    return { seconds: steps / SECOND, secondsInWater: stepsInWater / SECOND / 30 };
  }

  test('take a bridge that is near', () => {
    const wading = cross();
    const byBridge = cross([700, 600, 1, 0]);

    expect(byBridge.seconds).toBeLessThan(wading.seconds + 1);
    expect(byBridge.secondsInWater).toBeLessThan(0.5);
  });

  test('wade when the bridge is too far', () => {
    const wading = cross();
    const withBridgeFarAway = cross([700, 1000, 1, 0]);

    expect(Math.abs(withBridgeFarAway.seconds - wading.seconds)).toBeLessThan(0.5);
  });
});

test('a war that was saved before there were forests, hills and bridges carries on', () => {
  const saved: Sim.SavedState = savedAndLoaded(Sim.create({ players: 4, seed: 3 }));
  for (const name of ['woods', 'hills', 'bridges'] as const) delete saved[name];
  for (const troop of saved.troops) delete troop.land;

  const s = Sim.fit(saved);
  Sim.apply(s, WE, ['go', 900, 700, '*']);
  run(s, 30);

  expect(Sim.mark(s)).toSatisfy(Number.isFinite);
  expect(s.troops.length).toBeGreaterThan(0);
  expect(s.troops.filter((troop) => !Number.isFinite(troop.x + troop.y))).toEqual([]);
});
