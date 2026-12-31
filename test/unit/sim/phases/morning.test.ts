// What a new day brings: offers, walls, and what is mended or worn.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import { morning } from '../../../../src/sim/phases/morning.ts';
import { eventsOf, makeScriptedMission, openField } from './field.ts';

const { RULES } = Sim;

describe('the offer', () => {
  test('is the same for everyone, and is two different things', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const s = openField(3);
      s.rng = seed;

      morning(s);

      const [first, second] = s.players[0].offer!;
      expect(first).not.toBe(second);
      expect(s.players.map((player) => player.offer)).toEqual(Array(3).fill([first, second]));
    }
  });

  test('is what was announced a day before', () => {
    const s = openField();
    s.morrow = ['strike', 'castle'];

    morning(s);
    const announced = s.morrow;
    expect(s.players[0].offer).toEqual(['strike', 'castle']);
    morning(s);

    expect(s.players[0].offer).toEqual(announced);
  });

  test('has an airstrike in it one time in four', () => {
    const s = openField();
    let strikes = 0;
    for (let day = 0; day < 2000; day++) {
      morning(s);
      if (s.players[0].offer!.includes('strike')) strikes++;
    }

    expect(strikes / 2000).toBeCloseTo(0.25, 1);
  });
});

describe('at dawn', () => {
  test('everyone in the war gets walls', () => {
    const s = openField(3);
    s.players[2].alive = false;

    morning(s);

    const walls = s.players.map((player) => player.inv.wall - RULES.startKit.wall);
    expect(walls).toEqual([RULES.dailyWalls, RULES.dailyWalls, 0]);
    expect(s.players[2].offer).toBeNull();
    expect(eventsOf(s, 'day')).toHaveLength(1);
  });

  test('nobody gets walls in the endgame', () => {
    const s = openField();
    s.final = 0;

    morning(s);

    expect(s.players[0].inv.wall).toBe(RULES.startKit.wall);
    expect(s.players[0].offer).not.toBeNull();
  });

  test.each([
    { war: 'an ordinary war', final: null, isMission: false, wear: RULES.wall.wear },
    { war: 'the endgame', final: 0, isMission: false, wear: RULES.final.wear },
    { war: 'a scripted mission', final: null, isMission: true, wear: 0 },
    { war: 'the endgame of a scripted mission', final: 0, isMission: true, wear: RULES.final.wear },
  ])('walls in the open lose $wear in $war', ({ final, isMission, wear }) => {
    const s = openField();
    s.final = final;
    if (isMission) makeScriptedMission(s);
    const wall = Sim.addWall(s, 0, 500, 500, 540, 500);

    morning(s);

    expect(wall.hp).toBe(RULES.wall.hp - wear);
  });

  test('whoever makes a last stand gets the gate round their base mended', () => {
    const s = openField();
    for (const player of s.players) Sim.addStruct(s, 'base', player.id, 300 + 700 * player.id, 500);
    s.players[1].stand = true;

    morning(s);

    expect(s.walls).toHaveLength(RULES.gate.segments);
    expect(s.walls.every((wall) => wall.o === 1)).toBe(true);
  });

  test.each([
    { war: 'an ordinary war', final: null, isMission: false, walls: 1 },
    { war: 'the endgame', final: 0, isMission: false, walls: 0 },
    { war: 'the endgame of a scripted mission', final: 0, isMission: true, walls: 1 },
  ])('whoever mends gets $walls of 1 broken wall back in $war', ({ final, isMission, walls }) => {
    const s = openField();
    s.final = final;
    if (isMission) makeScriptedMission(s);
    Object.assign(s.players[0], { mends: true, rubble: [[500, 500, 540, 500]] });

    morning(s);

    expect(s.walls).toHaveLength(walls);
  });
});
