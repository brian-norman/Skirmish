// Does good play beat bigger numbers? Staged battles, each fought many times over, and how often the attack or the stand has to work out.
// N=1000 fights each of them that many times.
import './other-rules.ts';
import { beforeAll, describe, expect, test } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import type { PlayerId, Point, State } from '../../../src/sim.ts';
import { addCopies, inDisc, levelWar, ofKind, run, send, STEP, troopsOf } from '../../support/staged-war.ts';

const TIMES = Number(process.env.N) || 160;
/** No battle lasts longer, in steps. */
const LONGEST = 2400;
const EAST = 0;
const WEST = Math.PI;

interface Army {
  owner: PlayerId;
  count: number;
  at: Point;
  facing: number;
  /** Where they run. Missing for those who hold their ground. */
  goal?: Point;
}
interface Battle {
  name: string;
  armies: Army[];
  /** How often player 0 has to win, in percent: at least and at most. */
  wins: [least: number, most: number];
  land?: Partial<State>;
  isInDoubleTime?: boolean;
}

/** Where most defenders stand, and most attackers go. */
const POST: Point = [700, 550];

const attack = (count: number, from: Point, goal = POST): Army => ({
  owner: 0,
  count,
  at: from,
  facing: EAST,
  goal,
});
/** They look west, where most attacks come from. */
const defence = (count: number, at = POST): Army => ({ owner: 1, count, at, facing: WEST });

/** An empty country with the troops it began with. Each round of a battle has a seed of its own. */
function battlefield(round: number): State {
  const s = levelWar({ players: 2, seed: round * 7 + 1 });
  s.walls = [];
  s.structs = [];
  return s;
}

const bothStand = (s: State) => Sim.troopCount(s, 0) > 0 && Sim.troopCount(s, 1) > 0;

/** Fights a battle once. Returns how many of player 0 are left, and of player 1. */
function fight({ armies, land, isInDoubleTime }: Battle, round: number) {
  const s = battlefield(round);
  const [model] = s.troops;
  s.troops = [];
  Object.assign(s, land);
  if (isInDoubleTime) s.players[0].rush = 1e9;
  for (const { owner, count, at, facing, goal } of armies) {
    const army = addCopies(s, model, owner, inDisc(count, at), { a: facing });
    if (goal) send(s, owner, army, goal);
  }

  for (let step = 0; step < LONGEST && bothStand(s); step++) {
    Sim.step(s, STEP);
    s.ev.length = 0;
  }
  return [Sim.troopCount(s, 0), Sim.troopCount(s, 1)];
}

/** How often player 0 wins a battle, in percent, and how many they have left then. One that is not decided counts half. */
function fightOften(battle: Battle) {
  let won = 0;
  let left = 0;
  for (let round = 0; round < TIMES; round++) {
    const [ours, theirs] = fight(battle, round);
    if (ours > 0 && theirs === 0) {
      won++;
      left += ours;
    } else if (ours > 0) {
      won += 0.5;
    }
  }
  return { percent: Math.round((won / TIMES) * 100), left: left / Math.max(1, won) };
}

function expectWins(battle: Battle) {
  const { percent, left } = fightOften(battle);
  const [least, most] = battle.wins;
  const result = `won ${percent}% (${least} to ${most} wanted), with ${left.toFixed(1)} left`;
  expect(percent, result).toBeGreaterThanOrEqual(least);
  expect(percent, result).toBeLessThanOrEqual(most);
}

describe('on open ground', () => {
  test.each<Battle>([
    {
      name: '20 walk up to 20, no run-up',
      armies: [attack(20, [610, 550]), defence(20)],
      wins: [8, 45],
    },
    { name: '20 charge 20', armies: [attack(20, [450, 550]), defence(20)], wins: [55, 80] },
    { name: '20 charge 20 from behind', armies: [attack(20, [950, 550]), defence(20)], wins: [85, 100] },
    {
      name: '20 charge 26 from two sides',
      armies: [attack(10, [450, 550]), attack(10, [950, 550]), defence(26)],
      wins: [60, 92],
    },
    {
      name: '24 charge 30 from two sides',
      armies: [attack(12, [700, 300]), attack(12, [700, 800]), defence(30)],
      wins: [30, 70],
    },
    { name: '20 charge 30 head on', armies: [attack(20, [450, 550]), defence(30)], wins: [3, 30] },
    {
      name: 'two charges meet, 20 against 20',
      armies: [attack(20, [450, 550]), { ...defence(20, [950, 550]), goal: POST }],
      wins: [40, 60],
    },
    {
      name: '20 stand against 40 charging',
      armies: [
        { owner: 0, count: 20, at: POST, facing: WEST },
        { ...attack(40, [450, 550]), owner: 1 },
      ],
      wins: [0, 6],
    },
    { name: '20 walk at 20', armies: [attack(20, [625, 550]), defence(20)], wins: [5, 40] },
  ])('$name', expectWins);
});

describe('double time turns a short dash into a charge', () => {
  const armies = [attack(20, [550, 550]), defence(20)];

  test.each<Battle>([
    { name: '20 dash at 20 close by', armies, wins: [15, 50] },
    { name: '20 dash at 20 close by, in double time', armies, wins: [55, 85], isInDoubleTime: true },
  ])('$name', expectWins);
});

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
