// Attacks under way: wings, retreats, and when one is over.
import { describe, expect, test } from 'vitest';
import { followUpAttacks, setOut } from '../../../src/ai/attacks.ts';
import { lookAround } from '../../../src/ai/outlook.ts';
import type { Brain } from '../../../src/ai.ts';
import type { State, Struct, Troop } from '../../../src/sim.ts';
import { brain, building, duel, isGoingTo, troops } from './table.ts';

/** An attack of so many on a barracks 600 away from them. */
function attack(count: number, habits: Partial<Brain>) {
  const s = duel();
  const goal = building(s, 'barracks', 1, 1000, 1000);
  const band = troops(s, 0, count, 400, 1000);
  const mind = brain(habits);
  setOut(
    s,
    s.players[0],
    mind,
    goal,
    band.map((troop) => troop.id),
  );
  return { s, goal, band, mind };
}

function followUp(s: State, mind: Brain) {
  return followUpAttacks(s, s.players[0], s.players[0].plans!, mind, lookAround(s, s.players[0], mind));
}

const putAt = (list: Troop[], { x, y }: Pick<Struct, 'x' | 'y'>) => {
  for (const troop of list) Object.assign(troop, { x, y });
};

describe('setting out', () => {
  test('somebody without wings or retreats only marches', () => {
    const { s, goal, band } = attack(20, {});

    expect(band.every((troop) => isGoingTo(troop, goal, 100))).toBe(true);
    expect(s.players[0].plans).toBeUndefined();
  });

  test('nobody plans for a grey building', () => {
    const s = duel();
    const grey = building(s, 'barracks', -1, 1000, 1000);
    const band = troops(s, 0, 20, 400, 1000);

    setOut(
      s,
      s.players[0],
      brain({ wing: 0.4, flee: 2 }),
      grey,
      band.map((troop) => troop.id),
    );

    expect(s.players[0].plans).toBeUndefined();
  });

  test('a big attack sends a part of it round to the side', () => {
    const { s, goal } = attack(20, { wing: 0.4 });
    const [plan] = s.players[0].plans!;

    expect(plan.to).toBe(goal.id);
    expect(plan.ids).toHaveLength(20);
    expect(plan.wing).toHaveLength(8);
    expect(Math.hypot(plan.at![0] - goal.x, plan.at![1] - goal.y)).toBeCloseTo(170, -1);
    expect(plan.by).toBeGreaterThan(s.t);
  });

  test('a small one stays together', () => {
    const { s } = attack(13, { wing: 0.4 });

    expect(s.players[0].plans![0].wing).toEqual([]);
  });

  test('there is no wing where it would have to swim', () => {
    const s = duel();
    const goal = building(s, 'barracks', 1, 1000, 1000);
    const pond = (y: number): [number, number][] => [
      [850, y - 60],
      [1150, y - 60],
      [1150, y + 60],
      [850, y + 60],
    ];
    s.lakes = [pond(1150), pond(850)];
    const band = troops(s, 0, 20, 400, 1000);

    setOut(
      s,
      s.players[0],
      brain({ wing: 0.4 }),
      goal,
      band.map((troop) => troop.id),
    );

    expect(s.players[0].plans![0].wing).toEqual([]);
  });
});

describe('following up', () => {
  test('the wing turns in once half of it is in its place', () => {
    const { s, goal, band, mind } = attack(20, { wing: 0.4 });
    const [plan] = s.players[0].plans!;
    const wing = band.filter((troop) => plan.wing.includes(troop.id));
    const [x, y] = plan.at!;

    putAt(wing.slice(0, 3), { x, y });
    expect(followUp(s, mind), 'three of eight are not enough').toEqual(
      new Set(wing.map((troop) => troop.id)),
    );

    putAt(wing.slice(0, 4), { x, y });
    expect(followUp(s, mind)).toEqual(new Set());
    expect(wing.every((troop) => isGoingTo(troop, goal, 100))).toBe(true);
  });

  test('it turns in anyway when that takes too long', () => {
    const { s, mind } = attack(20, { wing: 0.4 });
    s.t = s.players[0].plans![0].by + 1;

    expect(followUp(s, mind)).toEqual(new Set());
    expect(s.players[0].plans).toHaveLength(1);
  });

  test('those who are far outnumbered go home', () => {
    const { s, goal, band, mind } = attack(5, { flee: 2 });
    putAt(band, { x: goal.x - 100, y: goal.y });
    troops(s, 1, 13, goal.x, goal.y);

    followUp(s, mind);

    expect(s.players[0].plans).toEqual([]);
    expect(band.every((troop) => isGoingTo(troop, s.structs[0], 100))).toBe(true);
  });

  test('unless the building is nearly theirs', () => {
    const { s, goal, band, mind } = attack(5, { flee: 2 });
    putAt(band, { x: goal.x - 100, y: goal.y });
    troops(s, 1, 13, goal.x, goal.y);
    Object.assign(goal, { capBy: 0, cap: 0.8 });

    followUp(s, mind);

    expect(s.players[0].plans).toHaveLength(1);
  });

  test.each([
    ['won', (s: State, goal: Struct) => (goal.o = 0)],
    ['wiped out', (s: State) => (s.troops = s.troops.slice(0, 2))],
    ['at a standstill', (s: State) => s.troops.forEach((troop) => (troop.moving = false))],
    ['pointless', (s: State, goal: Struct) => (s.structs = s.structs.filter((struct) => struct !== goal))],
  ])('an attack that is %s is forgotten', (_, happen) => {
    const { s, goal, mind } = attack(5, { flee: 2 });
    happen(s, goal);

    followUp(s, mind);

    expect(s.players[0].plans).toEqual([]);
  });
});
