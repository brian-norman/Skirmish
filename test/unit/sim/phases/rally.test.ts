// What idle troops do by themselves. Whole scenes are in test/unit/fights/, and here is who is sent where.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import { rally } from '../../../../src/sim/phases/rally.ts';
import { addTroopWith, openField, run } from './field.ts';

const { RULES } = Sim;

describe('help', () => {
  /** A rival at a barracks of player 0. */
  function raid(rivalMore = {}) {
    const s = openField(3);
    Sim.addStruct(s, 'barracks', 0, 500, 500);
    const rival = addTroopWith(s, 1, 560, 500, rivalMore);
    return { s, rival };
  }

  test('comes from the nearest, so many to each rival', () => {
    const { s } = raid();
    const far = addTroopWith(s, 0, 300, 500);
    const near = addTroopWith(s, 0, 480, 500);
    const next = addTroopWith(s, 0, 400, 500);

    run(s, rally);

    expect(RULES.troop.helpers).toBe(2);
    expect(near.aid).toEqual([560, 500, 0]);
    expect(next.aid).toEqual([560, 500, 0]);
    expect(far.aid).toBeNull();
  });

  test.each([
    ['somebody with an order', 0, { moving: true }],
    ['somebody whose post is too far away', 0, { tx: 560 - RULES.troop.help }],
    ['a player who has no part in it', 2, {}],
  ])('does not come from %s', (_, owner, more) => {
    const { s } = raid();
    const troop = addTroopWith(s, owner, 450, 500, more);

    run(s, rally);

    expect(troop.aid).toBeNull();
  });

  test('does not come from those who are busy opening a crate', () => {
    const { s } = raid();
    s.drops.push({ id: s.next++, k: 'rush', x: 400, y: 500, at: 0, capBy: 0, cap: 0.5 });
    const busy = addTroopWith(s, 0, 410, 500);
    const free = addTroopWith(s, 0, 300, 500);

    run(s, rally);

    expect(busy.aid).toBeNull();
    expect(free.aid).not.toBeNull();
  });

  test('comes to a teammate', () => {
    const { s } = raid();
    s.players[2].team = 0;
    const friend = addTroopWith(s, 2, 450, 500);

    run(s, rally);

    expect(friend.aid).toEqual([560, 500, 0]);
  });

  test('knows that a rival is wading across', () => {
    const { s, rival } = raid({ moving: true });
    s.river = [
      [rival.x, -100],
      [rival.x, 1100],
    ];
    const troop = addTroopWith(s, 0, 450, 500);

    run(s, rally);

    expect(troop.aid).toEqual([560, 500, 1]);
  });

  test('is over when there is no more trouble', () => {
    const s = openField();
    const troop = addTroopWith(s, 0, 450, 500, { aid: [560, 500, 0], raze: 7 });

    run(s, rally);

    expect(troop).toMatchObject({ aid: null, raze: 0 });
  });
});

describe('walls pulled down in peace', () => {
  test('are the nearest rival ones near the post', () => {
    const s = openField();
    Sim.addWall(s, 1, 500, 580, 540, 580);
    const near = Sim.addWall(s, 1, 500, 540, 540, 540);
    Sim.addWall(s, 0, 500, 510, 540, 510);
    const troop = addTroopWith(s, 0, 520, 500);

    run(s, rally);

    expect(troop.raze).toBe(near.id);
  });

  test.each([
    { away: RULES.troop.raze - 1, isRazed: true },
    { away: RULES.troop.raze, isRazed: false },
  ])('are at most so far from it: $away is $isRazed', ({ away, isRazed }) => {
    const s = openField();
    const wall = Sim.addWall(s, 1, 500, 500 + away, 540, 500 + away);
    const troop = addTroopWith(s, 0, 520, 500);

    run(s, rally);

    expect(troop.raze).toBe(isRazed ? wall.id : 0);
  });

  test('can wait while there is trouble', () => {
    const s = openField();
    const wall = Sim.addWall(s, 1, 500, 540, 540, 540);
    Sim.addStruct(s, 'barracks', 0, 500, 400);
    addTroopWith(s, 1, 560, 400);
    const troop = addTroopWith(s, 0, 520, 500, { raze: wall.id });

    run(s, rally);

    expect(troop.aid).not.toBeNull();
    expect(troop.raze).toBe(0);
  });
});
