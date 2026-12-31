// Single steps of a wagon. Whole journeys are in cargo.test.ts.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import type { Drop, State } from '../../../../src/sim.ts';
import { haul, wallBarringWagon } from '../../../../src/sim/phases/wagons.ts';
import { addTroopWith, eventsOf, openField } from './field.ts';

const { RULES, NOBODY } = Sim;

/** Player 0 has a base straight to the left of a wagon, on open ground. */
function scene(more: Partial<Drop> = {}, teams?: number[]) {
  const s = openField(2, teams);
  const base = Sim.addStruct(s, 'base', 0, 300, 500);
  const wagon: Drop = { id: s.next++, k: 'wagon', x: 900, y: 500, at: 0, capBy: 0, cap: 1, ...more };
  s.drops.push(wagon);
  return { s, base, wagon };
}
const barWay = (s: State, wagon: Drop, owner: number) =>
  Sim.addWall(s, owner, wagon.x - 14, wagon.y - 20, wagon.x - 14, wagon.y + 20);

describe('hitching up', () => {
  test('takes its seconds, and then the wagon sets off', () => {
    const { s, wagon } = scene({ capBy: NOBODY, cap: 0 });

    haul(s, wagon, 0, RULES.wagon.hitch * 0.99);
    expect(wagon).toMatchObject({ x: 900, capBy: 0 });
    haul(s, wagon, 0, RULES.wagon.hitch * 0.02);

    expect(wagon.x).toBeLessThan(900);
    expect(eventsOf(s, 'haul')).toEqual([{ k: 'haul', id: wagon.id, x: 900, y: 500, o: 0, was: NOBODY }]);
  });

  test.each([
    { who: 'a rival', teams: [0, 1], cap: 0 },
    { who: 'a teammate', teams: [0, 0], cap: 1 },
  ])('$who who takes over begins at $cap', ({ teams, cap }) => {
    const { s, wagon } = scene({ had: 0 }, teams);

    haul(s, wagon, 1, 0);

    expect(wagon).toMatchObject({ capBy: 1, cap });
  });

  test('is over when nobody is there, and the wagon begins to rot', () => {
    const { s, wagon, base } = scene();
    wagon.to = base.id;
    s.t = 70;

    haul(s, wagon, NOBODY, 1);

    expect(wagon).toMatchObject({ x: 900, capBy: NOBODY, cap: 0, left: 70, to: null });
  });
});

describe('on the way', () => {
  test.each([
    { who: 'most', hauls: false, times: 1 },
    { who: 'whoever hauls', hauls: true, times: 2 },
  ])('$who go at $times times its speed', ({ hauls, times }) => {
    const { s, wagon } = scene({ cap: 0.9999 });
    s.players[0].hauls = hauls;

    haul(s, wagon, 0, 1);

    expect(wagon.x).toBeCloseTo(900 - RULES.wagon.speed * times);
  });

  test('it is slower in the river', () => {
    const { s, wagon } = scene();
    s.river = [
      [900, -100],
      [900, 1100],
    ];

    haul(s, wagon, 0, 1);

    expect(900 - wagon.x).toBeCloseTo(RULES.wagon.speed * RULES.troop.wade * 1.5);
  });

  test('the posts of those idle in its ring go along', () => {
    const { s, wagon } = scene();
    const escort = addTroopWith(s, 0, 910, 510);
    const ordered = addTroopWith(s, 0, 890, 510, { moving: true });
    const elsewhere = addTroopWith(s, 0, 900 + RULES.supply.r + 1, 500);

    haul(s, wagon, 0, 1);

    expect(escort).toMatchObject({ x: 910, tx: expect.closeTo(910 - RULES.wagon.speed), ty: 510 });
    expect(ordered.tx).toBe(890);
    expect(elsewhere.tx).toBe(elsewhere.x);
  });

  test('it goes to the nearest base, and to another when that one is lost', () => {
    const { s, wagon, base } = scene();
    const nearer = Sim.addStruct(s, 'base', 0, 1200, 500);

    haul(s, wagon, 0, 0.1);
    expect(wagon.to).toBe(nearer.id);
    nearer.o = 1;
    haul(s, wagon, 0, 0.1);

    expect(wagon).toMatchObject({ to: base.id, tx: 300, ty: 500 });
  });

  test('it is unloaded at the gate', () => {
    const { s, wagon } = scene({ x: 300 + RULES.gate.radius + 1 });

    haul(s, wagon, 0, 1);

    expect(wagon.gone).toBe(true);
    expect(Sim.troopCount(s, 0)).toBe(RULES.wagon.troops);
  });
});

describe('a wall in the way', () => {
  test('of a rival stops it, and those beside it know which', () => {
    const { s, wagon } = scene();
    const wall = barWay(s, wagon, 1);
    const escort = addTroopWith(s, 0, 910, 510);
    const ordered = addTroopWith(s, 0, 890, 510, { moving: true });
    const rival = addTroopWith(s, 1, 900, 490);

    haul(s, wagon, 0, 0.2);

    expect(wagon).toMatchObject({ x: 900, bar: wall.id });
    expect(wallBarringWagon(s, escort)).toBe(wall);
    expect(wallBarringWagon(s, ordered)).toBeNull();
    expect(wallBarringWagon(s, rival)).toBeNull();
  });

  test("is nobody's business once those who walked it are gone", () => {
    const { s, wagon } = scene();
    barWay(s, wagon, 1);
    haul(s, wagon, 0, 0.2);
    const late = addTroopWith(s, 0, 910, 510);

    haul(s, wagon, NOBODY, 0.2);

    expect(wagon.bar).toBe(0);
    expect(wallBarringWagon(s, late)).toBeNull();
  });

  test('of their own side lets it through', () => {
    const { s, wagon } = scene();
    barWay(s, wagon, 0);

    haul(s, wagon, 0, 0.2);

    expect(wagon.bar).toBe(0);
    expect(wagon.x).toBeLessThan(900);
  });
});

describe('where it will be', () => {
  test('is along its turns, and at the base in the end', () => {
    const { wagon, base } = scene();
    Object.assign(wagon, { to: base.id, tx: 300, ty: 500, wp: [[900, 400]] });
    const seconds = (way: number) => way / RULES.wagon.speed;

    expect(Sim.whither(wagon, seconds(60))).toEqual({ x: 900, y: expect.closeTo(440) });
    expect(Sim.whither(wagon, 1e6)).toEqual({ x: 300, y: 500 });
  });

  test.each<[string, Partial<Drop>]>([
    ['a crate', { k: 'rush' }],
    ['a wagon nobody walks', { capBy: NOBODY }],
    ['a wagon at a wall', { bar: 5 }],
  ])('is where it is for %s', (_, more) => {
    const { wagon, base } = scene();
    Object.assign(wagon, { to: base.id, tx: 300, ty: 500, ...more });

    expect(Sim.whither(wagon, 10)).toMatchObject({ x: 900, y: 500 });
  });
});
