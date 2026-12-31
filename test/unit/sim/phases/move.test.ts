// Everyone's steps, one stage at a time.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import type { State, Troop } from '../../../../src/sim.ts';
import { move } from '../../../../src/sim/phases/move.ts';
import { addTroopWith, openField, run, SECOND, STEP } from './field.ts';

const { RULES } = Sim;
const { speed: SPEED } = RULES.troop;

function moveFor(s: State, seconds: number) {
  for (let i = 0; i < Math.round(seconds * SECOND); i++) {
    s.n++;
    s.t += STEP;
    run(s, move);
  }
}
/** On the way straight to the right from (500, 500). */
const walker = (s: State, more: Partial<Troop> = {}) =>
  addTroopWith(s, 0, 500, 500, { moving: true, tx: 1300, ty: 500, ...more });
const acrossTheWay = (s: State, owner: number, x: number, halfLength: number) => {
  for (let y = 500 - halfLength; y < 500 + halfLength; y += 40) Sim.addWall(s, owner, x, y, x, y + 40);
};

describe('the pace', () => {
  test('is the usual one on open ground, and adds to the run-up', () => {
    const s = openField();
    const troop = walker(s);

    moveFor(s, 1);

    expect(troop.x).toBeCloseTo(500 + SPEED);
    expect(troop.run).toBeCloseTo(SPEED);
  });

  test.each<[string, number, (s: State) => void]>([
    ['in double time', RULES.supply.rushSpeed, (s) => (s.players[0].rush = 1e9)],
    ['straight up a hill', RULES.hill.up, (s) => (s.hills = [[600, 500, 200]])],
    ['straight down a hill', RULES.hill.down, (s) => (s.hills = [[400, 500, 200]])],
    [
      'in the river',
      RULES.troop.wade,
      (s) =>
        (s.river = [
          [500, -100],
          [500, 1100],
        ]),
    ],
  ])('%s is %d times the usual', (_, times, prepare) => {
    const s = openField();
    prepare(s);
    const troop = walker(s);

    run(s, move);

    expect(troop.x - 500).toBeCloseTo(SPEED * times * STEP);
  });

  test('is not affected by the run-up being unknown, as in the oldest saves', () => {
    const s = openField();
    const troop = walker(s);
    delete troop.run;

    run(s, move);

    expect(troop.run).toBeCloseTo(SPEED * STEP);
  });
});

describe('an order', () => {
  test('is done at the goal', () => {
    const s = openField();
    const troop = walker(s, { tx: 530 });

    moveFor(s, 1);

    expect(troop.moving).toBe(false);
    expect(Math.abs(troop.x - 530)).toBeLessThan(4);
  });

  test('goes by way of its turns', () => {
    const s = openField();
    const troop = walker(s, {
      wp: [
        [500, 540],
        [520, 540],
      ],
    });

    moveFor(s, 0.5);
    expect(troop.x).toBeCloseTo(500);
    moveFor(s, 0.5);
    expect(troop.wp).toEqual([[520, 540]]);
    moveFor(s, 1);

    expect(troop.wp).toBeNull();
  });

  test('ends when a troop near the goal gets no nearer', () => {
    const s = openField();
    const troop = walker(s, { tx: 540, best: 0, stuck: 1.19 });

    run(s, move);

    expect(troop).toMatchObject({ moving: false, tx: 500, ty: 500 });
  });

  test('stops while a rival is in contact, whom a troop turns to face', () => {
    const s = openField();
    const troop = walker(s);
    addTroopWith(s, 1, 500, 515);

    run(s, move);

    expect(troop.a).toBeCloseTo(RULES.troop.turn * STEP);
    expect(troop.moving).toBe(true);
    expect(troop.x).toBe(500);
  });
});

describe('a troop without an order', () => {
  test('goes to a rival it sees, as long as that is near its post', () => {
    const s = openField();
    const guard = addTroopWith(s, 0, 500, 500, { alert: 1 });
    addTroopWith(s, 1, 500 + RULES.troop.sight - 5, 500);
    const away = addTroopWith(s, 0, 500, 800, { alert: 1, tx: 500 - RULES.troop.leash });
    addTroopWith(s, 1, 500 + RULES.troop.sight - 5, 800);

    run(s, move);

    expect(guard.x).toBeGreaterThan(500);
    expect(away.x).toBeLessThan(500);
  });

  test('stays out of the river even when pushed', () => {
    const s = openField();
    s.river = [
      [700, -100],
      [700, 1100],
    ];
    const bank = 700 - RULES.river.width / 2;
    const troop = addTroopWith(s, 0, bank - 0.1, 500, { aid: [bank + 30, 500, 1] });

    moveFor(s, 1);

    expect(Sim.inWater(s, troop.x, troop.y)).toBe(false);
  });
});

describe('a wall across the way', () => {
  test('of a rival stops a troop, which starts to break it', () => {
    const s = openField();
    acrossTheWay(s, 1, 540, 200);
    const troop = walker(s);

    moveFor(s, 2);

    expect(troop.x).toBeLessThan(540);
    expect(s.walls.map((wall) => wall.id)).toContain(troop.wall);
    expect(troop.run).toBe(0);
  });

  test('is walked through by its owner', () => {
    const s = openField();
    acrossTheWay(s, 0, 540, 200);
    const troop = walker(s);

    moveFor(s, 2);

    expect(troop.x).toBeCloseTo(500 + 2 * SPEED);
  });

  test('is walked round if its end is near', () => {
    const s = openField();
    acrossTheWay(s, 1, 540, 40);
    const troop = walker(s);

    moveFor(s, 5);

    expect(troop.x).toBeGreaterThan(550);
    expect(s.walls.every((wall) => wall.hp === RULES.wall.hp)).toBe(true);
  });
});

describe('deep water', () => {
  /** A lake to the right of x = 520. */
  function atALake() {
    const s = openField();
    s.lakes = [
      [
        [520, 300],
        [900, 300],
        [900, 700],
        [520, 700],
      ],
    ];
    return s;
  }

  test('is not entered', () => {
    const s = atALake();
    const troop = walker(s, { ty: 560 });

    moveFor(s, 2);

    expect(Sim.deep(s, troop.x, troop.y)).toBe(false);
    expect(troop.y).not.toBeCloseTo(500);
  });

  test('is left at once by whoever is in it', () => {
    const s = atALake();
    const troop = walker(s);
    troop.x = 700;

    run(s, move);

    expect(Sim.deep(s, troop.x, troop.y)).toBe(false);
  });
});

test('nobody leaves the map', () => {
  const s = openField();
  const troop = addTroopWith(s, 0, 20, 20, { moving: true, tx: -500, ty: -500 });

  moveFor(s, 2);

  expect([troop.x, troop.y]).toEqual([6, 6]);
});

test('what a troop stands on is taken in: a forest, and how high', () => {
  const s = openField();
  s.woods = [[500, 500, 80]];
  s.hills = [[500, 500, 100]];
  const troop = walker(s);
  const below = addTroopWith(s, 0, 700, 500);

  run(s, move);

  expect(troop).toMatchObject({ land: Sim.WOOD, high: RULES.hill.rings.length });
  expect(below).toMatchObject({ land: 0, high: 0 });
});
