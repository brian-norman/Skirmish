// The wagon, in staged scenes and in whole wars. Single steps of one are in sim/phases/wagons.test.ts.
import { beforeAll, describe, expect, test } from 'vitest';
import * as AI from '../../src/ai.ts';
import { lengthOf } from '../../src/sim/exact-math.ts';
import * as Sim from '../../src/sim.ts';
import type { Drop, PlayerId, Point, State, Struct } from '../../src/sim.ts';
import {
  addLandedDrop,
  addTroops,
  baseOf,
  distance,
  emptyPlain,
  inRows,
  middleOf,
  ofKind,
  run,
  savedAndLoaded,
  SECOND,
  STEP,
  strayed,
  troopsOf,
} from '../support/staged-war.ts';

const { RULES, NOBODY } = Sim;
const TWO_TEAMS = [0, 0, 1, 1];

/** Bare ground on which nobody trains troops, with a wagon in the middle. */
function plainWithWagon(options: { players?: number; teams?: number[] } = {}) {
  const s = emptyPlain({ players: 2, seed: 7, ...options });
  return { s, wagon: addLandedDrop(s, 'wagon', middleOf(s)) };
}

/** So many troops round a place. */
const gather = (s: State, owner: PlayerId, count: number, { x, y }: { x: number; y: number }) =>
  addTroops(s, owner, inRows(count, [x - 26, y - 13], 5));

describe('on its way', () => {
  test('troops hitch up and walk it home, where more climb out', () => {
    const { s, wagon } = plainWithWagon();
    const base = baseOf(s, 0);
    const startX = wagon.x;
    const far = distance(base, wagon);
    gather(s, 0, 6, wagon);

    // It stands still while they hitch up.
    run(s, RULES.wagon.hitch - 0.5);
    expect(wagon.x).toBe(startX);
    expect(wagon.cap).toBeGreaterThan(0);

    // Then it goes towards their base, and those beside it walk along.
    run(s, 6);
    expect(distance(base, wagon)).toBeLessThan(far - 60);
    expect(s.troops.filter((troop) => distance(troop, wagon) >= RULES.supply.r)).toEqual([]);

    const happened = run(s, 90, () => s.drops.length === 0);
    expect(ofKind(happened, 'open')).toEqual([expect.objectContaining({ kind: 'wagon', o: 0 })]);
    expect(Sim.troopCount(s, 0)).toBe(6 + RULES.wagon.troops);
  });

  test('left alone it stops where it is, and is gone after a while', () => {
    const { s, wagon } = plainWithWagon();
    gather(s, 0, 4, wagon);
    run(s, 8);
    const { x } = wagon;

    s.troops = [];
    run(s, 5);
    expect(wagon.capBy).toBe(NOBODY);
    expect(Math.abs(wagon.x - x)).toBeLessThan(1);

    run(s, RULES.wagon.life + 1);
    expect(s.drops).toEqual([]);
  });

  test('a fight in its ring stops it, and whoever drives the others off takes it to their own base', () => {
    const { s, wagon } = plainWithWagon();
    const base = baseOf(s, 1);
    gather(s, 0, 4, wagon);
    run(s, 8);
    const { x } = wagon;
    const far = distance(base, wagon);

    gather(s, 1, 4, { x: wagon.x + 50, y: wagon.y });
    run(s, 0.4);
    expect(wagon.mixed).toBe(true);
    expect(Math.abs(wagon.x - x)).toBeLessThan(1);

    s.troops = troopsOf(s, 1);
    if (s.troops.length === 0) gather(s, 1, 4, wagon);
    const happened = run(s, 8);
    expect(ofKind(happened, 'haul')).toEqual([expect.objectContaining({ o: 1, was: 0 })]);
    expect(distance(base, wagon)).toBeLessThan(far - 40);
  });

  test('where it will be can be told in advance', () => {
    const { s, wagon } = plainWithWagon();
    gather(s, 0, 8, wagon);
    run(s, 8);
    const { x, y } = Sim.whither(wagon, 4);

    run(s, 4);

    expect(distance(wagon, { x, y })).toBeLessThan(8);
  });

  test('troops sent elsewhere leave it behind', () => {
    const { s, wagon } = plainWithWagon();
    gather(s, 0, 8, wagon);
    run(s, 12);

    Sim.apply(s, 0, ['go', wagon.x + 300, wagon.y, '*']);
    run(s, 6);

    expect(wagon.capBy).toBe(NOBODY);
  });

  test('teammates walk it together, and one goes on when the other falls', () => {
    const { s, wagon } = plainWithWagon({ players: 4, teams: TWO_TEAMS });
    gather(s, 0, 3, { x: wagon.x - 20, y: wagon.y });
    run(s, 5);
    gather(s, 1, 3, { x: wagon.x + 20, y: wagon.y });
    run(s, 2);
    expect(wagon).toMatchObject({ mixed: false, capBy: 0 });

    s.troops = troopsOf(s, 1);
    run(s, 1);

    expect(wagon).toMatchObject({ capBy: 1, cap: 1 });
  });

  test('a war that is saved meanwhile goes on exactly alike', () => {
    const { s, wagon } = plainWithWagon();
    gather(s, 0, 6, wagon);
    run(s, 8);
    const loaded = savedAndLoaded(s);

    run(s, 20);
    run(loaded, 20);

    expect(Sim.mark(loaded)).toBe(Sim.mark(s));
  });
});

describe('a wall across its way', () => {
  interface Roadblock {
    s: State;
    wagon: Drop;
    /** The way home, one unit long. */
    way: Point;
    /** The middle of the wall, or where it would be. */
    middle: Point;
  }
  /** So many troops walk a wagon to the base of player 0, and 90 further on there is a wall of `wallOwner`, if anybody. */
  function roadblock(count: number, wallOwner: PlayerId | null, teams?: number[]): Roadblock {
    const { s, wagon } = plainWithWagon(teams && { players: teams.length, teams });
    const base: Struct = baseOf(s, 0);
    const length = lengthOf(base.x - wagon.x, base.y - wagon.y);
    const way: Point = [(base.x - wagon.x) / length, (base.y - wagon.y) / length];
    const [alongX, alongY] = way;
    const x = wagon.x + alongX * 90;
    const y = wagon.y + alongY * 90;
    gather(s, 0, count, wagon);
    if (wallOwner !== null) {
      Sim.addWall(s, wallOwner, x - alongY * 20, y + alongX * 20, x + alongY * 20, y - alongX * 20);
    }
    return { s, wagon, way, middle: [x, y] };
  }

  /** How many seconds it takes until the wagon is 25 past the wall, or 120 at most. */
  function secondsToPass(count: number, wallOwner: PlayerId | null, teams?: number[]) {
    const { s, wagon, way, middle } = roadblock(count, wallOwner, teams);
    const past = () => (wagon.x - middle[0]) * way[0] + (wagon.y - middle[1]) * way[1];
    let steps = 0;
    run(s, 120, () => {
      steps++;
      return past() >= 25;
    });
    return steps / SECOND;
  }

  test('a rival one holds it up, for longer with fewer beside it', () => {
    const free = secondsToPass(10, null);
    const withTen = secondsToPass(10, 1);
    const withFour = secondsToPass(4, 1);

    expect(withTen).toBeGreaterThan(free + 5);
    expect(withTen).toBeLessThan(free + 20);
    expect(withFour).toBeGreaterThan(withTen + 5);
    expect(withFour).toBeLessThan(60);
  });

  test.each([
    { whose: 'your own', wallOwner: 0, teams: undefined },
    { whose: "a teammate's", wallOwner: 1, teams: TWO_TEAMS },
  ])('$whose lets it through', ({ wallOwner, teams }) => {
    const free = secondsToPass(10, null, teams);

    expect(Math.abs(secondsToPass(10, wallOwner, teams) - free)).toBeLessThan(0.5);
  });

  test('whoever built it comes to see who is at their wall', () => {
    const { s, wagon, way } = roadblock(6, 1);
    const [alongX, alongY] = way;
    const builders = gather(s, 1, 8, { x: wagon.x + alongY * 200, y: wagon.y - alongX * 200 });

    run(s, 14);

    const haveLeftTheirPost = builders.some((troop) => s.troops.includes(troop) && strayed(troop) > 40);
    const haveFought = Sim.troopCount(s, 0) < 6;
    expect(haveLeftTheirPost || haveFought).toBe(true);
  });

  test('a war that is saved while it stands there goes on exactly alike', () => {
    const { s, wagon } = roadblock(6, 1);
    run(s, 60, () => !!wagon.bar);
    expect(wagon.bar).toBeTruthy();
    const loaded = savedAndLoaded(s);

    run(s, 20);
    run(loaded, 20);

    expect(Sim.mark(loaded)).toBe(Sim.mark(s));
  });
});

test.each<{ where: string; players: number; war: Partial<Record<'mission' | 'coach', object>> }>([
  { where: 'in the campaign', players: 4, war: { mission: { id: 'bridge' } } },
  { where: 'in the first war', players: 4, war: { coach: {} } },
  { where: 'with three players', players: 3, war: {} },
])('none comes down $where', ({ players, war }) => {
  const s = emptyPlain({ players, seed: 7 });
  Object.assign(s, war);
  s.nextDrop = 1;
  const kinds: string[] = [];

  run(s, 8 * RULES.daySeconds, () => {
    kinds.push(...s.drops.map((drop) => drop.k));
    s.drops.length = 0;
  });

  expect(kinds.length).toBeGreaterThan(0);
  expect(kinds).not.toContain('wagon');
});

describe('in eight whole wars between computers', () => {
  const seen = { warsThatEnded: 0, broughtHome: 0, robbedOnTheWay: 0 };

  beforeAll(() => {
    for (let i = 0; i < 8; i++) {
      const s = Sim.create({ players: 4, seed: 40 + i, human: false });
      while (s.over === null && s.day < 25) {
        const happened = run(s, STEP);
        AI.step(s, STEP);
        seen.broughtHome += ofKind(happened, 'open').filter((event) => event.kind === 'wagon').length;
        seen.robbedOnTheWay += ofKind(happened, 'haul').filter(({ was, o }) => was >= 0 && was !== o).length;
      }
      if (s.over !== null) seen.warsThatEnded++;
    }
  });

  test('all of them end', () => {
    expect(seen.warsThatEnded).toBe(8);
  });

  test('some wagons are brought home', () => {
    expect(seen.broughtHome).toBeGreaterThan(3);
  });

  test('some are robbed on the way', () => {
    expect(seen.robbedOnTheWay).toBeGreaterThan(0);
  });
});
