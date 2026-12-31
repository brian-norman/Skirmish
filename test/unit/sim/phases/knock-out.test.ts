// Leaving the war: what is left of somebody, who gets the credit, and who has won.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import type { State } from '../../../../src/sim.ts';
import { concede, knockOut } from '../../../../src/sim/phases/knock-out.ts';
import { addTroops, addTroopWith, eventsOf, openField } from './field.ts';

const { NOBODY } = Sim;

function fieldWithBases(players: number, teams?: number[]) {
  const s = openField(players, teams);
  const bases = s.players.map((player) => Sim.addStruct(s, 'base', player.id, 200 + 300 * player.id, 500));
  return { s, bases };
}

describe('losing the last base', () => {
  test('leaves nothing of a player', () => {
    const { s, bases } = fieldWithBases(3);
    Object.assign(s.players[1], {
      stand: true,
      siege: 100,
      offer: ['castle', 'wall'],
      rubble: [[1, 2, 3, 4]],
    });
    s.crown = 1;
    addTroops(s, 1, 2, 500, 400);
    const survivor = addTroopWith(s, 0, 200, 400);
    Sim.addWall(s, 1, 450, 450, 480, 450);
    const wall = Sim.addWall(s, 0, 150, 450, 180, 450);
    bases[1].o = 0; // `capture` has handed it over

    knockOut(s, 1, 0, bases[1]);

    expect(s.players[1]).toMatchObject({
      alive: false,
      stand: false,
      siege: 0,
      offer: null,
      rubble: [],
      inv: { barracks: 0, castle: 0, wall: 0, strike: 0 },
      place: 3,
      by: 0,
    });
    expect(s.crown).toBe(NOBODY);
    expect(s.troops).toEqual([survivor]);
    expect(s.walls).toEqual([wall]);
    expect(eventsOf(s, 'die')).toHaveLength(2);
    expect(eventsOf(s, 'out')).toEqual([{ k: 'out', who: 1, by: 0, x: 500, y: 500, gave: false }]);
  });

  test('turns their other buildings grey, and ends takeovers that make no sense any more', () => {
    const { s, bases } = fieldWithBases(3);
    const own = Sim.addStruct(s, 'barracks', 1, 500, 300);
    Object.assign(own, { spawn: 0.7, capBy: 2, cap: 0.4 });
    const attacked = Sim.addStruct(s, 'barracks', 2, 800, 300);
    Object.assign(attacked, { capBy: 1, cap: 0.4 });

    knockOut(s, 1, 0, bases[1]);

    expect(own).toMatchObject({ o: NOBODY, spawn: 0, capBy: 2, cap: 0.4 });
    expect(attacked).toMatchObject({ o: 2, capBy: NOBODY, cap: 0 });
  });

  test('ends the war when one player is left', () => {
    const { s, bases } = fieldWithBases(2);

    knockOut(s, 1, 0, bases[1]);

    expect(s.over).toBe(0);
    expect(s.players[1].place).toBe(2);
    expect(eventsOf(s, 'over')).toEqual([{ k: 'over', who: 0 }]);
  });

  test('ends a war in teams only when one team is left', () => {
    const { s, bases } = fieldWithBases(4, [0, 0, 1, 1]);

    knockOut(s, 2, 0, bases[2]);
    expect(s.over).toBeNull();
    knockOut(s, 3, 0, bases[3]);

    expect(s.over).toBe(0);
  });
});

describe('giving up', () => {
  test('goes to nobody, and names the strongest rival', () => {
    const { s } = fieldWithBases(4, [0, 0, 1, 1]);
    s.final = 0;
    addTroops(s, 1, 9, 500, 400); // a teammate, who does not count
    addTroops(s, 3, 3, 1100, 400);

    expect(concede(s, 0)).toBe(true);

    expect(s.players[0]).toMatchObject({ alive: false, gave: true, by: NOBODY });
    expect(eventsOf(s, 'out')[0]).toMatchObject({ who: 0, by: 3, gave: true });
    expect(s.over).toBeNull();
  });

  test.each<[string, (s: State) => void]>([
    ['before the endgame', (s) => (s.final = null)],
    ['after the war', (s) => (s.over = 1)],
    ['to whoever is out already', (s) => (s.players[0].alive = false)],
    ['to whoever has no base', (s) => s.structs.shift()],
  ])('is refused %s', (_, change) => {
    const { s } = fieldWithBases(2);
    s.final = 0;
    change(s);

    expect(concede(s, 0)).toBeNull();

    expect(s.players[0].gave).toBeUndefined();
    expect(s.ev).toEqual([]);
  });
});
