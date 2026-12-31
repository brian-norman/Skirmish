// Buildings changing hands: how long it takes, what starts it over, and what it brings.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import type { State } from '../../../../src/sim.ts';
import { capture } from '../../../../src/sim/phases/capture.ts';
import { addTroops, addTroopWith, eventsOf, openField, run } from './field.ts';

const { RULES, HOUR, NOBODY } = Sim;

/** Everyone has a base far from the scene, so that nobody is out by accident. */
function fieldWithBases(players = 2, teams?: number[]): State {
  const s = openField(players, teams);
  for (const player of s.players) Sim.addStruct(s, 'base', player.id, 100 + 300 * player.id, 900);
  return s;
}
const captureFor = (s: State, hours: number) => run(s, capture, hours * HOUR);

describe('a takeover', () => {
  test.each(['base', 'barracks', 'castle'] as const)('of a %s takes its hours', (kind) => {
    const s = fieldWithBases();
    const struct = Sim.addStruct(s, kind, 1, 500, 300);
    addTroopWith(s, 0, 510, 300);

    captureFor(s, RULES[kind].captureHours * 0.99);
    expect(struct).toMatchObject({ o: 1, capBy: 0 });
    captureFor(s, RULES[kind].captureHours * 0.02);

    expect(struct).toMatchObject({ o: 0, capBy: NOBODY, cap: 0, spawn: 0 });
    expect(s.players[0].taken).toBe(1);
    expect(eventsOf(s, 'take')).toEqual([
      { k: 'take', id: struct.id, x: 500, y: 300, o: 0, was: 1, b: kind, prize: 0 },
    ]);
  });

  test('goes faster in the endgame', () => {
    const s = fieldWithBases();
    const struct = Sim.addStruct(s, 'barracks', 1, 500, 300);
    addTroopWith(s, 0, 510, 300);
    s.final = 0;

    captureFor(s, 1);

    expect(struct.cap).toBeCloseTo(RULES.final.capture / RULES.barracks.captureHours);
  });

  test('needs somebody within the radius', () => {
    const s = fieldWithBases();
    const struct = Sim.addStruct(s, 'barracks', 1, 500, 300);
    addTroopWith(s, 0, 500 + RULES.barracks.attackRadius, 300);

    captureFor(s, 1);

    expect(struct.capBy).toBe(NOBODY);
  });

  test('is not stopped by defenders who are there', () => {
    const s = fieldWithBases();
    const struct = Sim.addStruct(s, 'barracks', 1, 500, 300);
    addTroopWith(s, 0, 510, 300);
    addTroops(s, 1, 5, 480, 300);

    captureFor(s, 1);

    expect(struct).toMatchObject({ capBy: 0, cap: expect.closeTo(1 / 6) });
  });

  test('is begun by whoever has most there', () => {
    const s = fieldWithBases(3);
    const struct = Sim.addStruct(s, 'barracks', 0, 500, 300);
    addTroops(s, 1, 2, 490, 300);
    addTroops(s, 2, 3, 510, 300);

    captureFor(s, 1);

    expect(struct.capBy).toBe(2);
  });
});

describe('when whoever began a takeover is gone', () => {
  /** Player 1 has begun to take a grey barracks, and is gone. */
  function begun(teams: number[]) {
    const s = fieldWithBases(3, teams);
    const struct = Sim.addStruct(s, 'barracks', NOBODY, 500, 300);
    Object.assign(struct, { capBy: 1, cap: 0.5 });
    return { s, struct };
  }

  test('it is over', () => {
    const { s, struct } = begun([0, 1, 2]);

    captureFor(s, 1);

    expect(struct).toMatchObject({ capBy: NOBODY, cap: 0 });
  });

  test('a rival starts over', () => {
    const { s, struct } = begun([0, 1, 2]);
    addTroopWith(s, 2, 510, 300);

    captureFor(s, 1);

    expect(struct).toMatchObject({ capBy: 2, cap: expect.closeTo(1 / 6) });
  });

  test('a teammate who is there carries on, even next to more rivals', () => {
    const { s, struct } = begun([0, 1, 1]);
    addTroopWith(s, 2, 510, 300);
    addTroops(s, 0, 4, 480, 300);

    captureFor(s, 1);

    expect(struct).toMatchObject({ capBy: 2, cap: expect.closeTo(0.5 + 1 / 6) });
  });
});

describe('what a takeover brings', () => {
  test.each(['base', 'barracks', 'castle'] as const)(
    'a %s of whoever wears the crown brings troops at once',
    (kind) => {
      const s = fieldWithBases();
      Sim.addStruct(s, kind, 1, 500, 300);
      addTroopWith(s, 0, 510, 300);
      s.crown = 1;

      captureFor(s, RULES[kind].captureHours + 0.1);

      expect(Sim.troopCount(s, 0)).toBe(1 + RULES.crown[kind]);
      expect(eventsOf(s, 'take')[0].prize).toBe(RULES.crown[kind]);
    },
  );

  test('the last base of somebody puts them out of the war', () => {
    const s = fieldWithBases(3);
    addTroopWith(s, 0, 400, 900);

    captureFor(s, RULES.base.captureHours + 0.1);

    expect(s.players[1]).toMatchObject({ alive: false, by: 0 });
    expect(eventsOf(s, 'out')).toHaveLength(1);
    expect(s.over).toBeNull();
  });

  test('a base of somebody who has another does not', () => {
    const s = fieldWithBases();
    Sim.addStruct(s, 'base', 1, 500, 300);
    addTroopWith(s, 0, 510, 300);

    captureFor(s, RULES.base.captureHours + 0.1);

    expect(s.players[1].alive).toBe(true);
  });
});
