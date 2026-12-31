// Staged battles on hills, in forests, across rivers, and in an ambush. Open-ground battles are in battles.test.ts.
// N=1000 fights each of them that many times.
import './other-rules.ts';
import { beforeAll, describe, expect, test } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import type { Point, State } from '../../../src/sim.ts';
import { addCopies, inDisc, ofKind, run, send, STEP, troopsOf } from '../../support/staged-war.ts';
import {
  attack,
  battlefield,
  bothStand,
  defence,
  EAST,
  expectWins,
  LONGEST,
  POST,
  TIMES,
  WEST,
  type Battle,
} from './battlefield.ts';

describe('on a hill or in a forest', () => {
  const hill: Partial<State> = { hills: [[...POST, 95]] };
  const forest: Partial<State> = { woods: [[...POST, 95]] };

  test.each<Battle>([
    {
      name: '20 charge 20 up a hill',
      armies: [attack(20, [450, 550]), defence(20)],
      wins: [12, 40],
      land: hill,
    },
    {
      name: '30 charge 20 up a hill',
      armies: [attack(30, [450, 550]), defence(20)],
      wins: [55, 97],
      land: hill,
    },
    {
      name: '20 walk at 20 on a hill',
      armies: [attack(20, [625, 550]), defence(20)],
      wins: [0, 12],
      land: hill,
    },
    {
      name: '20 stand on a hill, 26 climb it',
      armies: [
        { owner: 0, count: 20, at: POST, facing: EAST },
        { ...defence(26, [950, 550]), goal: POST },
      ],
      wins: [35, 65],
      land: hill,
    },
    // As anywhere else: a forest only hides.
    {
      name: '20 charge 20 in a forest',
      armies: [attack(20, [450, 550]), defence(20)],
      wins: [50, 80],
      land: forest,
    },
  ])('$name', expectWins);
});

// A river is a line worth holding: those waiting on the bank stay out of it, and whoever wades up to them has no extra die.
describe('across a river', () => {
  const river: Point[] = [
    [560, -100],
    [560, 500],
    [560, 1400],
  ];
  const bank: Point = [608, 550];
  const armies = [attack(26, [380, 550], bank), defence(20, bank)];

  test.each<Battle>([
    { name: '26 wade at 20 on the bank', armies, wins: [40, 85], land: { river } },
    {
      name: '26 cross a bridge to 20 on the bank',
      armies,
      wins: [85, 100],
      land: { river, bridges: [[560, 550, 1, 0]] },
    },
  ])('$name', expectWins);
});

// It needs no rule of its own: whoever lets a column pass a forest and then falls on it hits it from behind.
describe('an ambush by 16 in a forest on 20 who walk past', () => {
  const result = { won: 0, mostExtraDice: 0 };

  /** Those in the forest attack once the column is past it, and keep after it. */
  function ambush(round: number) {
    const s = battlefield(round);
    const [model] = s.troops;
    s.troops = [];
    s.woods = [[...POST, 80]];
    const hidden = addCopies(s, model, 0, inDisc(16, POST), { a: WEST / 2 });
    const column = addCopies(s, model, 1, inDisc(20, [350, 680]), { a: WEST / 2 });
    send(s, 1, column, [1050, 680]);
    let isPast = false;
    for (let step = 0; step < LONGEST && bothStand(s); step++) {
      const left = troopsOf(s, 1);
      const x = left.reduce((sum, troop) => sum + troop.x, 0) / left.length;
      const y = left.reduce((sum, troop) => sum + troop.y, 0) / left.length;
      isPast ||= x > POST[0];
      const lead = left.some((troop) => troop.moving) ? 25 : 0;
      if (isPast && step % 20 === 0) send(s, 0, hidden, [x + lead, y]);
      for (const { a, b } of ofKind(run(s, STEP), 'duel')) {
        result.mostExtraDice = Math.max(result.mostExtraDice, a[2], b[2]);
      }
    }
    if (Sim.troopCount(s, 0) > 0 && Sim.troopCount(s, 1) === 0) result.won++;
  }

  beforeAll(() => {
    for (let round = 0; round < TIMES; round++) ambush(round);
  });

  test('usually wins', () => {
    expect(result.won / TIMES).toBeGreaterThan(0.75);
  });

  test('gives one extra die, however many reasons there are for one', () => {
    expect(result.mostExtraDice).toBe(1);
  });
});
