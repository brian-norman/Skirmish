// Airstrikes landing: when, on whom, and on what.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import type { State } from '../../../../src/sim.ts';
import { landAirstrikes } from '../../../../src/sim/phases/airstrikes.ts';
import { addTroopWith, eventsOf, loadDice, openField } from './field.ts';

const { RULES } = Sim;
const { r: RING, dies: DIES } = RULES.strike;

/** Player 0 has called an airstrike at (500, 500), due now. */
function strikeNow(s: State) {
  s.bombs.push({ id: s.next++, o: 0, x: 500, y: 500, at: s.t });
}

test('it lands after its delay, not before', () => {
  const s = openField();
  s.players[0].inv.strike = 1;
  Sim.place(s, 0, 'strike', 500, 500);

  s.t = RULES.strike.delay - 0.01;
  landAirstrikes(s);
  expect(eventsOf(s, 'boom')).toEqual([]);
  s.t = RULES.strike.delay;
  landAirstrikes(s);

  expect(eventsOf(s, 'boom')).toEqual([{ k: 'boom', x: 500, y: 500, o: 0 }]);
  expect(s.bombs).toEqual([]);
});

describe('a troop in the ring', () => {
  test.each([
    { roll: DIES, survives: false },
    { roll: DIES + 1, survives: true },
  ])('rolls $roll and survives: $survives', ({ roll, survives }) => {
    const s = openField();
    addTroopWith(s, 1, 500 + RING - 1, 500);
    loadDice(s, roll);
    strikeNow(s);

    landAirstrikes(s);

    expect(s.troops).toHaveLength(survives ? 1 : 0);
    expect(eventsOf(s, 'die')).toHaveLength(survives ? 0 : 1);
  });

  test.each([
    { whose: 'a rival', owner: 1, kills: 1 },
    { whose: 'a teammate', owner: 2, kills: 0 },
    { whose: 'whoever called it', owner: 0, kills: 0 },
  ])('of $whose falls, which counts as $kills kills', ({ owner, kills }) => {
    const s = openField(3, [0, 1, 0]);
    addTroopWith(s, owner, 500, 500);
    loadDice(s, 1);
    strikeNow(s);

    landAirstrikes(s);

    expect(s.players[owner].lost).toBe(1);
    expect(s.players[0].kills).toBe(kills);
  });

  test('is the only one in danger', () => {
    const s = openField();
    addTroopWith(s, 1, 500 + RING, 500);
    loadDice(s, 1);
    strikeNow(s);

    landAirstrikes(s);

    expect(s.troops).toHaveLength(1);
  });

  test.fails('falls once when two airstrikes land on it together', () => {
    const s = openField();
    addTroopWith(s, 1, 500, 500);
    loadDice(s, 1, 1);
    strikeNow(s);
    strikeNow(s);

    landAirstrikes(s);

    expect(s.players[1].lost).toBe(1);
  });
});

describe('a wall', () => {
  test('that reaches into the ring is flattened, whoever owns it', () => {
    const s = openField();
    Sim.addWall(s, 0, 500 + RING - 1, 500, 600, 500);
    Sim.addWall(s, 1, 500, 520, 540, 520);
    const outside = Sim.addWall(s, 1, 500 + RING, 500, 600, 500);
    strikeNow(s);

    landAirstrikes(s);

    expect(s.walls).toEqual([outside]);
    expect(eventsOf(s, 'break').map((event) => event.o)).toEqual([0, 1]);
  });

  test('breaks once when two airstrikes land on it together', () => {
    const s = openField();
    s.players[1].mends = true;
    Sim.addWall(s, 1, 500, 520, 540, 520);
    strikeNow(s);
    strikeNow(s);

    landAirstrikes(s);

    expect(eventsOf(s, 'break')).toHaveLength(1);
    expect(s.players[1].rubble).toHaveLength(1);
  });
});
