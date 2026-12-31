// What is in each kind of crate.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import type { Drop, DropKind, State } from '../../../../src/sim.ts';
import { openCrate } from '../../../../src/sim/phases/crates.ts';
import { addTroops, eventsOf, openField } from './field.ts';

const { RULES, NOBODY } = Sim;

const dropOf = (kind: DropKind): Drop => ({ id: 999, k: kind, x: 700, y: 500, at: 0, capBy: 0, cap: 1 });
const open = (s: State, kind: DropKind) => {
  openCrate(s, dropOf(kind), 0);
  return eventsOf(s, 'open')[0];
};

test('the ring of a siege crate is bigger than that of the others', () => {
  expect(Sim.ringOf({ k: 'siege' })).toBe(RULES.final.r);
  expect(Sim.ringOf({ k: 'rush' })).toBe(RULES.supply.r);
  expect(Sim.ringOf({ k: 'wagon' })).toBe(RULES.supply.r);
});

test('opening is counted, and told', () => {
  const s = openField();

  const event = open(s, 'strike');

  expect(s.players[0].opened).toBe(1);
  expect(event).toEqual({ k: 'open', x: 700, y: 500, o: 0, kind: 'strike', n: 0, from: NOBODY });
});

test('an airstrike goes into the tray', () => {
  const s = openField();

  open(s, 'strike');

  expect(s.players[0].inv.strike).toBe(1);
});

test('double time lasts from now on', () => {
  const s = openField();
  s.t = 100;

  open(s, 'rush');

  expect(s.players[0].rush).toBe(100 + RULES.supply.rush);
});

describe('reinforcements', () => {
  const [FEWEST, MOST] = RULES.supply.reinforce;

  test.each([
    { own: 0, rival: 0, count: FEWEST },
    { own: 40, rival: 0, count: FEWEST },
    { own: 0, rival: 45, count: 15 },
    { own: 9, rival: 60, count: 17 },
    { own: 0, rival: 200, count: MOST },
  ])('are $count for somebody with $own troops when a rival has $rival', ({ own, rival, count }) => {
    const s = openField();
    addTroops(s, 0, own, 100, 100);
    addTroops(s, 1, rival, 100, 900);

    expect(open(s, 'reinforce').n).toBe(count);

    expect(Sim.troopCount(s, 0)).toBe(own + count);
  });
});

test('a wagon brings its troops', () => {
  const s = openField();

  expect(open(s, 'wagon').n).toBe(RULES.wagon.troops);

  expect(Sim.troopCount(s, 0)).toBe(RULES.wagon.troops);
});

test('a siege crate brings troops, and siege power for its days', () => {
  const s = openField();
  s.t = 100;

  expect(open(s, 'siege').n).toBe(RULES.final.troops);

  expect(Sim.troopCount(s, 0)).toBe(RULES.final.troops);
  expect(s.players[0].siege).toBe(100 + RULES.final.days * RULES.daySeconds);
});

describe('turncoats', () => {
  test('are the troops of the strongest rival that are nearest, and forget what they were doing', () => {
    const s = openField(3);
    addTroops(s, 1, 3, 690, 500);
    const far = addTroops(s, 2, 20, 100, 500);
    const near = addTroops(s, 2, 8, 600, 500);
    for (const troop of near) Object.assign(troop, { moving: true, tx: 50, ty: 50, run: 80, wp: [[50, 60]] });

    const event = open(s, 'turncoat');

    expect(event).toMatchObject({ n: RULES.supply.turncoat, from: 2 });
    for (const troop of near) {
      expect(troop).toMatchObject({ o: 0, moving: false, tx: troop.x, ty: troop.y, run: 0, wp: null });
    }
    expect(far.every((troop) => troop.o === 2)).toBe(true);
    expect(eventsOf(s, 'turn')).toHaveLength(RULES.supply.turncoat);
  });

  test('are never more than half of those there are', () => {
    const s = openField();
    addTroops(s, 1, 5, 600, 500);

    expect(open(s, 'turncoat').n).toBe(3);
  });

  test('never come from a teammate, or from somebody who is out', () => {
    const s = openField(4, [0, 0, 1, 2]);
    addTroops(s, 1, 30, 600, 500);
    addTroops(s, 2, 20, 600, 500);
    addTroops(s, 3, 4, 600, 500);
    s.players[2].alive = false;

    expect(open(s, 'turncoat').from).toBe(3);
  });
});
