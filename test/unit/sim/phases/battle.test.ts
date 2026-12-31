// Dice and blows at walls: the rules of a duel one by one, and what a wall takes.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import type { State, Troop } from '../../../../src/sim.ts';
import { battle, charging } from '../../../../src/sim/phases/battle.ts';
import { addTroopWith, eventsOf, loadDice, openField, run } from './field.ts';

const { RULES } = Sim;
const LEFT = Math.PI;
const FULL_RUN = RULES.charge.run;

/** Two rivals in contact, face to face, both holding their ground. `one` stands to the left, and rolls first. */
function faceOff(oneMore: Partial<Troop> = {}, otherMore: Partial<Troop> = {}, players = 2) {
  const s = openField(players);
  const one = addTroopWith(s, 0, 500, 500, oneMore);
  const other = addTroopWith(s, 1, 510, 500, { a: LEFT, ...otherMore });
  return { s, one, other };
}
type FaceOff = ReturnType<typeof faceOff>;

const fight = (s: State) => {
  run(s, battle);
  return eventsOf(s, 'duel')[0];
};
const addCastle = (s: State, owner: number) => Sim.addStruct(s, 'castle', owner, 500, 600);
const addLastStand = (s: State, owner: number) => {
  Sim.addStruct(s, 'base', owner, 500, 600);
  s.players[owner].stand = true;
};
const addRiver = (s: State) => {
  s.river = [
    [505, -100],
    [505, 1100],
  ];
};

describe('the roll', () => {
  test.each([
    { rolls: [5, 2], winner: 'one', w: 0 },
    { rolls: [2, 5], winner: 'the other', w: 1 },
  ])('the higher one wins: $rolls goes to $winner', ({ rolls, w }) => {
    const { s, one, other } = faceOff();
    loadDice(s, ...rolls);

    const duel = fight(s);

    const [winner, loser] = w === 0 ? [one, other] : [other, one];
    expect(duel).toMatchObject({ a: [0, rolls[0], 0, one.id], b: [1, rolls[1], 0, other.id], w });
    expect(s.troops).toEqual([winner]);
    expect(s.players[winner.o]).toMatchObject({ kills: 1, lost: 0 });
    expect(s.players[loser.o]).toMatchObject({ kills: 0, lost: 1 });
    expect(eventsOf(s, 'die')).toEqual([{ k: 'die', x: loser.x, y: loser.y, o: loser.o }]);
  });

  test('of two dice the best counts', () => {
    const { s } = faceOff();
    addCastle(s, 0);
    loadDice(s, 1, 6, 5);

    expect(fight(s)).toMatchObject({ a: [0, 6, 1, expect.any(Number)], w: 0 });
  });

  test('a pair fights once in a round', () => {
    const { s } = faceOff();
    loadDice(s, 3, 3);

    run(s, battle);

    expect(eventsOf(s, 'duel')).toHaveLength(1);
  });

  test('whoever has fallen fights nobody else in that round', () => {
    const { s } = faceOff();
    addTroopWith(s, 1, 490, 500);
    loadDice(s, 1, 6);

    run(s, battle);

    expect(eventsOf(s, 'duel')).toHaveLength(1);
  });
});

describe('an extra die', () => {
  const REASONS: { reason: string; scene: () => FaceOff }[] = [
    {
      reason: 'a castle nearby',
      scene: () => {
        const scene = faceOff();
        addCastle(scene.s, 0);
        return scene;
      },
    },
    { reason: 'higher ground', scene: () => faceOff({ high: 2 }, { high: 1 }) },
    { reason: 'a charge', scene: () => faceOff({ run: FULL_RUN }) },
    { reason: 'striking someone who faces elsewhere', scene: () => faceOff({}, { a: 0 }) },
    {
      reason: 'a last stand near the base',
      scene: () => {
        const scene = faceOff();
        addLastStand(scene.s, 0);
        return scene;
      },
    },
  ];

  test.each(REASONS)('is earned by $reason', ({ scene }) => {
    const { s } = scene();

    const duel = fight(s);

    expect(duel.a[2]).toBe(1);
    expect(duel.b[2]).toBe(0);
  });

  test('is not earned by standing equally high', () => {
    const { s } = faceOff({ high: 1 }, { high: 1 });

    expect(fight(s)).toMatchObject({ a: [0, expect.any(Number), 0, 1], b: [1, expect.any(Number), 0, 2] });
  });

  test('is not earned from a castle or a last stand too far away', () => {
    const { s } = faceOff();
    Sim.addStruct(s, 'castle', 0, 500, 500 + RULES.castle.aura + 1);
    Sim.addStruct(s, 'base', 0, 500, 500 + RULES.stand.aura + 1);
    s.players[0].stand = true;

    expect(fight(s).a[2]).toBe(0);
  });

  test('is never earned twice, whatever comes together', () => {
    const { s } = faceOff({ high: 2, run: FULL_RUN }, { a: 0 });
    addCastle(s, 0);
    addLastStand(s, 0);

    expect(fight(s).a[2]).toBe(RULES.mostDice - 1);
  });

  test.each(REASONS)('is not earned in the water, even by $reason', ({ scene }) => {
    const { s } = scene();
    addRiver(s);

    expect(fight(s).a[2]).toBe(0);
  });

  test('is earned on a bridge', () => {
    const { s } = faceOff({ run: FULL_RUN });
    addRiver(s);
    s.bridges = [[505, 500, 1, 0]];

    expect(fight(s).a[2]).toBe(1);
  });
});

// The rules in their order: every scene is a tie that the rule before it leaves open.
describe('a tie', () => {
  test('goes to whoever has two reasons for an extra die, even against a flank', () => {
    const { s, one } = faceOff({ a: LEFT, high: 1 });
    addCastle(s, 0);
    loadDice(s, 4, 1, 4, 1);

    const duel = fight(s);

    expect(duel).toMatchObject({ a: [0, 4, 1, one.id], w: 0, trump: true });
  });

  test('is not decided by one reason against none', () => {
    const { s } = faceOff({ high: 1 });
    loadDice(s, 4, 1, 4);

    expect(fight(s)).toMatchObject({ w: -1, trump: false });
  });

  test('is not decided by reasons when both have as many', () => {
    const { s } = faceOff({ high: 1, run: FULL_RUN }, { run: FULL_RUN });
    addCastle(s, 1);
    loadDice(s, 4, 1, 4, 1);

    expect(fight(s)).toMatchObject({ w: -1, trump: false });
  });

  test('goes to whoever strikes from the side, even on the move', () => {
    const { s } = faceOff({ moving: true }, { a: 0 });
    loadDice(s, 4, 1, 4);

    expect(fight(s)).toMatchObject({ w: 0, trump: false });
  });

  test('goes to whoever strikes from the side in the water, too, where it earns no die', () => {
    const { s } = faceOff({}, { a: 0 });
    addRiver(s);
    loadDice(s, 4, 4);

    expect(fight(s)).toMatchObject({ a: [0, 4, 0, 1], w: 0 });
  });

  test.each([
    { mover: 'one', oneMoves: true, w: 1 },
    { mover: 'the other', oneMoves: false, w: 0 },
  ])('goes to whoever holds their ground when $mover is on the move', ({ oneMoves, w }) => {
    const { s } = faceOff({ moving: oneMoves }, { moving: !oneMoves });
    loadDice(s, 4, 4);

    expect(fight(s).w).toBe(w);
  });

  test('is a draw when whoever holds their ground is charged', () => {
    const { s } = faceOff({ moving: true, run: FULL_RUN });
    loadDice(s, 4, 1, 4);

    expect(fight(s).w).toBe(-1);
    expect(s.troops).toHaveLength(2);
    expect(eventsOf(s, 'die')).toEqual([]);
  });

  test.each([true, false])('is a draw when both do the same: moving %s', (moving) => {
    const { s } = faceOff({ moving }, { moving });
    loadDice(s, 4, 4);

    expect(fight(s).w).toBe(-1);
  });
});

describe('a charge', () => {
  test.each([
    { who: 'anyone', run: FULL_RUN, expected: true },
    { who: 'anyone', run: FULL_RUN - 1, expected: false },
    { who: 'whoever drills', drill: true, run: FULL_RUN * 0.6, expected: true },
    { who: 'whoever drills', drill: true, run: FULL_RUN * 0.6 - 1, expected: false },
    { who: 'whoever is in double time', rush: 10, run: FULL_RUN * RULES.supply.rushRun, expected: true },
    {
      who: 'whoever is in double time',
      rush: 10,
      run: FULL_RUN * RULES.supply.rushRun - 1,
      expected: false,
    },
    { who: 'a troop from the oldest saves', run: undefined, expected: false },
  ])('of $who after a run of $run: $expected', ({ run: runUp, drill, rush, expected }) => {
    const s = openField();
    Object.assign(s.players[0], { drill, rush: rush ?? 0 });
    const troop = addTroopWith(s, 0, 500, 500, { run: runUp });

    expect(charging(s, troop)).toBe(expected);
  });

  test('is spent in a clash, and the rest of the run stays', () => {
    const { s, one, other } = faceOff({ run: FULL_RUN + 10 }, { run: 5 });
    loadDice(s, 4, 1, 4);

    run(s, battle);

    expect(one.run).toBe(10);
    expect(other.run).toBe(0);
  });
});

describe('a blow at a wall', () => {
  function atAWall(more: Partial<Troop> = {}) {
    const s = openField();
    const wall = Sim.addWall(s, 1, 510, 480, 510, 520);
    const troop = addTroopWith(s, 0, 500, 500, { moving: true, wall: wall.id, ...more });
    return { s, wall, troop };
  }
  /** The first step of round `n` of the war. */
  const roundStarts = (n: number) => n * RULES.battleTick * 30;

  test('takes one point, and tells who struck what', () => {
    const { s, wall, troop } = atAWall();

    run(s, battle);

    expect(wall.hp).toBe(RULES.wall.hp - 1);
    expect(eventsOf(s, 'hit')).toEqual([{ k: 'hit', x: 500, y: 500, o: 1, id: wall.id, by: troop.id }]);
  });

  test('takes more with siege power', () => {
    const { s, wall } = atAWall();
    s.players[0].siege = 10;

    run(s, battle);

    expect(wall.hp).toBe(RULES.wall.hp - RULES.final.raze);
  });

  test('comes every other round from whoever is idle and next to it', () => {
    const { s, wall } = atAWall({ moving: false, wall: 0 });

    for (let i = 0; i < 4; i++) {
      s.n = roundStarts(i);
      run(s, battle);
    }

    expect(wall.hp).toBe(RULES.wall.hp - 4 / RULES.troop.slack);
  });

  test.each([
    { who: 'the owner', team: [0, 1], owner: 0 },
    { who: 'a teammate', team: [0, 0], owner: 1 },
  ])('never comes from $who standing idle next to it', ({ team, owner }) => {
    const { s, wall } = atAWall({ moving: false, wall: 0 });
    s.players.forEach((player, i) => (player.team = team[i]));
    wall.o = owner;

    for (let i = 0; i < 4; i++) {
      s.n = roundStarts(i);
      run(s, battle);
    }

    expect(wall.hp).toBe(RULES.wall.hp);
  });

  test('breaks it when it was the last it could take, and nobody strikes it after that', () => {
    const { s, wall } = atAWall();
    addTroopWith(s, 0, 500, 505, { moving: true, wall: wall.id });
    wall.hp = 1;

    run(s, battle);

    expect(s.walls).toEqual([]);
    expect(eventsOf(s, 'hit')).toHaveLength(1);
    expect(eventsOf(s, 'break')).toEqual([{ k: 'break', x: 510, y: 500, o: 1 }]);
  });

  test('that breaks it leaves its plan with an owner who mends', () => {
    const { s, wall } = atAWall();
    s.players[1].mends = true;
    wall.hp = 1;

    run(s, battle);

    expect(s.players[1].rubble).toEqual([[510, 480, 510, 520]]);
  });

  test('does not come from whoever has a rival in contact', () => {
    const { s, wall } = atAWall();
    addTroopWith(s, 1, 490, 500);

    run(s, battle);

    expect(wall.hp).toBe(RULES.wall.hp);
  });
});
